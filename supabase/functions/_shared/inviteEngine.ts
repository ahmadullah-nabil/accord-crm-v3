// ─── _shared/inviteEngine.ts ──────────────────────────────────────────────────
// step116 Batch 2. DECIDES who gets which email. No database, no network, no clock of its own (`now` is passed in),
// so every rule here is unit-tested in Node. The Edge Function send-meeting-invites carries the plan out.
//
// RULES
//   · Only a person with a real email can be mailed. A legacy (name-only) attendee never is.
//   · A completed meeting is never re-invited. A meeting with no date and time, or one that is already over, sends nothing.
//   · sync (after "Save and send invitations"):
//       never invited, or last mail was a cancellation  -> invitation (REQUEST)
//       invited earlier, the meeting has changed since  -> updated invitation (REQUEST, higher SEQUENCE)
//         · their answer is reset to pending only if the start, end or place changed (a reschedule)
//       invited and up to date                          -> nothing (so adding one person invites only that person)
//       the meeting is Cancelled                        -> cancellation (CANCEL, higher SEQUENCE) to everyone who was invited
//     A failed send never records "invited", so the next sync tries that person again.
//   · resend (one person): a new invitation with a new token, at most once a minute per attendee. Their answer is kept.
//   · remove (one person): a cancellation if they had been invited, then the row is deleted.

export type InviteKind = 'invite' | 'update' | 'cancel'

export interface MeetingFacts {
  status: string
  startsAt: string | null
  endsAt: string | null
  icsSequence: number
  location?: string | null
  locationUrl?: string | null
}

export interface AttendeeFacts {
  id: string
  email: string | null
  legacy: boolean
  lastInvitedAt: string | null
  lastInviteSequence: number | null
  lastInviteMethod: 'REQUEST' | 'CANCEL' | null
  lastInviteKey: string | null
}

export interface PlannedSend {
  attendeeId: string
  kind: InviteKind
  sequence: number
  /** Reset the person's answer to pending once this send succeeds. */
  resetRsvp: boolean
}

export type SkipReason = 'no_email' | 'already_sent' | 'meeting_over' | 'no_time' | 'completed' | 'not_invited'
export interface PlannedSkip { attendeeId: string; reason: SkipReason }
export interface Plan { sends: PlannedSend[]; skips: PlannedSkip[] }

export const RESEND_MIN_INTERVAL_MS = 60_000

/** What a calendar entry shows that, when it changes, is a reschedule: start, end, place, link. */
export const inviteKey = (m: MeetingFacts) => [m.startsAt ?? '', m.endsAt ?? '', m.location ?? '', m.locationUrl ?? ''].join('|')

const canMail = (a: AttendeeFacts) => !a.legacy && !!a.email
const wasInvited = (a: AttendeeFacts) => !!a.lastInvitedAt && a.lastInviteMethod !== 'CANCEL'
const isDone = (m: MeetingFacts) => m.status === 'Completed'
const isCancelled = (m: MeetingFacts) => m.status === 'Cancelled'

/** SEQUENCE for a cancellation: higher than anything that person was sent, and not below the meeting's own. */
export const cancelSequence = (m: MeetingFacts, a: AttendeeFacts) => Math.max(m.icsSequence, (a.lastInviteSequence ?? 0) + 1)

export function planSync(m: MeetingFacts, attendees: AttendeeFacts[], now: number): Plan {
  const plan: Plan = { sends: [], skips: [] }
  const skipAll = (reason: SkipReason) => attendees.forEach((a) => plan.skips.push({ attendeeId: a.id, reason }))

  if (isDone(m)) { skipAll('completed'); return plan }

  if (isCancelled(m)) {
    for (const a of attendees) {
      if (!canMail(a)) plan.skips.push({ attendeeId: a.id, reason: 'no_email' })
      else if (!wasInvited(a)) plan.skips.push({ attendeeId: a.id, reason: a.lastInviteMethod === 'CANCEL' ? 'already_sent' : 'not_invited' })
      else plan.sends.push({ attendeeId: a.id, kind: 'cancel', sequence: cancelSequence(m, a), resetRsvp: false })
    }
    return plan
  }

  if (!m.startsAt || !m.endsAt) { skipAll('no_time'); return plan }
  if (new Date(m.endsAt).getTime() <= now) { skipAll('meeting_over'); return plan }

  const key = inviteKey(m)
  for (const a of attendees) {
    if (!canMail(a)) { plan.skips.push({ attendeeId: a.id, reason: 'no_email' }); continue }
    if (!wasInvited(a)) {
      plan.sends.push({ attendeeId: a.id, kind: 'invite', sequence: m.icsSequence, resetRsvp: true })
    } else if ((a.lastInviteSequence ?? -1) < m.icsSequence) {
      plan.sends.push({ attendeeId: a.id, kind: 'update', sequence: m.icsSequence, resetRsvp: a.lastInviteKey !== key })
    } else {
      plan.skips.push({ attendeeId: a.id, reason: 'already_sent' })
    }
  }
  return plan
}

/**
 * "Cancel without emailing" (the cancel dialog with "Email the attendees" unticked). Nothing is sent, but everyone who was invited
 * is RECORDED as cancelled, exactly as if the cancellation had gone out. Without this a later save of the cancelled meeting would
 * find them "invited, not yet cancelled" and email them the cancellation then. A cancelled meeting sends no invitation or update,
 * ever (planSync / planResend / planRemove / the reminder engine all refuse it); the only mail it can still send is the one
 * cancellation, once, to people who were invited and have not been told.
 */
export function planSilentCancel(m: MeetingFacts, attendees: AttendeeFacts[]): Array<{ attendeeId: string; sequence: number }> {
  if (!isCancelled(m)) return []
  return attendees.filter((a) => canMail(a) && wasInvited(a)).map((a) => ({ attendeeId: a.id, sequence: cancelSequence(m, a) }))
}

export type ResendRefusal = 'no_email' | 'completed' | 'cancelled' | 'meeting_over' | 'no_time' | 'rate_limited'

/** One person, on request. Returns the send, or the reason it is refused (with `retryAfterMs` when rate limited). */
export function planResend(
  m: MeetingFacts, a: AttendeeFacts, now: number,
): { ok: true; send: PlannedSend } | { ok: false; reason: ResendRefusal; retryAfterMs?: number } {
  if (!canMail(a)) return { ok: false, reason: 'no_email' }
  if (isDone(m)) return { ok: false, reason: 'completed' }
  if (isCancelled(m)) return { ok: false, reason: 'cancelled' }
  if (!m.startsAt || !m.endsAt) return { ok: false, reason: 'no_time' }
  if (new Date(m.endsAt).getTime() <= now) return { ok: false, reason: 'meeting_over' }
  if (a.lastInvitedAt) {
    const since = now - new Date(a.lastInvitedAt).getTime()
    if (since >= 0 && since < RESEND_MIN_INTERVAL_MS) return { ok: false, reason: 'rate_limited', retryAfterMs: RESEND_MIN_INTERVAL_MS - since }
  }
  // The invitation again, with a new token. Someone already invited keeps their answer; someone never invited starts at pending.
  return { ok: true, send: { attendeeId: a.id, kind: 'invite', sequence: m.icsSequence, resetRsvp: !wasInvited(a) } }
}

/** Removing one person: a cancellation only if they had been invited and the meeting is still ahead of us. */
export function planRemove(m: MeetingFacts, a: AttendeeFacts, now: number): PlannedSend | null {
  if (!canMail(a) || !wasInvited(a) || isDone(m)) return null
  if (m.endsAt && new Date(m.endsAt).getTime() <= now) return null
  return { attendeeId: a.id, kind: 'cancel', sequence: cancelSequence(m, a), resetRsvp: false }
}
