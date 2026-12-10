// ─── lib/listColumns.js ───────────────────────────────────────────────────────
// step117c. Column definitions for the three lists that did not have a column choice
// before: Clients, Tasks, Meetings. They list EXACTLY the columns each list already drew,
// all on by default, so nothing changes until a person switches one off. The first entry
// is the name column and is always shown. PURE — the cell renderers stay in each table.
// Widths here are the table's own (Clients: % of a fixed table, summing to 100).

export const CLIENT_COLUMNS_PREFIX = 'accord.clients.columns'
export const CLIENT_COLUMNS = [
  { key: 'name',        label: 'Client',           defaultOn: true, alwaysOn: true, width: 19.6 },
  { key: 'assignee',    label: 'Assigned manager', defaultOn: true, width: 9.9 },
  { key: 'modules',     label: 'Modules',          defaultOn: true, width: 14.2 },
  { key: 'headcount',   label: 'Headcount',        defaultOn: true, width: 7.5 },
  { key: 'monthly',     label: 'Monthly, ex VAT',  defaultOn: true, width: 9.7 },
  { key: 'billing',     label: 'Billing',          defaultOn: true, width: 10.8 },
  { key: 'contractEnd', label: 'Contract end',     defaultOn: true, width: 9.1 },
  { key: 'priceReview', label: 'Price review',     defaultOn: true, width: 10.8 },
  { key: 'status',      label: 'Status',           defaultOn: true, width: 8.5 },
]

export const TASK_COLUMNS_PREFIX = 'accord.tasks.columns'
export const TASK_COLUMNS = [
  { key: 'title',    label: 'Task',     defaultOn: true, alwaysOn: true, fr: '2.3fr' },
  { key: 'related',  label: 'Related',  defaultOn: true, fr: '2.2fr' },
  { key: 'priority', label: 'Priority', defaultOn: true, fr: '1fr' },
  { key: 'due',      label: 'Due',      defaultOn: true, fr: '1.3fr' },
  { key: 'assignee', label: 'Assignee', defaultOn: true, fr: '90px' },
]

export const MEETING_COLUMNS_PREFIX = 'accord.meetings.columns'
export const MEETING_COLUMNS = [
  { key: 'title',    label: 'Meeting',    defaultOn: true, alwaysOn: true },
  { key: 'when',     label: 'When',       defaultOn: true },
  { key: 'related',  label: 'Related to', defaultOn: true },
  { key: 'location', label: 'Location',   defaultOn: true },
]

/** Widths of the shown Clients columns, scaled so they still add up to 100%. */
export function scaledWidths(shown) {
  const total = shown.reduce((s, c) => s + c.width, 0) || 1
  return Object.fromEntries(shown.map((c) => [c.key, `${((c.width / total) * 100).toFixed(2)}%`]))
}
