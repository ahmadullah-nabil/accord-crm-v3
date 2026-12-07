// ─── ClientsSummaryBar ────────────────────────────────────────────────────────
//
// step071, reduced in step083. Was: four figure tiles (Clients, Monthly revenue,
// Per employee, Fixed fee), the status chips with counts and a row of per-module
// count chips. Now: the status filter chips only, as plain labels (no number
// badges). They still read and write the same clientsStore filter the toolbar
// uses. The pricing maths (lib/clientPricing.js) is untouched — the table footer,
// the record page and the exports still use it; only this page stopped rendering
// the tiles. The module filter lives in the toolbar dropdown.

import React, { useMemo } from 'react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { CLIENT_STATUSES, optionsFrom, statusDot } from '../../lib/clientsData.js'

export function ClientsSummaryBar({ clients = [] }) {
  const { statusFilter, setStatusFilter } = useClientsStore()

  const statusItems = useMemo(() => [
    { key: 'All', label: 'All' },
    ...optionsFrom(CLIENT_STATUSES, clients, 'status').map((s) => ({
      key: s, label: s, dotClass: statusDot(s),
    })),
  ], [clients])

  return <FacetChips items={statusItems} value={statusFilter} onChange={setStatusFilter} />
}

export default ClientsSummaryBar
