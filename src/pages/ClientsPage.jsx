// ─── ClientsPage ──────────────────────────────────────────────────────────────
//
// step071. Existing, paying clients: modules, headcount, monthly amount.
//
// React Query for data (useClients), Zustand for UI state (clientsStore) — the
// Opportunities arrangement, not Leads' Zustand-array-as-cache. Panel and form
// modal are mounted here, in the order the other module pages mount theirs.

import React, { useEffect, useRef } from 'react'
import { useNavigate, useNavigationType } from 'react-router-dom'
import { BadgeCheck, RefreshCw } from 'lucide-react'
import { useClients }          from '../hooks/useClients.js'
import { useClientsStore }     from '../stores/clientsStore.js'
import { ClientsSummaryBar }   from '../components/clients/ClientsSummaryBar.jsx'
import { ClientsToolbar }      from '../components/clients/ClientsToolbar.jsx'
import { ClientsTable }        from '../components/clients/ClientsTable.jsx'
import { ClientFormModal }     from '../components/clients/ClientFormModal.jsx'
import { UnauthorizedState }   from '../components/ui/UnauthorizedState.jsx'

// step085: scroll position of <main> when the user opens a client, restored on
// the browser Back button (a POP navigation) — same as the Leads page.
let savedScroll = 0

export function ClientsPage() {
  const { data: all = [], isLoading, isError, error, refetch } = useClients()
  const navigate = useNavigate()
  const navType  = useNavigationType()
  const { detailPanelOpen, selectedClientId, closeDetail } = useClientsStore()

  // Clients open as a full page. Anything that still calls openDetail(id)
  // lands here with the id selected, so forward it.
  useEffect(() => {
    if (detailPanelOpen && selectedClientId) {
      closeDetail()
      navigate(`/clients/${selectedClientId}`)
    }
  }, [detailPanelOpen, selectedClientId, closeDetail, navigate])

  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return undefined
    const onScroll = () => { savedScroll = main.scrollTop }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [])

  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || navType !== 'POP' || isLoading || all.length === 0) return
    restored.current = true
    const target = savedScroll
    requestAnimationFrame(() => { const m = document.querySelector('main'); if (m) m.scrollTop = target })
  }, [navType, isLoading, all.length])

  const applyFilters = useClientsStore((s) => s.applyFilters)
  // Subscribe to every filter so the list re-derives when any of them changes.
  useClientsStore((s) => [
    s.searchQuery, s.statusFilter, s.groupFilter, s.pricingFilter, s.moduleFilter,
    s.paymentFilter, s.assigneeFilter, s.reviewFilter, s.sortField, s.sortDir,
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

      <ClientFormModal />
    </>
  )
}

export default ClientsPage
