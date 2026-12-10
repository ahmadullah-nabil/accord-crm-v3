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
const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 }

/** Order of tasks INSIDE each group (Settings → Preferences → Tasks default sort): 'dueDate' (the original order), 'priority' (High first) or 'title'. */
export function orderWithinGroup(order, byTitle) {
  if (order === 'priority') return (a, b) => (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) || byTitle(a, b)
  return byTitle
}

export function groupTasksByDue(tasks, today, order = 'dueDate') {
  const overdue = []; const byDate = new Map(); const none = []
  for (const t of tasks ?? []) {
    if (isOverdue(t, today)) overdue.push(t)
    else if (!t.dueDate) none.push(t)
    else { if (!byDate.has(t.dueDate)) byDate.set(t.dueDate, []); byDate.get(t.dueDate).push(t) }
  }
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title))
  const inGroup = orderWithinGroup(order, byTitle)
  const out = []
  // Groups stay in due-date order (overdue first); the setting orders the tasks inside a group. 'dueDate' keeps the original order (oldest due first, then title).
  if (overdue.length) out.push({ key: 'overdue', label: 'Overdue', overdue: true, tasks: overdue.sort(order === 'dueDate' ? (a, b) => a.dueDate.localeCompare(b.dueDate) || byTitle(a, b) : inGroup) })
  for (const date of [...byDate.keys()].sort()) out.push({ key: date, label: longDay(date), overdue: false, tasks: byDate.get(date).sort(inGroup) })
  if (none.length) out.push({ key: 'none', label: 'No due date', overdue: false, tasks: none.sort(inGroup) })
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
