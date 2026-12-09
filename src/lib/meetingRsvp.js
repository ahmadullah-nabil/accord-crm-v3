// ─── meetingRsvp ──────────────────────────────────────────────────────────────
// step116 Batch 3. Pure rules behind the public answer page (/meeting-rsvp). No React, no network: unit-tested in Node.

export const ANSWERS = ['yes', 'maybe', 'no']
export const ANSWER_LABEL = { yes: 'Yes', maybe: 'Maybe', no: 'No' }

/** The two things the emailed link carries: ?t=<token> (who) and ?a=yes|maybe|no (a PRE-SELECTION only). */
export function rsvpParams(search) {
  const p = new URLSearchParams(search || '')
  const t = (p.get('t') || '').trim()
  const a = (p.get('a') || '').trim().toLowerCase()
  return { token: t, preselect: ANSWERS.includes(a) ? a : null }
}

/** One plain sentence per state that cannot be answered. */
export const STATE_MESSAGE = {
  replaced:  'This link was replaced by a newer invitation. Please use the Yes, Maybe or No buttons in the latest email you received about this meeting.',
  expired:   'This link has expired. The meeting is over, so answers are no longer being collected.',
  cancelled: 'This meeting was cancelled, so there is nothing to answer.',
  invalid:   'This link is not valid. Please use the buttons in the invitation email, or ask the person who invited you.',
}

export const STATE_HEADING = {
  replaced: 'This link was replaced', expired: 'This link has expired', cancelled: 'Meeting cancelled', invalid: 'Link not valid',
}

/**
 * "Tue 15 Dec 2026, 10:00 to 11:00 (Asia/Dhaka)". The time is shown in the meeting's own time zone, so it reads the same
 * to everyone. An unknown zone falls back to UTC and says so. Nothing when there is no start.
 */
export function formatWhen(startsAt, endsAt, timezone) {
  if (!startsAt) return ''
  const s = new Date(startsAt)
  if (Number.isNaN(s.getTime())) return ''
  let tz = timezone || 'UTC'
  const make = (zone) => ({
    day: new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    time: new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }),
  })
  let f
  try { f = make(tz) } catch { tz = 'UTC'; f = make(tz) }
  const e = endsAt ? new Date(endsAt) : null
  const to = e && !Number.isNaN(e.getTime()) ? ` to ${f.time.format(e)}` : ''
  return `${f.day.format(s)}, ${f.time.format(s)}${to} (${tz})`
}

/**
 * What the page does with the server's first reply and the emailed pre-selection.
 *   mode 'choose'  show the three buttons (pre-selected) and the confirm button
 *   mode 'thanks'  show "Thanks, you replied X" with "change my answer" (a person who already answered and came back
 *                  without choosing something else in the link)
 *   mode 'closed'  the link cannot be answered: show the state message
 */
export function firstScreen(view, preselect) {
  if (!view || view.state !== 'current') return { mode: 'closed', state: view?.state || 'invalid' }
  const existing = ANSWERS.includes(view.answer) ? view.answer : null
  if (existing && !preselect) return { mode: 'thanks', answer: existing }
  return { mode: 'choose', selected: preselect ?? null, previous: existing }
}
