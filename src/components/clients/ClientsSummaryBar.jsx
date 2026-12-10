// step117b: the view tabs of design-reference/clients-ending-soon.html — Active / Contracts ending soon / Offboarded / All,
// with counts from the real client list. (step115 had one chip per status here; the status stays a filter in the toolbar.)
import React, { useMemo } from 'react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { isOffboarded, endingSoonRows } from '../../lib/clientOffboarding.js'
import { todayLocal } from '../../lib/dates.js'

export function clientViewCounts(clients = [], today = todayLocal()) {
  const off = clients.filter(isOffboarded).length
  return { active: clients.length - off, ending: endingSoonRows(clients, 90, today).length, offboarded: off, all: clients.length }
}

export function ClientsSummaryBar({ clients = [] }) {
  const { viewFilter, setViewFilter } = useClientsStore()
  const n = useMemo(() => clientViewCounts(clients), [clients])
  const items = [
    { key: 'active', label: 'Active', count: n.active },
    { key: 'ending', label: 'Contracts ending soon', count: n.ending },
    { key: 'offboarded', label: 'Offboarded', count: n.offboarded },
    { key: 'all', label: 'All', count: n.all },
  ]
  return <FacetChips exclusive label="Clients view" items={items} value={viewFilter} onChange={setViewFilter} />
}

export default ClientsSummaryBar
