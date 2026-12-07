// ─── ProspectRail ─────────────────────────────────────────────────────────────
// step089. The list on the left of the prospect page: the shared RecordRail fed
// with the Prospects list's CURRENT PAGE (same filters / sort / page as the
// table, from the same cache — nothing extra is fetched). Company, category muted,
// status as a small dot (the word is the title / screen-reader text).
import React from 'react'
import { RecordRail } from '../records/RecordRail.jsx'
import { STATUS_LABEL } from '../../lib/prospectsData.js'

const DOT = { prospect: 'bg-gray-300', lead: 'bg-blue-500', client: 'bg-emerald-500' }
const searchText = (p) => [p.company, p.contactName, p.categoryName]

function Item(p) {
  const label = STATUS_LABEL[p.status] ?? 'Untouched'
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-gray-900 line-clamp-2 break-words min-w-0" title={p.company}>{p.company}</span>
        <span className="flex-shrink-0" title={label}>
          <span className={`block w-2 h-2 rounded-full ${DOT[p.status] ?? DOT.prospect}`} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
      </div>
      <p className="text-sm text-gray-500 truncate">{p.categoryName}</p>
    </>
  )
}

export function ProspectRail({ prospects, ...rest }) {
  return (
    <RecordRail
      {...rest} items={prospects} noun="prospect" plural="prospects" storageKey="accord.prospectRail.collapsed"
      searchText={searchText} renderItem={Item}
    />
  )
}

export default ProspectRail
