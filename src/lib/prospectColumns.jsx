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
import { MessageSquare } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CopyText } from '../components/ui/CopyText.jsx'
import { StatusChip } from '../components/prospects/StatusChip.jsx'
import { lastActivityOf } from './prospectsData.js'
import { relativeTime, exactDateTime } from './relativeTime.js'

function LastActivity({ p }) {
  // step090: ONLY a real comment / follow-up time. Never the import or creation time.
  const at = lastActivityOf(p)
  if (at) return <span className="text-gray-600 tnum" title={`Last activity ${exactDateTime(at)}`}>{relativeTime(at)}</span>
  return <span className="text-gray-300" title="No comments or follow-ups yet">—</span>
}

export const PROSPECT_COLUMNS = [
  {
    key: 'company', label: 'Company', defaultOn: true, alwaysOn: true, width: '38%', align: 'left', skel: 'w-40',
    render: (p) => (
      <Link to={`/prospects/${p.id}`} title={p.company}
            className="block font-medium text-gray-900 line-clamp-2 break-words hover:text-teal-700 hover:underline">
        {p.company}
      </Link>
    ),
  },
  {
    key: 'contact', label: 'Contact', defaultOn: true, width: '11rem', align: 'left', skel: 'w-24',
    render: (p) => p.contactName
      ? <p className="text-gray-700 truncate" title={p.contactName}>{p.contactName}</p> : null,
  },
  {
    key: 'designation', label: 'Designation', defaultOn: false, width: '10rem', align: 'left', skel: 'w-20',
    render: (p) => p.designation
      ? <p className="text-gray-700 truncate" title={p.designation}>{p.designation}</p> : null,
  },
  {
    key: 'phone', label: 'Phone', defaultOn: true, width: '9.5rem', align: 'left', skel: 'w-24', nowrap: true,
    render: (p) => p.contactPhone ? <CopyText text={p.contactPhone} oneLine className="text-gray-700 tnum" /> : null,
  },
  {
    key: 'headcount', label: 'Headcount', defaultOn: false, width: '6.5rem', align: 'right', skel: 'w-10', nowrap: true,
    render: (p) => p.headcount === null || p.headcount === undefined
      ? null : <span className="text-gray-700 tnum">{p.headcount.toLocaleString('en-US')}</span>,
  },
  {
    key: 'category', label: 'Category', defaultOn: false, width: '10rem', align: 'left', skel: 'w-20',
    render: (p) => (
      <span className="badge bg-gray-100 text-gray-600" title={p.categoryStatus === 'archived' ? 'Archived category' : undefined}>
        {p.categoryName}
      </span>
    ),
  },
  {
    key: 'status', label: 'Status', defaultOn: false, width: '7rem', align: 'left', skel: 'w-16',
    render: (p) => <StatusChip p={p} />,
  },
  {
    key: 'comments', label: 'Comments', defaultOn: true, width: '6.5rem', align: 'left', skel: 'w-8',
    render: (p) => p.commentCount > 0 ? (
      <span className="inline-flex items-center gap-1 text-gray-600 tnum" title={`${p.commentCount} comment${p.commentCount === 1 ? '' : 's'}`}>
        <MessageSquare size={12} className="text-gray-400" aria-hidden="true" />
        {p.commentCount}
        <span className="sr-only"> comments</span>
      </span>
    ) : null,
  },
  {
    key: 'lastActivity', label: 'Last activity', defaultOn: false, width: '8rem', align: 'left', skel: 'w-16', nowrap: true,
    render: (p) => <LastActivity p={p} />,
  },
]

// ── choice logic (pure) ──────────────────────────────────────────────────────
export const columnsKey = (userId, orgId) => `accord.prospects.columns.${userId ?? 'anon'}.${orgId ?? 'none'}`

/** { key: boolean } for every column; Company is always true. */
export function defaultColumns(defs = PROSPECT_COLUMNS) {
  return Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : c.defaultOn]))
}

/** Saved text → full { key: boolean }. Corrupt text, unknown keys, non-boolean
 *  values and missing keys all fall back to the defaults. */
export function parseColumns(raw, defs = PROSPECT_COLUMNS) {
  const out = defaultColumns(defs)
  let o = null
  try { o = JSON.parse(raw) } catch { /* corrupt → defaults */ }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out
  for (const c of defs) {
    if (c.alwaysOn) continue
    if (typeof o[c.key] === 'boolean') out[c.key] = o[c.key]
  }
  return out
}

export const serializeColumns = (map, defs = PROSPECT_COLUMNS) =>
  JSON.stringify(Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : Boolean(map?.[c.key])])))

export function toggleColumn(map, key, defs = PROSPECT_COLUMNS) {
  const c = defs.find((d) => d.key === key)
  if (!c || c.alwaysOn) return map
  return { ...map, [key]: !map[key] }
}

/** The columns to draw, in config order. Company is always included. */
export const visibleColumns = (map, defs = PROSPECT_COLUMNS) =>
  defs.filter((c) => c.alwaysOn || map?.[c.key])

export function loadColumns(storage, userId, orgId, defs = PROSPECT_COLUMNS) {
  try { return parseColumns(storage.getItem(columnsKey(userId, orgId)), defs) } catch { return defaultColumns(defs) }
}
export function saveColumns(storage, userId, orgId, map, defs = PROSPECT_COLUMNS) {
  try { storage.setItem(columnsKey(userId, orgId), serializeColumns(map, defs)) } catch { /* private mode */ }
}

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
