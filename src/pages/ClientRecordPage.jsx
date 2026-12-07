// ─── ClientRecordPage ─────────────────────────────────────────────────────────
//
// step071. /clients/:id — the deep-linkable full record. Reads the shared list
// cache (useClients), the same data the table and panel read, so there is one
// source of truth. A cold arrival waits for the list before it can say "not
// found".

import React, { useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BadgeCheck, Pencil, Trash2, RefreshCw } from 'lucide-react'
import { useClients, useDeleteClient } from '../hooks/useClients.js'
import { useClientsStore }       from '../stores/clientsStore.js'
import { useClientPermissions }  from '../hooks/usePermissions.js'
import { Avatar }                from '../components/ui/Avatar.jsx'
import { RecordShell }           from '../components/ui/RecordShell.jsx'
import { ClientFields, ClientBadges } from '../components/clients/ClientRecordContent.jsx'
import { ClientFormModal }       from '../components/clients/ClientFormModal.jsx'

export function ClientRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: all = [], isLoading, isError, error, refetch } = useClients()
  const { openEditModal, applyFilters } = useClientsStore()
  const del = useDeleteClient()

  const client = all.find((c) => c.id === id) ?? null
  const perms  = useClientPermissions(client)

  const ordered = applyFilters(all)
  const nav = useMemo(() => {
    const index = ordered.findIndex((c) => c.id === id)
    if (index === -1) return null
    return {
      index,
      total: ordered.length,
      onPrev: () => index > 0 && navigate(`/clients/${ordered[index - 1].id}`),
      onNext: () => index < ordered.length - 1 && navigate(`/clients/${ordered[index + 1].id}`),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered.map((c) => c.id).join('|'), id, navigate])

  const handleDelete = () => {
    if (!client) return
    if (confirm(`Delete client "${client.name || 'Unnamed client'}"?`)) {
      del.mutate(client.id)
      navigate('/clients')
    }
  }

  if (isError) {
    return <CentredState title="Failed to load client" detail={error?.message}
                         actionLabel="Retry" onAction={() => refetch()} />
  }
  if (!client && !isLoading) {
    return <CentredState title="Client not found"
                         detail="It may have been deleted, or you may not have access to it."
                         actionLabel="Back to clients" onAction={() => navigate('/clients')} />
  }

  return (
    <>
      <RecordShell
        variant="page"
        breadcrumb="Clients"
        onBack={() => navigate('/clients')}
        isLoading={!client}
        avatar={client ? <Avatar name={client.name || 'Client'} size="md" /> : null}
        title={client ? (client.name || 'Unnamed client') : 'Loading…'}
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
      <ClientFormModal />
    </>
  )
}

function CentredState({ title, detail, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
      <div className="w-10 h-10 bg-red-500/10 rounded-lg flex items-center justify-center">
        <BadgeCheck size={18} className="text-red-500" />
      </div>
      <div>
        <p className="text-sm font-medium text-gray-900 mb-0.5">{title}</p>
        {detail && <p className="text-xs text-gray-500 max-w-xs">{detail}</p>}
      </div>
      <button onClick={onAction} className="btn-secondary">
        <RefreshCw size={13} /> {actionLabel}
      </button>
    </div>
  )
}

export default ClientRecordPage
