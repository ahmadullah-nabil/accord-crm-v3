// step115: group tasks by due date for the Tasks list (overdue on top). Pure.
import { daysBetween } from './calendarView.js'

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "13 Dec" (date-only, no timezone shift). */
export function shortDate(iso) {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MON[m - 1]}`
}

/** "Sunday 13 Dec". */
export function longDay(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return `${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MON[m - 1]}`
}

const isOverdue = (t, today) => Boolean(t.dueDate) && t.status !== 'Completed' && t.dueDate < today

/**
 * [{ key, label, overdue, tasks }]: one "Overdue" group first (oldest first), then one group per due
 * date ascending, then "No due date". Order inside a group is stable (title).
 */
export function groupTasksByDue(tasks, today) {
  const overdue = []; const byDate = new Map(); const none = []
  for (const t of tasks ?? []) {
    if (isOverdue(t, today)) overdue.push(t)
    else if (!t.dueDate) none.push(t)
    else { if (!byDate.has(t.dueDate)) byDate.set(t.dueDate, []); byDate.get(t.dueDate).push(t) }
  }
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title))
  const out = []
  if (overdue.length) out.push({ key: 'overdue', label: 'Overdue', overdue: true, tasks: overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || byTitle(a, b)) })
  for (const date of [...byDate.keys()].sort()) out.push({ key: date, label: longDay(date), overdue: false, tasks: byDate.get(date).sort(byTitle) })
  if (none.length) out.push({ key: 'none', label: 'No due date', overdue: false, tasks: none.sort(byTitle) })
  return out
}

/** Text for the Due column: "13 Dec", "Today", or "3 Dec, 6 days overdue". Completed tasks show the plain date. */
export function dueText(t, today) {
  if (!t.dueDate) return 'No due date'
  if (isOverdue(t, today)) {
    const n = daysBetween(t.dueDate, today)
    return `${shortDate(t.dueDate)}, ${n} day${n === 1 ? '' : 's'} overdue`
  }
  return t.dueDate === today && t.status !== 'Completed' ? 'Today' : shortDate(t.dueDate)
}
