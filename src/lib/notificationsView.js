// ─── lib/notificationsView.js ─────────────────────────────────────────────────
// step115b (Batch 5): the pure logic behind design-reference/notifications.html.
//
//   categoryOf          the design's categories (Tasks, Meetings, Clients, Leads, System). Deals → null (hidden: Opportunities is off).
//   visibleNotifications  ONE overdue notification per task: the newest one, with the day count worked out from the task's
//                       current due date (falls back to the date stored in the notification when the task is not in the list).
//                       Done in the UI only. The daily duplicates are written by the browser scan in hooks/useIntelligence.js.
//   groupByDay          Today / Yesterday / Earlier (Pinned first), overdue rows first inside a group.
//   timeLabel           "4h ago" today, "Yesterday", then "6 Dec".
//   rowText             title + second line, never a raw ISO date.
//   tileFor / actionsFor  the letter tile and the inline buttons.
import { localISODate } from './dates.js'
import { prettyDates } from './searchDetail.js'

export const NOTIFICATION_CATEGORIES = ['Tasks', 'Meetings', 'Clients', 'Leads', 'System']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parts = (iso) => String(iso).slice(0, 10).split('-').map(Number)

export function daysBetweenISO(fromISO, toISO) {
  const [fy, fm, fd] = parts(fromISO)
  const [ty, tm, td] = parts(toISO)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

export function fmtDay(iso, withYear = true) {
  if (!iso) return ''
  const [y, m, d] = parts(iso)
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`
}

export function categoryOf(n) {
  const t = n.type || ''
  const e = n.entityType || ''
  const c = String(n.category || '')
  if (/^opportunity_|^deal_/.test(t) || e === 'opportunity' || /^deal/i.test(c)) return null
  if (e === 'task' || /^task_|^price_review/.test(t) || /^task/i.test(c)) return 'Tasks'
  if (e === 'meeting' || /^meeting_/.test(t) || /^meeting/i.test(c)) return 'Meetings'
  if (e === 'client' || /^client/i.test(c)) return 'Clients'
  if (e === 'lead' || /^lead_/.test(t) || /^lead/i.test(c)) return 'Leads'
  return 'System'
}

const stripOverdue = (title) => String(title || '').replace(/^Overdue( task)?:\s*/i, '')

export function visibleNotifications(list = [], { tasks = null, today } = {}) {
  const byId = tasks ? new Map(tasks.map((t) => [t.id, t])) : null
  const latest = new Map()
  const all = new Map()
  for (const n of list) {
    if (n.type !== 'task_overdue' || !n.entityId) continue
    const cur = latest.get(n.entityId)
    if (!cur || String(n.createdAt) > String(cur.createdAt)) latest.set(n.entityId, n)
    all.set(n.entityId, [...(all.get(n.entityId) || []), n])
  }
  const out = []
  for (const n of list) {
    if (categoryOf(n) === null) continue
    if (n.type === 'task_overdue' && n.entityId) {
      if (latest.get(n.entityId) !== n) continue
      const task = byId?.get(n.entityId) || null
      // A completed task, or one rescheduled to today or later, is not overdue any more.
      if (task && (task.status === 'Completed' || !task.dueDate || task.dueDate >= today)) continue
      const due = task?.dueDate || n.metadata?.dueDate || ''
      const days = due ? daysBetweenISO(due, today) : Number(n.metadata?.daysOverdue) || 0
      if (days < 1) continue
      const dupes = all.get(n.entityId)
      out.push({
        ...n,
        task,
        dupeIds: dupes.map((d) => d.id),
        isRead: dupes.every((d) => d.isRead),
        overdue: { due, days, title: task?.title || stripOverdue(n.title) },
      })
      continue
    }
    out.push(n)
  }
  return out
}

export function dayGroupOf(createdAt, today) {
  if (!createdAt) return 'Earlier'
  const d = localISODate(new Date(createdAt))
  const diff = daysBetweenISO(d, today)
  return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier'
}

export function groupByDay(items, today) {
  const rank = (n) => (n.overdue ? 1 : 0)
  const order = (a, b) => rank(b) - rank(a)
    || (a.overdue && b.overdue ? b.overdue.days - a.overdue.days : 0)
    || String(b.createdAt).localeCompare(String(a.createdAt))
  const groups = [
    { label: 'Pinned', items: items.filter((n) => n.isPinned) },
    ...['Today', 'Yesterday', 'Earlier'].map((label) => ({
      label, items: items.filter((n) => !n.isPinned && dayGroupOf(n.createdAt, today) === label),
    })),
  ]
  return groups.filter((g) => g.items.length).map((g) => ({ ...g, items: [...g.items].sort(order) }))
}

export function timeLabel(createdAt, nowMs, today) {
  if (!createdAt) return ''
  const g = dayGroupOf(createdAt, today)
  if (g === 'Yesterday') return 'Yesterday'
  if (g === 'Earlier') return fmtDay(localISODate(new Date(createdAt)), false)
  const s = Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}

export function rowText(n, today, { short = false } = {}) {
  if (n.overdue) {
    const { days, due, title } = n.overdue
    return { title: `Overdue: ${title}`, sub: `${days} day${days === 1 ? '' : 's'} overdue${short ? '' : `, due ${fmtDay(due)}`}` }
  }
  return { title: prettyDates(n.title || '', today), sub: prettyDates(n.body || '', today) }
}

// The letter tile: the letter is the category in text, the colour only supports it.
export const TILES = {
  Tasks:    { letter: 'T', cls: 'bg-chip-amber-bg text-chip-amber',   word: 'Task' },
  Meetings: { letter: 'M', cls: 'bg-teal-50 text-teal-800',           word: 'Meeting' },
  Clients:  { letter: 'C', cls: 'bg-chip-task-bg text-chip-task',     word: 'Client' },
  Leads:    { letter: 'L', cls: 'bg-chip-grey-bg text-chip-grey',     word: 'Lead' },
  System:   { letter: 'S', cls: 'bg-chip-grey-bg text-chip-grey',     word: 'System' },
}
export const tileFor = (n) => TILES[categoryOf(n)] || TILES.System

// Inline buttons. `kind` is handled by the page: open / reschedule / done.
export function actionsFor(n) {
  const cat = categoryOf(n)
  const id = n.entityId
  if (cat === 'Tasks') {
    if (n.overdue && n.task) {
      return [
        { kind: 'open', label: 'Open', to: `/tasks/${id}` },
        { kind: 'reschedule', label: 'Reschedule' },
        { kind: 'done', label: 'Mark done' },
      ]
    }
    return id ? [{ kind: 'open', label: 'Open', to: `/tasks/${id}` }] : []
  }
  if (cat === 'Meetings') return id ? [{ kind: 'open', label: 'Open meeting', to: `/meetings/${id}` }] : []
  if (cat === 'Clients') return id ? [{ kind: 'open', label: 'Open client', to: `/clients/${id}` }] : []
  if (cat === 'Leads') return id ? [{ kind: 'open', label: 'Open lead', to: `/leads/${id}` }] : []
  return []
}

export function filterNotifications(items, { searchQuery = '', categoryFilter = 'All', readFilter = 'All' }, today) {
  const q = searchQuery.trim().toLowerCase()
  return items.filter((n) => {
    if (categoryFilter !== 'All' && categoryOf(n) !== categoryFilter) return false
    if (readFilter === 'Unread' && n.isRead) return false
    if (readFilter === 'Read' && !n.isRead) return false
    if (q) {
      const t = rowText(n, today)
      const hay = `${t.title} ${t.sub} ${n.actor ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}
