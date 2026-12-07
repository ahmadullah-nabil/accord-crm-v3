// ─── ClientInfoBlock ──────────────────────────────────────────────────────────
//
// step085. The client page's Details card — same card and same "Label  Value"
// rows as the lead page (components/records/DetailsCard.jsx, Pair and
// ClampedRow from LeadInfoBlock). WHAT is shown is decided by
// lib/clientDetails.js: only fields with a value, in the groups Overview ·
// Pricing · Account · Onboarding, then Modules and Notes. A group with nothing
// in it is not drawn, so the grid reflows; a client with only a name renders
// nothing here at all.

import React from 'react'
import { DetailsCard } from '../records/DetailsCard.jsx'
import { Pair, ClampedRow } from '../leads/LeadInfoBlock.jsx'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { clientDetails } from '../../lib/clientDetails.js'

const KEY = 'accord.clientInfo.collapsed'

export function ClientInfoBlock({ client }) {
  const { splitModules } = useOrgModules()
  if (!client) return null

  const { groups, modules, notes, hasAny } = clientDetails(client)
  if (!hasAny) return null
  const { known, custom } = splitModules(modules)

  return (
    <DetailsCard storageKey={KEY}>
      {groups.length > 0 && (
        <div className="grid gap-x-8 gap-y-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <div key={g.key} className="min-w-0">
              <p className="text-xs font-medium text-gray-400 mb-0.5">{g.title}</p>
              {g.items.map((it) => (
                <Pair key={it.key} label={it.label}>
                  <span className={it.mono ? 'tnum' : undefined}>{it.value}</span>
                  {it.hint && <span className="text-xs font-normal text-gray-500"> · {it.hint}</span>}
                </Pair>
              ))}
            </div>
          ))}
        </div>
      )}
      {modules.length > 0 && (
        <div className="flex items-baseline gap-3 py-0.5">
          <span className="text-sm text-gray-500 flex-shrink-0 w-28">Modules</span>
          <span className="flex flex-wrap gap-1 min-w-0">
            {known.map((m) => <span key={m} className="badge bg-gray-100 text-gray-700">{m}</span>)}
            {custom.map((m) => (
              <span key={m} title="Not a standard module"
                    className="badge border border-dashed border-gray-300 text-gray-500">{m}</span>
            ))}
          </span>
        </div>
      )}
      {notes && <ClampedRow label="Notes" text={notes} />}
    </DetailsCard>
  )
}

export default ClientInfoBlock
