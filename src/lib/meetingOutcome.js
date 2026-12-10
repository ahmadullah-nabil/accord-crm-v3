// ─── lib/meetingOutcome.js (step116d / A5) ────────────────────────────────────
// "This meeting ended 2 hours ago. What happened?" Pure helpers: when did a meeting end, does it still need outcome notes,
// how long ago. A cancelled meeting is never asked; a completed one or one with notes already is not asked again.

/** The instant (ms) the meeting ends: starts_at + duration; else date + time read as Dhaka (+06:00); null when it cannot be told. */
export function meetingEndMs(m) {
  if (!m) return null
  let start = m.startsAt ? Date.parse(m.startsAt) : NaN
  if (!Number.isFinite(start) && m.scheduledDate) {
    const t = /^\d{2}:\d{2}/.test(m.scheduledTime || '') ? m.scheduledTime.slice(0, 5) : '23:59'
    start = Date.parse(`${m.scheduledDate}T${t}:00+06:00`)
  }
  if (!Number.isFinite(start)) return null
  const mins = Number(m.durationMins) > 0 ? Number(m.durationMins) : 60
  return start + mins * 60000
}

/** True when the meeting is not cancelled / completed, has ended, and has no outcome notes. */
export function needsOutcome(m, nowMs = Date.now()) {
  if (!m || m.status === 'Cancelled' || m.status === 'Completed') return false
  if (String(m.outcomeNotes ?? '').trim()) return false
  const end = meetingEndMs(m)
  return end !== null && end <= nowMs
}

/** "5 minutes ago" / "2 hours ago" / "3 days ago" (a minute at the least). */
export function endedAgo(m, nowMs = Date.now()) {
  const end = meetingEndMs(m)
  if (end === null) return ''
  const mins = Math.max(1, Math.round((nowMs - end) / 60000))
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 48) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`
  const days = Math.round(hrs / 24)
  return `${days} days ago`
}

// "Not now" hides the banner for THIS SESSION only: a page reload brings it back.
const hidden = new Set()
export const outcomeHidden = (id) => hidden.has(id)
export const hideOutcomeBanner = (id) => { hidden.add(id) }
export const _resetOutcomeHidden = () => hidden.clear()

// ── Wording of the design (meeting-outcome.html) ──────────────────────────────
const startMs = (m) => { const e = meetingEndMs(m); if (e === null) return null; const mins = Number(m.durationMins) > 0 ? Number(m.durationMins) : 60; return e - mins * 60000 }
const zoneOf = (m) => { try { new Intl.DateTimeFormat('en-GB', { timeZone: m?.timezone }); return m?.timezone || undefined } catch { return undefined } }
const clock = (ms, tz, ampm) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(ms))
  const g = (t) => parts.find((p) => p.type === t)?.value ?? ''
  return `${g('hour')}:${g('minute')}${ampm ? ` ${g('dayPeriod').toUpperCase()}` : ''}`
}
const ampmOf = (ms, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: true }).formatToParts(new Date(ms)).find((p) => p.type === 'dayPeriod')?.value.toUpperCase() ?? ''

/** "11:00 to 11:30 AM" ('' when the time is unknown). */
export function outcomeTimeRange(m) {
  const s = startMs(m), e = meetingEndMs(m), tz = zoneOf(m)
  if (s === null || e === null) return ''
  return ampmOf(s, tz) === ampmOf(e, tz) ? `${clock(s, tz, false)} to ${clock(e, tz, true)}` : `${clock(s, tz, true)} to ${clock(e, tz, true)}`
}

/** "Thu 10 Dec, 11:00 AM" */
export function outcomeStartText(m) {
  const s = startMs(m), tz = zoneOf(m)
  if (s === null) return ''
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(s))
  return `${day}, ${clock(s, tz, true)}`
}
