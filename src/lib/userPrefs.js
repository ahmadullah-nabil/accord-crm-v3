// ─── lib/userPrefs.js ─────────────────────────────────────────────────────────
// step118 (part B). The per-person settings kept in public.user_preferences (own row only), as PURE logic:
//   notifications  five switches: three for the bell, two for e-mail (the meeting functions read the e-mail ones)
//   preferences    first page after sign-in, tasks default sort, rows per page, default export format
// Every value is checked on the way in, so an old or damaged row never breaks the app: it falls back to the default.
// Keys that already existed in the stored JSON (defaultModule, itemsPerPage, exportFormat) are kept, not renamed.

export const DEFAULT_NOTIFICATIONS = {
  bellMeetingAnswers:    true,   // "X said Yes" (type meeting_answer)
  bellOverdueTasks:      true,   // task_overdue
  bellContractsEnding:   true,   // contract_reminder (90 / 60 / 30 days)
  emailMeetingReminders: true,   // send-meeting-reminders skips a CRM user who turned this off
  emailMeetingChanges:   true,   // send-meeting-invites skips a CRM user who turned this off (moved / cancelled)
}

export const FIRST_PAGES = [
  { value: 'dashboard', label: 'Dashboard', path: '/dashboard' },
  { value: 'leads',     label: 'Leads',     path: '/leads' },
  { value: 'prospects', label: 'Prospects', path: '/prospects' },
  { value: 'clients',   label: 'Clients',   path: '/clients' },
  { value: 'tasks',     label: 'Tasks',     path: '/tasks' },
  { value: 'meetings',  label: 'Meetings',  path: '/meetings' },
]
export const TASK_SORTS = [
  { value: 'dueDate',  label: 'Due date',  field: 'dueDate',  dir: 'asc' },
  { value: 'priority', label: 'Priority',  field: 'priority', dir: 'desc' },
  { value: 'title',    label: 'Title (A to Z)', field: 'title', dir: 'asc' },
]
export const ROWS_PER_PAGE = [25, 50, 100]
export const EXPORT_FORMATS = [
  { value: 'xlsx', label: 'Excel (.xlsx)' },
  { value: 'csv',  label: 'CSV' },
]

export const DEFAULT_PREFERENCES = { defaultModule: 'dashboard', tasksSort: 'dueDate', itemsPerPage: 50, exportFormat: 'xlsx' }

const oneOf = (v, list, fb) => (list.includes(v) ? v : fb)

export function normalizeNotifications(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return Object.fromEntries(Object.keys(DEFAULT_NOTIFICATIONS).map((k) => [k, typeof o[k] === 'boolean' ? o[k] : DEFAULT_NOTIFICATIONS[k]]))
}

export function normalizePreferences(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return {
    defaultModule: oneOf(o.defaultModule, FIRST_PAGES.map((p) => p.value), DEFAULT_PREFERENCES.defaultModule),
    tasksSort:     oneOf(o.tasksSort, TASK_SORTS.map((s) => s.value), DEFAULT_PREFERENCES.tasksSort),
    itemsPerPage:  oneOf(Number(o.itemsPerPage), ROWS_PER_PAGE, DEFAULT_PREFERENCES.itemsPerPage),
    exportFormat:  oneOf(o.exportFormat, EXPORT_FORMATS.map((f) => f.value), DEFAULT_PREFERENCES.exportFormat),
  }
}

/** The route for the "first page after sign-in" choice ('/dashboard' when unknown). */
export const firstPagePath = (prefs) => FIRST_PAGES.find((p) => p.value === prefs?.defaultModule)?.path ?? '/dashboard'

/** { field, dir } the Tasks list starts with. */
export const tasksSortOf = (prefs) => {
  const s = TASK_SORTS.find((x) => x.value === prefs?.tasksSort) ?? TASK_SORTS[0]
  return { field: s.field, dir: s.dir }
}

// Which bell switch governs which kind of notification. Types that no switch governs always show.
const BELL_SWITCH = { meeting_answer: 'bellMeetingAnswers', task_overdue: 'bellOverdueTasks', contract_reminder: 'bellContractsEnding' }

/** Does this person want this notification in the bell and on the Notifications page? */
export function bellAllows(n, notifications) {
  const key = BELL_SWITCH[n?.type]
  return key ? normalizeNotifications(notifications)[key] : true
}
export const filterByBell = (list, notifications) => (list ?? []).filter((n) => bellAllows(n, notifications))

/** Rows per page, from the saved choice; a page size a list does not offer falls back to the first it does. */
export const rowsPerPage = (prefs, offered = ROWS_PER_PAGE) => (offered.includes(Number(prefs?.itemsPerPage)) ? Number(prefs.itemsPerPage) : offered[0])
