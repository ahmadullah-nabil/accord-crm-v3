// step115: pure helpers for the Dashboard calendar and Agenda (no React, no I/O).
// Date-only maths is done in UTC on YYYY-MM-DD strings so no timezone can shift a day.

const pad = (n) => String(n).padStart(2, '0')

/** Local YYYY-MM-DD (never toISOString, which would shift the day east of Greenwich). */
export function localISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const utcMs = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) }

/** Whole days from `from` to `to` (both YYYY-MM-DD); negative when `to` is earlier. */
export function daysBetween(from, to) {
  return Math.round((utcMs(to) - utcMs(from)) / 86400000)
}

/** The 42 cells of a month grid (Sunday first): leading days, the month, trailing days. */
export function monthGrid(year, monthIndex) {
  const first = new Date(Date.UTC(year, monthIndex, 1))
  const startMs = first.getTime() - first.getUTCDay() * 86400000
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(startMs + i * 86400000)
    return {
      date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      dayNumber: d.getUTCDate(),
      inMonth: d.getUTCMonth() === monthIndex,
    }
  })
}

/** 'task' | 'meeting' | 'overdue': an overdue item announces that before its type. */
export function itemKind(item) {
  if (item.status === 'overdue') return 'overdue'
  return item.source === 'meeting' ? 'meeting' : 'task'
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Thu 3 Dec", or "Today, Wed 9 Dec" for today. */
export function fmtDayHeading(date, today) {
  const [y, m, d] = date.split('-').map(Number)
  const wd = DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  const base = `${wd} ${d} ${MON[m - 1]}`
  return date === today ? `Today, ${base}` : base
}

/** Second line of an agenda item: "Task · Lead", "Task · <owner>", "Meeting · 11:00, 30 min". */
export function fmtItemSubline(item) {
  if (item.source === 'meeting') {
    const parts = []
    if (item.time) parts.push(item.time.slice(0, 5))
    const mins = item.raw?.duration_mins
    if (mins) parts.push(`${mins} min`)
    return ['Meeting', parts.join(', ')].filter(Boolean).join(' · ')
  }
  const rel = item.relatedType && item.relatedType !== 'None' ? item.relatedType : (item.owner || '')
  return ['Task', rel].filter(Boolean).join(' · ')
}
