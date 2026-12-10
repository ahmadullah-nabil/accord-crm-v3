// ─── ClientDetailParts (step115b, Batch 3) ───────────────────────────────────
// The pieces of design-reference/client-detail.html that are not tab bodies: the header card, the four
// stat cards, and the Assigned manager / Modules and portal cards of the right-hand column.
import React, { useState } from 'react'
import { Avatar } from '../ui/Avatar.jsx'
import { initials } from '../../lib/initials.js'
import { AssignedManagerField } from '../ui/AssignedManagerField.jsx'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useUpdateClient } from '../../hooks/useClients.js'
import { statusColor } from '../../lib/clientsData.js'
import { selectionFromRow, managerColumns, hasManager } from '../../lib/managers.js'
import { contractProgress, formatDate } from '../../lib/clientDetailView.js'

const CARD = 'bg-white border border-gray-200 rounded-3xl'

export function HeaderCard({ client, today }) {
  const progress = contractProgress(client, today)
  return (
    <div className={`${CARD} p-6 flex flex-wrap gap-x-6 gap-y-5 items-center justify-between`}>
      <div className="flex gap-[18px] items-center min-w-0 flex-1 basis-[260px]">
        <Avatar name={client.name || 'Client'} size="xl" photo={false} />
        <div className="flex flex-col gap-2 min-w-0">
          <h1 className="m-0 text-[26px] leading-[1.2] font-bold text-gray-900 font-sans">{client.name || 'Unnamed client'}</h1>
          <div className="flex gap-2 items-center flex-wrap">
            {client.status && <span className={`badge leading-[1.45] ${statusColor(client.status)}`}>{client.status}</span>}
            {client.termMonths && <span className="badge leading-[1.45] bg-chip-grey-bg text-chip-grey">{client.termMonths}-month term</span>}
            {client.managerName && <span className="text-[13px] text-gray-500">Assigned manager: {client.managerName}</span>}
          </div>
        </div>
      </div>
      <div className="w-[430px] max-w-full flex-none flex flex-col gap-2.5">
        <div className="flex justify-between text-[13px]">
          {[['Signed', client.signingDate], ['Contract start', client.contractStartDate], ['Contract end', client.contractEndDate]].map(([l, v]) => (
            <div key={l}><div className="text-gray-500 text-xs">{l}</div><div className="font-semibold">{formatDate(v)}</div></div>
          ))}
        </div>
        {progress && (
          <>
            <div className="h-2 rounded bg-gray-200" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.day}>
              <div className="h-2 rounded bg-teal-600" style={{ width: `${Math.max(2, progress.pct)}%` }} />
            </div>
            <div className="text-xs text-gray-500">Day {progress.day} of {progress.total}</div>
          </>
        )}
      </div>
    </div>
  )
}

export function StatCards({ cards }) {
  if (!cards.length) return null
  return (
    <div className="grid grid-cols-2 gap-4 lg:flex">
      {cards.map((c) => (
        <div key={c.label} className={`lg:flex-1 min-w-0 ${CARD} px-5 py-[18px] flex flex-col gap-1`}>
          <div className="text-ds-12.5 text-gray-500">{c.label}</div>
          <div className="text-[22px] font-bold">{c.value}</div>
          <div className={`text-ds-12.5 ${c.alert ? 'text-chip-red' : 'text-gray-500'}`}>{c.sub}</div>
        </div>
      ))}
    </div>
  )
}

export function ManagerCard({ client, canEdit }) {
  const { members } = useAssignableMembers()
  const update = useUpdateClient()
  const [sel, setSel] = useState(null)       // null = not changing
  const [error, setError] = useState('')
  const name = client.managerName || ''
  const inCrm = Boolean(client.assignedManagerUserId)
  const save = () => {
    setError('')
    update.mutate({ id: client.id, ...managerColumns(sel, members) }, {
      onSuccess: () => setSel(null), onError: (e) => setError(e?.message ?? 'Could not change the manager.'),
    })
  }
  return (
    <section className={`${CARD} p-5 flex flex-col gap-3`} aria-label="Assigned manager">
      <div className="text-[13px] font-bold">Assigned manager</div>
      {name ? (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-teal-50 text-teal-800 font-bold flex items-center justify-center flex-none">
            {initials(name)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{name}</div>
            <div className="text-ds-12.5 text-gray-500">{inCrm ? 'CRM user' : 'Outside the CRM'}</div>
          </div>
          {canEdit && sel === null && (
            <button type="button" className="btn-secondary min-h-9 !px-3 !text-[13px]" onClick={() => setSel(selectionFromRow(client))}>Change</button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="text-gray-500 text-ds-13.5">No manager assigned.</div>
          {canEdit && sel === null && <button type="button" className="btn-secondary min-h-9 !px-3 !text-[13px]" onClick={() => setSel(selectionFromRow(client))}>Change</button>}
        </div>
      )}
      {sel !== null ? (
        <div className="flex flex-col gap-2">
          <AssignedManagerField value={sel} onChange={setSel} required={false} label="Assigned manager" id="client-manager" />
          {error && <p className="text-xs text-chip-red" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-primary min-h-9" disabled={update.isPending || !hasManager(sel)} onClick={save}>{update.isPending ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => { setSel(null); setError('') }}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="text-ds-12.5 text-gray-500">Pick a CRM user, or choose Other to type a name outside the CRM.</div>
      )}
    </section>
  )
}

export function ModulesCard({ client }) {
  const modules = client.modules ?? []
  return (
    <section className={`${CARD} p-5 flex flex-col gap-3`} aria-label="Modules and portal">
      <div className="text-[13px] font-bold">Modules and portal</div>
      {modules.length > 0
        ? (
          <div className="flex gap-2 flex-wrap">
            {modules.map((m) => <span key={m} className="badge !py-1 text-ds-12.5 leading-[1.45] bg-chip-grey-bg text-chip-grey">{m}</span>)}
          </div>
        )
        : <div className="text-ds-13.5 text-gray-500">No modules yet.</div>}
      {client.subdomain && <div className="text-[13px] text-gray-500">{client.subdomain}</div>}
    </section>
  )
}
