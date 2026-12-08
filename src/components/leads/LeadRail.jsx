// ─── LeadRail ─────────────────────────────────────────────────────────────────
//
// step079. The lead list on the left of the lead page. step085: the rail itself
// is components/records/RecordRail.jsx (shared with the client page); this file
// only says what a LEAD row looks like and what the search matches. Same
// storage key, same labels, same markup as before.

import React from 'react'
import { RecordRail } from '../records/RecordRail.jsx'
import { formatShortDate } from '../../lib/leadActivity.js'
import { LeadStatusChip } from './LeadStatus.jsx'
import { statusOf, DEFAULT_LEAD_STATUS } from '../../lib/leadStatus.js'

const KEY = 'accord.leadRail.collapsed'
const searchText = (l) => [l.company, l.name, l.phone, l.email]

function Item(l) {
  const contact = l.phone || l.email
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-gray-900 line-clamp-2 break-words min-w-0" title={l.company || l.name || undefined}>{l.company || l.name || 'Unnamed lead'}</span>
        {l.lastActivity && (
          <span className="text-xs text-gray-400 tnum flex-shrink-0">{formatShortDate(l.lastActivity)}</span>
        )}
      </div>
      {statusOf(l) !== DEFAULT_LEAD_STATUS && <div className="mt-0.5"><LeadStatusChip status={statusOf(l)} /></div>}   {/* step099: only when not Active */}
      {l.company && l.name && <p className="text-sm text-gray-500 truncate" title={l.name}>{l.name}</p>}
      {contact && <p className="text-xs text-gray-400 truncate" title={contact}>{contact}</p>}
    </>
  )
}

export function LeadRail({ leads, ...rest }) {
  return (
    <RecordRail
      {...rest} items={leads} noun="lead" plural="leads" storageKey={KEY}
      searchText={searchText} renderItem={Item}
    />
  )
}

export default LeadRail
