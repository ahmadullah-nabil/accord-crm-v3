// ─── ConvertToClientButton ────────────────────────────────────────────────────
//
// step071 / step109. "Convert to client" on a lead. Shared by LeadDetailPanel and
// LeadRecordPage. It now opens the commercial-terms dialog (ConvertToClientDialog);
// the conversion itself is one database function. If a client already exists for
// the lead the button becomes a link to it instead (double conversion is blocked).

import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import { useClientForLead } from '../../hooks/useClients.js'
import { ErrorBoundary } from '../ui/ErrorBoundary.jsx'
import { ConvertToClientDialog } from './ConvertToClientDialog.jsx'

// step115b: `className` lets the full lead page draw the design's big teal button; omitted = the old small chip button.
export function ConvertToClientButton({ lead, onNavigate, className = '', plain = false }) {
  const navigate = useNavigate()
  const existing = useClientForLead(lead?.id)
  const [open, setOpen] = useState(false)

  if (!lead) return null

  const cls = className || `flex items-center gap-1 px-2 min-h-9 rounded-md text-xs font-medium
               bg-emerald-50 text-emerald-700 hover:bg-emerald-100
               transition-colors duration-120 disabled:opacity-50`

  if (existing) {
    return (
      <button type="button" onClick={() => { onNavigate?.(); navigate(`/clients/${existing.id}`) }} className={cls}
              title="This lead was already converted — open the client">
        {!plain && <BadgeCheck size={12} />} View client
      </button>
    )
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cls}
              title="Create a client from this lead with its commercial terms">
        {!plain && <BadgeCheck size={12} />} Convert to client
      </button>
      {open && (
        <ErrorBoundary name="convert-dialog" compact title="The convert dialog could not be shown." onClose={() => setOpen(false)}>
          <ConvertToClientDialog open lead={lead} existingClient={existing} onClose={() => setOpen(false)} />
        </ErrorBoundary>
      )}
    </>
  )
}

export default ConvertToClientButton
