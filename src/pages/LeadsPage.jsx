// ─── LeadsPage ────────────────────────────────────────────────────────────────
//
// step041. The page heading block is gone, matching Contacts.
//
// It was a 36px blue icon tile, an <h1> reading "Leads" and a subtitle reading
// "Manage and track your sales pipeline" — on a page reached by clicking
// "Leads" in the sidebar, under a top bar already reading "Leads".
//
// The toolbar now takes `total` and `filtered` so the header can say
// "All leads · 4 of 12". Those counts come from the store rather than a second
// filter pass, so the number in the header and the rows in the table cannot
// disagree.
//
// Everything else is untouched: same store, same initialize(), same modals and
// panels mounted in the same order for the same reasons.

import React, { useEffect } from 'react'
import { useNavigate, useNavigationType } from 'react-router-dom'
import { Target, RefreshCw } from 'lucide-react'
import { LeadsSummaryBar }  from '../components/leads/LeadsSummaryBar.jsx'
import { LeadsToolbar }     from '../components/leads/LeadsToolbar.jsx'
import { LeadsTable }       from '../components/leads/LeadsTable.jsx'
import { LeadsKanban }      from '../components/leads/LeadsKanban.jsx'
import { LeadFormModal }    from '../components/leads/LeadFormModal.jsx'
import { useLeadsStore }    from '../stores/leadsStore.js'
import { LEADS_STAGE_ENABLED } from '../lib/leadsConfig.js'
import { useColumnPrefs } from '../hooks/useColumnPrefs.js'
import { useLeadStatusFilter } from '../hooks/useLeadStatusFilter.js'
import { useLeadColumnsStore } from '../stores/leadColumnsStore.js'
import { LEAD_COLUMNS, LEAD_COLUMNS_PREFIX } from '../lib/leadColumns.jsx'
// Meeting modals are mounted here so they work when triggered from the lead panel
import { MeetingFormModal }   from '../components/meetings/MeetingFormModal.jsx'
import { MeetingDetailPanel } from '../components/meetings/MeetingDetailPanel.jsx'
// Task modals — triggered when creating follow-up tasks from a meeting opened via leads
import { TaskFormModal }      from '../components/tasks/TaskFormModal.jsx'
import { TaskDetailPanel }    from '../components/tasks/TaskDetailPanel.jsx'
import { OppFormModal }       from '../components/opportunities/OppFormModal.jsx'
// step079: scroll position of <main> when the user opens a lead, restored when
// they come back with the browser Back button (a POP navigation).
let savedScroll = 0

export function LeadsPage() {
  const { viewMode, isLoading, error, initialize, leads, getFilteredLeads,
          detailPanelOpen, selectedLeadId, closeDetail } = useLeadsStore()
  const navigate = useNavigate()
  const navType  = useNavigationType()
  // step096: visible columns, per person AND company.
  useColumnPrefs({ prefix: LEAD_COLUMNS_PREFIX, defs: LEAD_COLUMNS,
                   columns: useLeadColumnsStore((s) => s.columns), setColumns: useLeadColumnsStore.getState().setColumns })

  // step102: the token-vs-selection warning is the app-wide CompanySessionBanner (AppLayout).

  useLeadStatusFilter()   // step099: remembered Status filter, per person and company

  // step079: leads open as a full page, not a side panel. The table and Kanban
  // navigate directly; anything that still calls openDetail(id) (global search,
  // the command menu) lands here with the id selected, so forward it.
  useEffect(() => {
    if (detailPanelOpen && selectedLeadId) {
      closeDetail()
      navigate(`/leads/${selectedLeadId}`)
    }
  }, [detailPanelOpen, selectedLeadId, closeDetail, navigate])

  // Remember the scroll position while this page is mounted…
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return undefined
    const onScroll = () => { savedScroll = main.scrollTop }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [])

  // …and put it back once the rows exist, but only on Back (POP), never on a
  // fresh visit from the sidebar.
  const restored = React.useRef(false)
  useEffect(() => {
    if (restored.current || navType !== 'POP' || isLoading || leads.length === 0) return
    restored.current = true
    const target = savedScroll
    requestAnimationFrame(() => { const m = document.querySelector('main'); if (m) m.scrollTop = target })
  }, [navType, isLoading, leads.length])

  // Fetch leads from Supabase when the page mounts.
  // initialize() is a no-op if the user is not authenticated.
  useEffect(() => {
    initialize()
  }, [initialize])

  if (error && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-4">
        <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center ring-1 ring-red-200">
          <Target size={20} className="text-red-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-800 mb-1">Failed to load leads</p>
          <p className="text-xs text-gray-500 max-w-xs">{error}</p>
        </div>
        <button onClick={() => initialize()} className="btn-secondary text-sm gap-1.5">
          <RefreshCw size={14} />
          Retry
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-2 max-w-[1600px]">
        <LeadsSummaryBar />
        <LeadsToolbar total={leads.length} filtered={getFilteredLeads().length} />
        {/* Kanban is stage-based; with stages off the table is the only view. */}
        {viewMode === 'table' || !LEADS_STAGE_ENABLED ? <LeadsTable /> : <LeadsKanban />}
      </div>

      {/* Add / Edit lead modal */}
      <LeadFormModal />

      {/* Meeting modals — driven by meetingsStore, triggered from LeadDetailPanel */}
      <MeetingFormModal />
      <MeetingDetailPanel />

      {/* Task modals — triggered when creating follow-up tasks from a meeting in the lead context */}
      <TaskFormModal />
      <TaskDetailPanel />
      <OppFormModal />
    </>
  )
}

export default LeadsPage
