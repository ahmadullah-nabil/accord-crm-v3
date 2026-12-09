// step115b: the right-hand detail text of a search result, as design-reference/menus-search-bell-company.html draws it.
// Pure. Dates are date-only strings (YYYY-MM-DD); nothing here ever shows a raw ISO date.
import { shortDate } from './taskGroups.js'

const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g
const thisYear = (today) => String(today).slice(0, 4)

/** "2026-12-14" -> "14 Dec" (same year as today) or "14 Dec 2027". */
export function friendlyDate(iso, today) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return ''
  const d = String(iso).slice(0, 10)
  return d.slice(0, 4) === thisYear(today) ? shortDate(d) : `${shortDate(d)} ${d.slice(0, 4)}`
}

/** Replaces every ISO date inside free text (notification titles/bodies) with the friendly form. */
export function prettyDates(text, today) {
  return String(text ?? '').replace(ISO, (m) => friendlyDate(m, today))
}

export function taskDetail(r, today) {
  const due = r.due_date || r.dueDate
  if (r.status === 'Completed') return 'Completed'
  if (!due) return r.status || ''
  return `Due ${friendlyDate(due, today)}${String(due).slice(0, 10) < today ? ', overdue' : ''}`
}

export function meetingDetail(r, today) {
  if (r.status === 'Cancelled') return 'Cancelled'
  return r.scheduled_date ? friendlyDate(r.scheduled_date, today) : (r.status || '')
}

export const leadDetail = (r) => r.assigned_manager_name || r.assignee || ''
export const clientDetail = (r) => (r.headcount ? `${r.headcount} emp` : '')
