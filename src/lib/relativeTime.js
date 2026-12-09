// ─── lib/relativeTime.js ──────────────────────────────────────────────────────
// step089. "3h ago" style time for comments and the Last activity column, and the
// exact date for the hover title. Pure; `now` is injectable so it is testable.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function relativeTime(iso, now = Date.now()) {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const diff = Math.floor((now - t) / 1000)
  if (diff < 60)         return 'just now'          // also covers small clock skew (negative)
  if (diff < 3600)       return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400)      return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 7)  return `${Math.floor(diff / 86400)}d ago`
  const d = new Date(t)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`
}

/** "8 Dec 2026, 14:05" — for a title / tooltip. */
export function exactDateTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** "23 hours ago": the long form the prospect page draws. Older than a week falls back to the short date. */
export function relativeTimeLong(iso, now = Date.now()) {
  const short = relativeTime(iso, now)
  const m = /^(\d+)([mhd]) ago$/.exec(short)
  if (!m) return short
  const n = Number(m[1]); const unit = { m: 'minute', h: 'hour', d: 'day' }[m[2]]
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}
