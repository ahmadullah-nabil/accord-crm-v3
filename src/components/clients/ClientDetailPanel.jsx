// ─── ClientDetailPanel ────────────────────────────────────────────────────────
//
// step071. RecordShell panel for a client. Fields and badges come from
// ClientRecordContent, which the full page shares. Up/down walks the FILTERED,
// SORTED list (same rule as the lead panel) so "3 of 7" matches the rows on
// screen.

import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useClients, useDeleteClient } from '../../hooks/useClients.js'
import { useClientPermissions } from '../../hooks/usePermissions.js'
import { Avatar }      from '../ui/Avatar.jsx'
import { RecordShell } from '../ui/RecordShell.jsx'
import { ClientFields, ClientBadges } from './ClientRecordContent.jsx'

export function ClientDetailPanel() {
  const navigate = useNavigate()
  const { selectedClientId, detailPanelOpen, closeDetail, openDetail, openEditModal, applyFilters } =
    useClientsStore()
  const { data: all = [] } = useClients()
  const del = useDeleteClient()

  const client = all.find((c) => c.id === selectedClientId) ?? null
  const perms  = useClientPermissions(client)

  const ordered = applyFilters(all)
  const nav = useMemo(() => {
    const index = ordered.findIndex((c) => c.id === selectedClientId)
    if (index === -1) return null
    return {
      index,
      total: ordered.length,
      onPrev: () => index > 0 && openDetail(ordered[index - 1].id),
      onNext: () => index < ordered.length - 1 && openDetail(ordered[index + 1].id),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered.map((c) => c.id).join('|'), selectedClientId])

  const handleDelete = () => {
    if (!client) return
    if (confirm(`Delete client "${client.name || 'Unnamed client'}"?`)) {
      del.mutate(client.id)
      closeDetail()
    }
  }

  return (
    <RecordShell
      variant="panel"
      open={detailPanelOpen && Boolean(client)}
      onClose={closeDetail}
      onExpand={client ? () => { closeDetail(); navigate(`/clients/${client.id}`) } : undefined}
      avatar={client ? <Avatar name={client.name || 'Client'} size="md" /> : null}
      title={client?.name || 'Unnamed client'}
      subtitle={client?.clientGroup || undefined}
      badges={client ? <ClientBadges client={client} /> : null}
      nav={nav}
      actions={client ? (
        <>
          {perms.canEdit && (
            <button onClick={() => openEditModal(client.id)} title="Edit client"
                    className="p-1.5 rounded-md text-gray-500 hover:text-teal-600 hover:bg-teal-50 transition-colors duration-120">
              <Pencil size={15} />
            </button>
          )}
          {perms.canDelete && (
            <button onClick={handleDelete} title="Delete client"
                    className="p-1.5 rounded-md text-gray-500 hover:text-red-500 hover:bg-red-50 transition-colors duration-120">
              <Trash2 size={15} />
            </button>
          )}
        </>
      ) : null}
      fields={<ClientFields client={client} />}
      tabs={[]}
    />
  )
}

export default ClientDetailPanel
