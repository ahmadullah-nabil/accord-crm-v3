// ─── AssignedManagerField (step114) ──────────────────────────────────────────
// A select of the active CRM members of the current company plus "Other", which
// reveals a text box for a manager outside the CRM. Controlled by { value, other };
// lib/managers.js turns the selection into the columns, so a user id and a typed
// name are never stored together. Used on leads and clients.
import React from 'react'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { FormField, SelectControl } from './FormKit.jsx'
import { OTHER } from '../../lib/managers.js'

export function AssignedManagerField({ value, onChange, error, required = true, label = 'Assigned manager', id = 'assigned-manager', hint, submitTried = false }) {
  const { members } = useAssignableMembers()
  const sel = value || { value: '', other: '' }
  // A stored member who is no longer in the active list still shows, so an edit does not blank them.
  const known = !sel.value || sel.value === OTHER || members.some((m) => m.id === sel.value)
  return (
    <FormField label={label} error={error} required={required} hint={hint} submitTried={submitTried}>
      <div className="w-full space-y-2">
        <SelectControl id={id} className="input-base" value={sel.value}
                onChange={(e) => onChange({ value: e.target.value, other: e.target.value === OTHER ? sel.other : '' })}>
          <option value="">Select manager…</option>
          {!known && <option value={sel.value}>Former member</option>}
          {members.filter((m) => m.name).map((m) => <option key={m.id} value={m.id}>{m.name} (CRM user)</option>)}
          <option value={OTHER}>Other (not in the CRM)…</option>
        </SelectControl>
        {sel.value === OTHER && (
          <input className="input-base" placeholder="Manager's name" aria-label="Manager name"
                 value={sel.other} onChange={(e) => onChange({ value: OTHER, other: e.target.value })} />
        )}
      </div>
    </FormField>
  )
}

export default AssignedManagerField
