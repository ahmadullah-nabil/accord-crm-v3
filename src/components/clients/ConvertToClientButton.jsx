// ─── ConvertToClientButton ────────────────────────────────────────────────────
//
// step071. "Convert to client" on a lead. Shared by LeadDetailPanel and
// LeadRecordPage so the two surfaces cannot drift.
//
// Creates a client copying company, modules, assignee, OTC and MMC (as a fixed
// fee), links it back (clients.lead_id) and opens it. If a client already
// exists for the lead the button becomes a link to it instead of creating a
// second one. A failure is shown beside the button, not swallowed.

import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import { useConvertLeadToClient, useClientForLead } from '../../hooks/useClients.js'

export function ConvertToClientButton({ lead, onNavigate }) {
  const navigate = useNavigate()
  const convert  = useConvertLeadToClient()
  const existing = useClientForLead(lead?.id)
  const [error, setError] = useState('')

  if (!lead) return null

  const go = (id) => { onNavigate?.(); navigate(`/clients/${id}`) }
  const cls = `flex items-center gap-1 px-2 min-h-9 rounded-md text-xs font-medium
               bg-emerald-50 text-emerald-700 hover:bg-emerald-100
               transition-colors duration-120 disabled:opacity-50`

  if (existing) {
    return (
      <button type="button" onClick={() => go(existing.id)} className={cls}
              title="This lead was already converted — open the client">
        <BadgeCheck size={12} /> View client
      </button>
    )
  }

  return (
    <>
      <button
        type="button"
        disabled={convert.isPending}
        title="Create a client from this lead (name, modules, pricing)"
        onClick={() => {
          setError('')
          convert.mutate(lead, {
            onSuccess: (created) => go(created.id),
            onError:   (err) => setError(err?.message ?? 'Could not convert the lead.'),
          })
        }}
        className={cls}
      >
        <BadgeCheck size={12} /> {convert.isPending ? 'Converting…' : 'To client'}
      </button>
      {error && <span className="text-xs text-red-600 max-w-[14rem] truncate" title={error}>{error}</span>}
    </>
  )
}

export default ConvertToClientButton
