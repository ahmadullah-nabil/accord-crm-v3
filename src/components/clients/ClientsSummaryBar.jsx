// step115: status tabs with counts from the real client list.
import React, { useMemo } from 'react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { CLIENT_STATUSES, optionsFrom } from '../../lib/clientsData.js'

export function ClientsSummaryBar({ clients = [] }) {
  const { statusFilter, setStatusFilter } = useClientsStore()
  const items = useMemo(() => [
    { key: 'All', label: 'All', count: clients.length },
    ...optionsFrom(CLIENT_STATUSES, clients, 'status').map((s) => ({
      key: s, label: s, count: clients.filter((c) => c.status === s).length,
    })),
  ], [clients])
  return <FacetChips exclusive label="Client status" items={items} value={statusFilter} onChange={setStatusFilter} />
}

export default ClientsSummaryBar
