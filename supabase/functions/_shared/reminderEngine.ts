// ─── _shared/reminderEngine.ts ────────────────────────────────────────────────
// step116 Batch 4. DECIDES who gets the 30-minute reminder, and carries a run out. No database, network or clock of its own:
// everything outside is handed in as `deps`, so every rule here is unit-tested in Node (tests/t124).
//
// RULES
//   · One reminder per attendee per START TIME, 30 minutes before the start. The window is [start - 30 min, start): a run
//     that is a few minutes late still sends; once the meeting has started nothing is sent.
//   · Sent to a person who: has a real email (not a legacy name-only row), was actually invited (an invitation went out and the
//     last mail to them was not a cancellation), and has NOT answered No. Yes, Maybe and "no reply yet" all get it.
//   · Never for a Cancelled or Completed meeting, or one with no date and time.
//   · Once: reminder_for equal to the current starts_at means "already handled for this time" (sent, failed or in progress).
//     A failed reminder is NOT retried by the clock (a wrong password would fail every 5 minutes for everyone); it is shown on
//     the meeting page with Retry. When the start time changes, reminder_for no longer matches and a new reminder is allowed.
//   · A meeting created or moved to start in less than 30 minutes is reminded on the next run (the window is already open).

export const REMINDER_LEAD_MS = 30 * 60_000
export const MAX_PER_RUN = 100
export const STUCK_AFTER_MS = 10 * 60_000

export interface ReminderMeeting {
  id: string
  status: string
  startsAt: string | null
  endsAt: string | null
}

export interface ReminderAttendee {
  id: string
  email: string | null
  legacy: boolean
  rsvp: 'pending' | 'yes' | 'maybe' | 'no'
  lastInvitedAt: string | null
  lastInviteMethod: 'REQUEST' | 'CANCEL' | null
  reminderFor: string | null
  reminderStatus: 'sending' | 'sent' | 'failed' | null
  reminderAt: string | null
  /** step118: a CRM user who switched "Meeting reminders" off under Settings → Notifications (an outside guest is never true). */
  emailOff?: boolean
}

export type ReminderSkip =
  | 'closed' | 'no_time' | 'too_early' | 'started'
  | 'no_email' | 'not_invited' | 'said_no' | 'already_handled' | 'email_off'

const open = (m: ReminderMeeting) => m.status === 'Scheduled' || m.status === 'Rescheduled'
const sameInstant = (a: string | null, b: string | null) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime()

/** Is this meeting inside its reminder window right now? Returns the reason it is not. */
export function meetingWindow(m: ReminderMeeting, now: number): { ok: true } | { ok: false; reason: ReminderSkip } {
  if (!open(m)) return { ok: false, reason: 'closed' }
  if (!m.startsAt) return { ok: false, reason: 'no_time' }
  const start = new Date(m.startsAt).getTime()
  if (start <= now) return { ok: false, reason: 'started' }
  if (start - now > REMINDER_LEAD_MS) return { ok: false, reason: 'too_early' }
  return { ok: true }
}

/** Would a first reminder go to this person for this meeting? (Retry is a separate path: planRetry.) */
export function planReminder(m: ReminderMeeting, a: ReminderAttendee, now: number): { send: true } | { send: false; reason: ReminderSkip } {
  const w = meetingWindow(m, now)
  if (!w.ok) return { send: false, reason: w.reason }
  if (a.legacy || !a.email) return { send: false, reason: 'no_email' }
  if (!a.lastInvitedAt || a.lastInviteMethod === 'CANCEL') return { send: false, reason: 'not_invited' }
  if (a.rsvp === 'no') return { send: false, reason: 'said_no' }
  if (a.emailOff) return { send: false, reason: 'email_off' }      // step118: not marked handled, so switching it back on before the meeting still sends
  if (sameInstant(a.reminderFor, m.startsAt)) return { send: false, reason: 'already_handled' }
  return { send: true }
}

/** The Retry button: only a reminder for THIS start time that failed (or got stuck), and only while the meeting is still ahead. */
export function planRetry(m: ReminderMeeting, a: ReminderAttendee, now: number): { ok: true } | { ok: false; reason: 'closed' | 'no_time' | 'started' | 'no_email' | 'not_failed' | 'said_no' } {
  if (!open(m)) return { ok: false, reason: 'closed' }
  if (!m.startsAt) return { ok: false, reason: 'no_time' }
  if (new Date(m.startsAt).getTime() <= now) return { ok: false, reason: 'started' }
  if (a.legacy || !a.email) return { ok: false, reason: 'no_email' }
  if (a.rsvp === 'no') return { ok: false, reason: 'said_no' }
  if (!sameInstant(a.reminderFor, m.startsAt)) return { ok: false, reason: 'not_failed' }
  const stuck = a.reminderStatus === 'sending' && !!a.reminderAt && now - new Date(a.reminderAt).getTime() > STUCK_AFTER_MS
  if (a.reminderStatus !== 'failed' && !stuck) return { ok: false, reason: 'not_failed' }
  return { ok: true }
}

export type DeliverResult = { ok: true } | { ok: false; kind: string; message: string }

export interface RunDeps {
  now: () => number
  /** Meetings that start within the next 30 minutes and are open, each with all its attendees. */
  loadDue: (nowIso: string, untilIso: string) => Promise<Array<{ meeting: ReminderMeeting; attendees: ReminderAttendee[] }>>
  /** Atomically take the right to send. false = someone else already has it. */
  claim: (attendeeId: string, startsAt: string) => Promise<boolean>
  /** Build, send and (on success) rotate the token. Never throws; returns the outcome. */
  deliver: (meetingId: string, attendeeId: string) => Promise<DeliverResult>
  markSent: (attendeeId: string, atIso: string) => Promise<void>
  markFailed: (attendeeId: string, message: string, atIso: string) => Promise<void>
  sleep: (ms: number) => Promise<void>
}

export interface RunSummary { meetings: number; considered: number; sent: number; failed: number; skipped: Record<string, number> }

export async function runReminders(deps: RunDeps, pauseMs = 400): Promise<RunSummary> {
  const now = deps.now()
  const due = await deps.loadDue(new Date(now).toISOString(), new Date(now + REMINDER_LEAD_MS).toISOString())
  const sum: RunSummary = { meetings: due.length, considered: 0, sent: 0, failed: 0, skipped: {} }
  const skip = (r: string) => { sum.skipped[r] = (sum.skipped[r] ?? 0) + 1 }
  let first = true

  for (const { meeting, attendees } of due) {
    for (const a of attendees) {
      sum.considered++
      const p = planReminder(meeting, a, now)
      if (!p.send) { skip(p.reason); continue }
      if (sum.sent + sum.failed >= MAX_PER_RUN) { skip('run_limit'); continue }     // the next run (5 minutes later) picks up the rest
      if (!(await deps.claim(a.id, meeting.startsAt as string))) { skip('already_handled'); continue }
      if (!first) await deps.sleep(pauseMs)
      first = false
      const r = await deps.deliver(meeting.id, a.id)
      const at = new Date(deps.now()).toISOString()
      if (r.ok) { await deps.markSent(a.id, at); sum.sent++ } else { await deps.markFailed(a.id, r.message, at); sum.failed++ }
    }
  }
  return sum
}
