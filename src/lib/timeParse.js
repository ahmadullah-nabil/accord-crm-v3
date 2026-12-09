// ─── Time of day: typing and the clock-style picker (step116b) ──────────────────
// Pure rules, no React. The form stores a time as 24-hour 'HH:MM' (that is what the database trigger turns into
// starts_at, in the meeting's zone, Asia/Dhaka). Everything here is only about reading what a person types and
// showing it as 12-hour: 9:30 AM, 09:30, 930pm, 21:30, 0930, 9pm, 9.

/** What a person may type -> { h (0-23), m (0-59) }, or null. Seconds ("09:30:00", as the database returns) are accepted and dropped.
 *  With AM/PM the hour must be 1-12 (12 AM is midnight, 12 PM is noon). Without it the hour is 24-hour (0-23). */
export function parseTime(raw) {
  const t = String(raw ?? '').trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, '')
  const m = /^(\d{1,2}):?(\d{2})?(?::(\d{2}))?(?:(a|p)m?)?$/.exec(t)
  if (!m) return null
  let h = Number(m[1])
  const mi = m[2] === undefined ? 0 : Number(m[2])
  if (mi > 59 || (m[3] !== undefined && Number(m[3]) > 59)) return null
  if (m[4]) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (m[4] === 'p' ? 12 : 0)
  } else if (h > 23) return null
  return { h, m: mi }
}

const pad = (n) => String(n).padStart(2, '0')

/** Whatever was typed -> 'HH:MM' (24-hour), or null. */
export function to24(raw) {
  const p = parseTime(raw)
  return p ? `${pad(p.h)}:${pad(p.m)}` : null
}

/** 'HH:MM' (or 'HH:MM:SS') -> { hour12 (1-12), minute, ampm: 'AM'|'PM' }, or null. */
export function toParts(raw) {
  const p = parseTime(raw)
  if (!p) return null
  return { hour12: p.h % 12 === 0 ? 12 : p.h % 12, minute: p.m, ampm: p.h >= 12 ? 'PM' : 'AM' }
}

/** { hour12, minute, ampm } -> 'HH:MM'. */
export function fromParts({ hour12, minute, ampm }) {
  const h = (Number(hour12) % 12) + (ampm === 'PM' ? 12 : 0)
  return `${pad(h)}:${pad(Number(minute))}`
}

/** 'HH:MM' -> '3:30 PM'. Anything unreadable comes back unchanged (so half-typed text is never wiped). */
export function format12(raw) {
  const p = toParts(raw)
  return p ? `${p.hour12}:${pad(p.minute)} ${p.ampm}` : String(raw ?? '')
}

export const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
/** The picker's minute column: 5-minute steps. */
export const MINUTE_STEPS = Array.from({ length: 12 }, (_, i) => i * 5)

/** The clock time now in a zone, as 'HH:MM', rounded UP to the next 5 minutes (so "Now" is never in the past). */
export function nowIn(timeZone = 'Asia/Dhaka', at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at)
  const h = Number(parts.find((x) => x.type === 'hour').value)
  const mi = Number(parts.find((x) => x.type === 'minute').value)
  const total = (h * 60 + mi + 4) - ((mi + 4) % 5)   // round up to a multiple of 5
  const wrapped = total % (24 * 60)
  return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`
}
