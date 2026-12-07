// ─── ClientsPage ──────────────────────────────────────────────────────────────
//
// step071. Existing, paying clients: modules, headcount, monthly amount.
//
// React Query for data (useClients), Zustand for UI state (clientsStore) — the
// Opportunities arrangement, not Leads' Zustand-array-as-cache. Panel and form
// modal are mounted here, in the order the other module pages mount theirs.

import React from 'react'
import { BadgeCheck, RefreshCw } from 'lucide-react'
import { useClients }          from '../hooks/useClients.js'
import { useClientsStore }     from '../stores/clientsStore.js'
import { ClientsSummaryBar }   from '../components/clients/ClientsSummaryBar.jsx'
import { ClientsToolbar }      from '../components/clients/ClientsToolbar.jsx'
import { ClientsTable }        from '../components/clients/ClientsTable.jsx'
import { ClientDetailPanel }   from '../components/clients/ClientDetailPanel.jsx'
import { ClientFormModal }     from '../components/clients/ClientFormModal.jsx'
import { UnauthorizedState }   from '../components/ui/UnauthorizedState.jsx'

export function ClientsPage() {
  const { data: all = [], isLoading, isError, error, refetch } = useClients()
  const applyFilters = useClientsStore((s) => s.applyFilters)
  // Subscribe to every filter so the list re-derives when any of them changes.
  useClientsStore((s) => [
    s.searchQuery, s.statusFilter, s.groupFilter, s.pricingFilter, s.moduleFilter,
    s.paymentFilter, s.assigneeFilter, s.sortField, s.sortDir,
  ].join('|'))

  const filtered = applyFilters(all)

  if (isError) {
    if (error?.isUnauthorized) {
      return <UnauthorizedState message={error.message} onRetry={refetch} />
    }
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-4">
        <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center ring-1 ring-red-200">
          <BadgeCheck size={20} className="text-red-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-800 mb-1">Failed to load clients</p>
          <p className="text-xs text-gray-500 max-w-xs">
            {error?.message ?? 'An unexpected error occurred.'}
          </p>
        </div>
        <button onClick={() => refetch()} className="btn-secondary text-sm gap-1.5">
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-2 max-w-[1600px]">
        <ClientsSummaryBar clients={all} />
        <ClientsToolbar clients={all} filtered={filtered} total={all.length} />
        <ClientsTable clients={filtered} isLoading={isLoading} />
      </div>

      <ClientDetailPanel />
      <ClientFormModal />
    </>
  )
}

export default ClientsPage
