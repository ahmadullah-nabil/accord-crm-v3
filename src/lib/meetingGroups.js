// step115: tabs and day-grouping for the Meetings list. Pure.
import { longDay } from './taskGroups.js'

/** 'cancelled' | 'past' | 'upcoming' for one meeting (date-only compare against `today`, YYYY-MM-DD). */
export function meetingTab(m, today) {
  if (m.status === 'Cancelled') return 'cancelled'
  if (m.status === 'Completed') return 'past'
  if (m.scheduledDate && m.scheduledDate < today) return 'past'
  return 'upcoming'
}

export function meetingTabCounts(meetings, today) {
  const c = { upcoming: 0, past: 0, cancelled: 0 }
  for (const m of meetings ?? []) c[meetingTab(m, today)] += 1
  return c
}

const key = (m) => `${m.scheduledDate || ''}T${m.scheduledTime || '00:00'}`

/** [{ date, label, meetings }]: upcoming oldest-first, past/cancelled newest-first; undated last. */
export function groupMeetingsByDay(meetings, tab) {
  const dir = tab === 'upcoming' ? 1 : -1
  const sorted = [...(meetings ?? [])].sort((a, b) => dir * key(a).localeCompare(key(b)))
  const out = []
  for (const m of sorted) {
    const date = m.scheduledDate || ''
    let g = out.find((x) => x.date === date)
    if (!g) { g = { date, label: date ? longDay(date) : 'No date', meetings: [] }; out.push(g) }
    g.meetings.push(m)
  }
  return out
}

/** Meetings in the next 7 days (today included) that are still upcoming. */
export function nextSevenDays(meetings, today, daysBetween) {
  return (meetings ?? []).filter((m) => {
    if (meetingTab(m, today) !== 'upcoming' || !m.scheduledDate) return false
    const d = daysBetween(today, m.scheduledDate)
    return d >= 0 && d <= 7
  }).length
}
