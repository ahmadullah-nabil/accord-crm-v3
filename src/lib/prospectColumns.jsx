// ─── lib/prospectColumns.jsx ──────────────────────────────────────────────────
// step095. THE list of Prospects table columns, each defined once. The table
// (header, cells, skeleton, widths) and the toolbar's "Columns" panel both read
// this. To add a column: add ONE entry to PROSPECT_COLUMNS. A saved choice that
// has no entry for it simply gets its `defaultOn`.
//
// Entry: key · label · defaultOn · alwaysOn (cannot be hidden) · width (CSS length,
// rem or %) · align ('left' | 'right') · skel (skeleton bar width class) ·
// render(p) → cell content. Empty cells render nothing (no dash).
//
// The logic (defaults / parse / save) is plain JS at the bottom; storage is
// passed in so it is testable without a browser.
import React from 'react'
import { Link } from 'react-router-dom'
import { CopyText } from '../components/ui/CopyText.jsx'
import { StatusChip } from '../components/prospects/StatusChip.jsx'
import { lastActivityOf } from './prospectsData.js'
import { relativeTime, exactDateTime } from './relativeTime.js'

function LastActivity({ p }) {
  // step090: ONLY a real comment / follow-up time. Never the import or creation time.
  const at = lastActivityOf(p)
  if (at) return <span className="text-gray-600 tnum" title={`Last activity ${exactDateTime(at)}`}>{relativeTime(at)}</span>
  return <span className="text-faint" title="No comments or follow-ups yet">—</span>
}

export const PROSPECT_COLUMNS = [
  {
    key: 'company', label: 'Company', defaultOn: true, alwaysOn: true, width: '37%', align: 'left', skel: 'w-40',
    render: (p) => (
      <Link to={`/prospects/${p.id}`} title={p.company}
            className="block font-semibold text-gray-900 line-clamp-2 break-words hover:text-teal-700 hover:underline">
        {p.company}
      </Link>
    ),
  },
  {
    key: 'contact', label: 'Contact', defaultOn: false, width: '11rem', align: 'left', skel: 'w-24',
    render: (p) => p.contactName
      ? <p className="text-gray-700 truncate" title={p.contactName}>{p.contactName}</p> : null,
  },
  {
    key: 'designation', label: 'Designation', defaultOn: false, width: '10rem', align: 'left', skel: 'w-20',
    render: (p) => p.designation
      ? <p className="text-gray-700 truncate" title={p.designation}>{p.designation}</p> : null,
  },
  {
    key: 'phone', label: 'Phone', defaultOn: false, width: '9.5rem', align: 'left', skel: 'w-24', nowrap: true,
    render: (p) => p.contactPhone ? <CopyText text={p.contactPhone} oneLine className="text-gray-700 tnum" /> : null,
  },
  {
    key: 'headcount', label: 'Headcount', defaultOn: false, width: '6.5rem', align: 'right', skel: 'w-10', nowrap: true,
    render: (p) => p.headcount === null || p.headcount === undefined
      ? null : <span className="text-gray-700 tnum">{p.headcount.toLocaleString('en-US')}</span>,
  },
  {
    key: 'category', label: 'Category', defaultOn: true, width: '17%', align: 'left', skel: 'w-20',
    render: (p) => (
      <span className="badge bg-chip-grey-bg text-chip-grey" title={p.categoryStatus === 'archived' ? 'Archived category' : undefined}>
        {p.categoryName}
      </span>
    ),
  },
  {
    key: 'status', label: 'Status', defaultOn: true, width: '14%', align: 'left', skel: 'w-16',
    render: (p) => <StatusChip p={p} />,
  },
  {
    key: 'comments', label: 'Comments', defaultOn: true, width: '32%', align: 'left', skel: 'w-8',
    // "4 · Asked us to call after Eid": the count, then the prospect's own Comment text when it has one.
    render: (p) => p.commentCount > 0 ? (
      <span className="block truncate text-ds-13.5 tnum" title={`${p.commentCount} comment${p.commentCount === 1 ? '' : 's'}`}>
        <span className="font-semibold">{p.commentCount}</span>
        <span className="sr-only"> comments</span>
        {p.comment && <span className="text-gray-500"> · {p.comment}</span>}
      </span>
    ) : <span className="text-ds-13.5 text-faint">No comments</span>,
  },
  {
    key: 'lastActivity', label: 'Last activity', defaultOn: false, width: '8rem', align: 'left', skel: 'w-16', nowrap: true,
    render: (p) => <LastActivity p={p} />,
  },
]

// ── choice logic: the generic part lives in lib/tableColumns.js (step096). These
// wrappers keep the step095 signatures, defaults and the saved-choice key
// ('accord.prospects.columns.<user>.<company>') exactly as they were.
import * as T from './tableColumns.js'
const PREFIX = 'accord.prospects.columns'
export const columnsKey = (userId, orgId) => T.columnsStorageKey(PREFIX, userId, orgId)
export const defaultColumns = (defs = PROSPECT_COLUMNS) => T.defaultColumns(defs)
export const parseColumns = (raw, defs = PROSPECT_COLUMNS) => T.parseColumns(raw, defs)
export const serializeColumns = (map, defs = PROSPECT_COLUMNS) => T.serializeColumns(map, defs)
export const toggleColumn = (map, key, defs = PROSPECT_COLUMNS) => T.toggleColumn(map, key, defs)
export const visibleColumns = (map, defs = PROSPECT_COLUMNS) => T.visibleColumns(map, defs)
export const loadColumns = (storage, userId, orgId, defs = PROSPECT_COLUMNS) => T.loadColumns(storage, PREFIX, userId, orgId, defs)
export const saveColumns = (storage, userId, orgId, map, defs = PROSPECT_COLUMNS) => T.saveColumns(storage, PREFIX, userId, orgId, map, defs)

// Layout: Company has a % share, the other columns a fixed rem width; a spare
// column absorbs the rest so the table never opens a gap between columns. The
// table's minimum width keeps Company readable (it scrolls sideways below that).
const CHECKBOX_REM = 2.25
const ACTIONS_REM = 2.5
const COMPANY_MIN_REM = 16
export function tableMinWidth(cols) {
  const rem = cols.reduce((n, c) => (c.width.endsWith('rem') ? n + parseFloat(c.width) : n), 0)
  return `${(CHECKBOX_REM + ACTIONS_REM + COMPANY_MIN_REM + rem).toFixed(2)}rem`
}
