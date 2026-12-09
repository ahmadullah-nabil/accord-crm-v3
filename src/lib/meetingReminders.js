// ─── Meeting reminders: what the Reminders card shows (step116 Batch 4) ───────────
// Pure. The rules for WHO is reminded live in supabase/functions/_shared/reminderEngine.ts (the server decides); this file only
// describes, from the attendee rows the page already has, what was sent, what failed and what is still scheduled.
//
//   sent        "Sent <time>"                      the email was accepted by the mail server
//   failed      "Not sent" + the reason + Retry    also a reminder stuck "sending" for over 10 minutes
//   sending     "Sending"                          claimed a moment ago
//   scheduled   "Scheduled for <time>"             will go out 30 minutes before the start
//   no_answer   (skipped) "Not sent: answered No"
// A person is listed only if they can be mailed at all (a stored attendee with an email who was sent an invitation).
// The meeting being Cancelled or Completed means nothing is scheduled; reminders already sent stay listed.

export const REMINDER_LEAD_MS = 30 * 60_000
export const STUCK_AFTER_MS = 10 * 60_000

const T = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? null : t }

export const meetingIsOpen = (m) => m?.status === 'Scheduled' || m?.status === 'Rescheduled'

/** When the reminder goes out (ISO), or null when the meeting has no start instant. */
export const reminderTime = (meeting) => {
  const s = T(meeting?.startsAt)
  return s === null ? null : new Date(s - REMINDER_LEAD_MS).toISOString()
}

/**
 * @param meeting  app meeting ({ status, startsAt })
 * @param people   attendeeList() items (need id, name, canAnswer, rsvp, reminder*)
 * @param now      ms
 * @returns {{ open: boolean, at: string|null, rows: Array<{id, name, state, at, error}> }}
 */
export function reminderRows(meeting, people, now = Date.now()) {
  const open = meetingIsOpen(meeting)
  const start = T(meeting?.startsAt)
  const rows = []
  for (const p of people) {
    if (!p.id || !p.canAnswer) continue
    const forThisStart = start !== null && T(p.reminderFor) === start
    if (forThisStart && p.reminderStatus === 'sent') { rows.push({ id: p.id, name: p.name, state: 'sent', at: p.reminderAt, error: '' }); continue }
    if (forThisStart && p.reminderStatus === 'failed') { rows.push({ id: p.id, name: p.name, state: 'failed', at: p.reminderAt, error: p.reminderError || 'The reminder was not sent.' }); continue }
    if (forThisStart && p.reminderStatus === 'sending') {
      const stuck = T(p.reminderAt) !== null && now - T(p.reminderAt) > STUCK_AFTER_MS
      rows.push(stuck ? { id: p.id, name: p.name, state: 'failed', at: p.reminderAt, error: 'The reminder did not finish sending.' }
                      : { id: p.id, name: p.name, state: 'sending', at: p.reminderAt, error: '' })
      continue
    }
    if (!open || start === null || start <= now) continue                       // nothing more will be sent for this meeting
    if (p.rsvp === 'no') { rows.push({ id: p.id, name: p.name, state: 'no_answer', at: null, error: '' }); continue }
    rows.push({ id: p.id, name: p.name, state: 'scheduled', at: reminderTime(meeting), error: '' })
  }
  return { open, at: reminderTime(meeting), rows }
}

/** "24 Dec, 08:30" in the browser's zone (the card does not claim the meeting's own zone; the header line above it does). */
export function shortStamp(iso) {
  const t = T(iso)
  if (t === null) return ''
  const d = new Date(t)
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
}

/**
 * Follow-up tasks of a meeting. A follow-up made from the meeting page is linked to the meeting's lead or client (a task has ONE
 * link), so it is found there by its title "Follow-up: <meeting title>". Tasks linked to the meeting itself are listed too.
 */
export function followUpTasksOf(meeting, tasks) {
  if (!meeting || !Array.isArray(tasks)) return []
  const prefix = `Follow-up: ${meeting.title}`
  const linked = meeting.relatedType && meeting.relatedType !== 'None' && meeting.relatedId
  return tasks.filter((t) =>
    (t.relatedType === 'Meeting' && t.relatedId === String(meeting.id))
    || (linked && t.relatedType === meeting.relatedType && t.relatedId === String(meeting.relatedId) && String(t.title ?? '').startsWith(prefix)))
}

/** What "Create follow-up task" opens the normal task form with. Linked to the meeting's lead or client when it has one; else the meeting. */
export function followUpPrefill(meeting, dueDate) {
  const link = meeting.relatedId && (meeting.relatedType === 'Lead' || meeting.relatedType === 'Client')
    ? { relatedType: meeting.relatedType, relatedId: meeting.relatedId, relatedLabel: meeting.relatedLabel || meeting.title }
    : { relatedType: 'Meeting', relatedId: meeting.id, relatedLabel: meeting.title }
  return { ...link, title: `Follow-up: ${meeting.title}`, dueDate, assignee: meeting.organizer || '', priority: 'Medium' }
}
