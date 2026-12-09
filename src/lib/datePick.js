// ─── Date picker rules (step116c) ───────────────────────────────────────────────
// Pure, no React, no browser clock of its own (the instant is passed in), so every rule is tested in Node.
// Values are ISO calendar dates 'YYYY-MM-DD' exactly as the app has always stored them. All calendar arithmetic is done on
// the date parts (UTC day numbers), never through local-time Date objects, so a PC set to another time zone cannot shift a day.
// Typing is parsed by lib/dateInput.js (the same parser the field used before); this adds the weekday prefix the design shows.
import { parseDateInput } from './dateInput.js'

export const TZ = 'Asia/Dhaka'
export const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']        // the week starts on Sunday
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const BAD_DATE_TEXT = 'Enter a real date, for example 14 Dec 2026.'

const pad = (n) => String(n).padStart(2, '0')
const DAY_MS = 86400000

/** 'YYYY-MM-DD' -> { y, m (1-12), d } or null (also null for 2026-02-31). */
export function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''))
  if (!m) return null
  const y = +m[1], mo = +m[2], d = +m[3]
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? { y, m: mo, d } : null
}
export const isoOf = (y, m, d) => `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`
const dayNum = (iso) => { const p = parts(iso); return p ? Date.UTC(p.y, p.m - 1, p.d) / DAY_MS : NaN }
const fromDayNum = (n) => { const t = new Date(n * DAY_MS); return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) }

/** Today in Asia/Dhaka as 'YYYY-MM-DD' (not the PC's own zone). */
export function todayDhaka(at = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at)
  const g = (t) => p.find((x) => x.type === t).value
  return `${g('year')}-${g('month')}-${g('day')}`
}

export const addDays = (iso, n) => (parts(iso) ? fromDayNum(dayNum(iso) + n) : '')
/** 0 = Sunday. */
export const weekdayOf = (iso) => (parts(iso) ? new Date(dayNum(iso) * DAY_MS).getUTCDay() : -1)
export const weekStart = (iso) => addDays(iso, -weekdayOf(iso))
export const weekEnd = (iso) => addDays(iso, 6 - weekdayOf(iso))
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** Move by whole months, keeping the day when the month has it, else its last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso, n) {
  const p = parts(iso)
  if (!p) return ''
  const idx = p.y * 12 + (p.m - 1) + n
  const y = Math.floor(idx / 12), m = (idx % 12 + 12) % 12 + 1
  return isoOf(y, m, Math.min(p.d, daysInMonth(y, m)))
}

/** 'Thu 14 Dec 2026' (the design's field text). '' for anything that is not a date. */
export function formatField(iso) {
  const p = parts(iso)
  return p ? `${DAYS_SHORT[weekdayOf(iso)]} ${p.d} ${MONTHS_SHORT[p.m - 1]} ${p.y}` : ''
}
export const monthTitle = (y, m) => `${MONTHS_LONG[m - 1]} ${y}`

/** What was typed -> ISO or null. 14 Dec 2026, 14/12/2026, 2026-12-14, and the field's own text (Thu 14 Dec 2026). */
export function parseTyped(text) {
  const s = String(text ?? '').trim().replace(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+/i, '')
  return parseDateInput(s)
}

/** The 6 weeks (42 cells, Sunday first) shown for a month: [{ iso, day, inMonth }]. */
export function monthGrid(y, m) {
  const first = isoOf(y, m, 1)
  const start = weekStart(first)
  return Array.from({ length: 42 }, (_, i) => {
    const iso = addDays(start, i), p = parts(iso)
    return { iso, day: p.d, inMonth: p.m === m && p.y === y }
  })
}

/** Is this date outside min / max (both optional, ISO)? */
export const isDisabled = (iso, min, max) => Boolean((min && iso < min) || (max && iso > max))

/** Judge typed text for the field. { ok: true, iso } | { ok: true, empty: true } | { ok: false, message }. */
export function judge(text, { min, max, fmt } = {}) {
  const t = String(text ?? '').trim()
  if (!t) return { ok: true, empty: true }
  const iso = parseTyped(t)
  if (!iso) return { ok: false, message: BAD_DATE_TEXT }
  const show = fmt ?? ((x) => formatField(x))
  if (min && iso < min) return { ok: false, message: `On or after ${show(min)}` }
  if (max && iso > max) return { ok: false, message: `On or before ${show(max)}` }
  return { ok: true, iso }
}

/** The quick choices (task due date and lead next follow-up only). Next week = 7 days on, as the follow-up chips always were. */
export function quickChoices(today) {
  return [
    { key: 'today', label: 'Today', iso: today },
    { key: 'tomorrow', label: 'Tomorrow', iso: addDays(today, 1) },
    { key: 'in3', label: 'In 3 days', iso: addDays(today, 3) },
    { key: 'nextweek', label: 'Next week', iso: addDays(today, 7) },
  ]
}

/**
 * Keyboard in the calendar grid. Returns the date the focus moves to, or null when the key is not a movement.
 * Arrows: day / week. PageUp / PageDown: month (Shift: year). Home / End: start / end of the week.
 */
export function moveFocus(iso, key, shift = false) {
  switch (key) {
    case 'ArrowLeft': return addDays(iso, -1)
    case 'ArrowRight': return addDays(iso, 1)
    case 'ArrowUp': return addDays(iso, -7)
    case 'ArrowDown': return addDays(iso, 7)
    case 'PageUp': return addMonths(iso, shift ? -12 : -1)
    case 'PageDown': return addMonths(iso, shift ? 12 : 1)
    case 'Home': return weekStart(iso)
    case 'End': return weekEnd(iso)
    default: return null
  }
}
