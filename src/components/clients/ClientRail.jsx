// ─── ClientRail ───────────────────────────────────────────────────────────────
//
// step085. The client list on the left of the client page: the shared
// RecordRail (components/records/RecordRail.jsx) with a client row — name, the
// group muted, headcount if present, and the status as a small dot (the word is
// the dot's title / screen-reader text, so colour is not the only signal).

import React from 'react'
import { RecordRail } from '../records/RecordRail.jsx'
import { statusDot } from '../../lib/clientsData.js'
import { hasAmount, hasValue } from '../../lib/hasValue.js'

const KEY = 'accord.clientRail.collapsed'
const searchText = (c) => [c.name, c.clientGroup, c.managerName]

function Item(c) {
  const meta = [c.clientGroup, hasAmount(c.headcount) ? `${Number(c.headcount).toLocaleString('en-US')} emp` : null]
    .filter(hasValue).join(' · ')
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-gray-900 line-clamp-2 break-words min-w-0" title={c.name || undefined}>{c.name || 'Unnamed client'}</span>
        {hasValue(c.status) && (
          <span className="flex-shrink-0" title={c.status}>
            <span className={`block w-2 h-2 rounded-full ${statusDot(c.status)}`} aria-hidden="true" />
            <span className="sr-only">{c.status}</span>
          </span>
        )}
      </div>
      {meta && <p className="text-sm text-gray-500 truncate" title={meta}>{meta}</p>}
    </>
  )
}

export function ClientRail({ clients, ...rest }) {
  return (
    <RecordRail
      {...rest} items={clients} noun="client" plural="clients" storageKey={KEY}
      searchText={searchText} renderItem={Item}
    />
  )
}

export default ClientRail
