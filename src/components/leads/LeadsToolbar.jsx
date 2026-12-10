// ─── LeadsToolbar ─────────────────────────────────────────────────────────────
//
// step041. The three-row card is now one ViewHeader row.
//
// The old toolbar was a `card` holding three stacked rows: All/Mine tabs, then
// search + view toggle + actions, then a row of filter selects. Around 140px
// before the first lead. This is one row on the page, no card, no shadow.
//
// EVERYTHING FUNCTIONAL IS CARRIED OVER
// ─────────────────────────────────────
// Same four filters, same isManager() gate on Import, same ExportButton, same
// ImportModal with its ['leads'] invalidation, same All/Mine presets, same
// Table/Kanban toggle. Only the layout moved.
//
// WHERE THE TWO EXTRA CONTROLS WENT
// ─────────────────────────────────
// Contacts needed neither of these, so ViewHeader had nowhere to put them. It
// now takes a `leading` slot on the left, beside the count, and both live
// there — because both change WHICH ROWS OR WHAT FRAME you are looking at,
// which is what the left side of the header already states. Import, Export and
// New Lead stay on the right in `actions`, because they act on the data rather
// than describe it.
//
// isMineActive keeps its original definition: assignee is me AND every other
// filter is clear. That is stricter than "assignee is me" and deliberately so
// — with a stage filter also applied, neither tab is the truth, and lighting
// one up would claim otherwise.

import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LayoutList, Kanban } from 'lucide-react'
import { useLeadsStore, STAGES, PRIORITIES, SOURCES } from '../../stores/leadsStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore }  from '../../stores/authStore.js'
import { isManager }     from '../../lib/permissions.js'
import { useImportRefresh } from '../../hooks/useImportRefresh.js'
import { ImportNotice } from '../ui/ImportNotice.jsx'
import { ImportModal }   from '../import-export/ImportModal.jsx'
import { ExportButton }  from '../import-export/ExportButton.jsx'
import { ViewHeader }    from '../ui/ViewHeader.jsx'
import { ColumnsControl } from '../ui/ColumnsControl.jsx'
import { useLeadColumnsStore } from '../../stores/leadColumnsStore.js'
import { LEAD_COLUMNS } from '../../lib/leadColumns.jsx'
import { useImportRequest } from '../ui/ListEmpty.jsx'
import { Segmented, SegButton } from '../ui/Segmented.jsx'
import { LEADS_STAGE_ENABLED } from '../../lib/leadsConfig.js'
import { countByStatus, searchWidensStatus } from '../../lib/leadStatus.js'
import { FacetChips } from '../ui/FacetChips.jsx'

// step115: status tabs, in the design's order. Onboarded is conversion-only and converted leads are hidden, so no tab.
const TAB_ORDER = [['active', 'Active'], ['paused', 'Paused'], ['unlikely', 'Unlikely'], ['lost', 'Lost']]

// The tab that is lit: the status actually in force (an untouched default is Active).
const widenedStatus = (f) => (f === 'All' ? 'All' : f)

export function LeadsToolbar({ total, filtered }) {
  const navigate = useNavigate()
  const {
    searchQuery, setSearchQuery,
    stageFilter, setStageFilter,
    priorityFilter, setPriorityFilter,
    sourceFilter, setSourceFilter,
    assigneeFilter, setAssigneeFilter,
    statusFilter, statusChosen, setStatusFilter, resetStatusFilter,
    viewMode, setViewMode,
    clearFilters, getFilteredLeads, leads: allLeads,
  } = useLeadsStore()

  const { columns, toggleColumn, resetColumns } = useLeadColumnsStore()
  const user      = useAuthStore((s) => s.user)
  const canImport = isManager(user)
  const [showImport, setShowImport] = useState(false)
  useImportRequest('leads', () => setShowImport(true))   // step091: empty-state Import button
  const { afterImport, onClosed: onImportClosed } = useImportRefresh('leads')

  const { names: assigneeNames } = useAssignableMembers()
  const statusCounts = Object.fromEntries(countByStatus(allLeads).map((c) => [c.key, c.count]))
  const tabItems = [
    ...TAB_ORDER.map(([key, label]) => ({ key, label, count: statusCounts[key] ?? 0 })),
    { key: 'All', label: 'All', count: allLeads.length },
  ]
  const activeTab = widenedStatus(statusFilter)

  const isMineActive =
    assigneeFilter === (user?.name ?? '') &&
    stageFilter === 'All' && priorityFilter === 'All' &&
    sourceFilter === 'All' && !statusChosen && searchQuery === ''

  const hasFilters =
    Boolean(searchQuery) || stageFilter !== 'All' || priorityFilter !== 'All' ||
    sourceFilter !== 'All' || assigneeFilter !== 'All' || (statusChosen && statusFilter !== 'All')
  // step105: the untouched Active default is shown by its own control, so it does not light "Clear";
  // but it does hide leads, so the import notice and the empty state still count it.
  const hidesByStatus = statusFilter !== 'All'
  const widened = searchWidensStatus(statusFilter, statusChosen, searchQuery)
  // All / Mine go back to the default view: every filter off, status back on Active.
  const resetView = () => { clearFilters(); resetStatusFilter() }

  return (
    <>
      <ViewHeader
        title={isMineActive ? 'My leads' : 'Leads'}
        subtitle={`${statusCounts.active ?? 0} active of ${allLeads.length}`}
        tabs={<FacetChips exclusive label="Lead status" items={tabItems} value={activeTab} onChange={setStatusFilter} />}
        leading={
          <>
            <Segmented>
              <SegButton active={!isMineActive} onClick={resetView}>
                All
              </SegButton>
              <SegButton
                active={isMineActive}
                onClick={() => { resetView(); setAssigneeFilter(user?.name ?? 'All') }}
              >
                Mine
              </SegButton>
            </Segmented>

            {/* Kanban is stage-based: the toggle only exists with stages on. */}
            {LEADS_STAGE_ENABLED && (
            <Segmented>
              <SegButton active={viewMode === 'table'} onClick={() => setViewMode('table')}>
                <LayoutList size={12} /> Table
              </SegButton>
              <SegButton active={viewMode === 'kanban'} onClick={() => setViewMode('kanban')}>
                <Kanban size={12} /> Kanban
              </SegButton>
            </Segmented>
            )}
          </>
        }
        search={{
          value: searchQuery,
          onChange: setSearchQuery,
          placeholder: 'Search leads',
        }}
        filters={[
          ...(LEADS_STAGE_ENABLED
            ? [{ label: 'Stage', value: stageFilter, onChange: setStageFilter, options: STAGES }]
            : []),
          { label: 'Priority', value: priorityFilter, onChange: setPriorityFilter, options: PRIORITIES },
          // step099/105: Lead Status. Reads "Status: Active" so it is plain why some leads are hidden;
          // the idle option is "All statuses" (an explicit choice, kept while you stay in the app).
          { label: 'Source',   value: sourceFilter,   onChange: setSourceFilter,   options: SOURCES },
          { label: 'Assigned manager', wide: true, value: assigneeFilter, onChange: setAssigneeFilter, options: assigneeNames },
        ]}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        optionsSlot={viewMode === 'table' && <ColumnsControl defs={LEAD_COLUMNS} columns={columns} onToggle={toggleColumn} onReset={resetColumns} />}
        actions={
          <>
            {canImport && (
              <button
                onClick={() => setShowImport(true)}
                className="btn-secondary"
                title="Import leads from CSV"
              >
                Import
              </button>
            )}
            <ExportButton entityType="lead" records={getFilteredLeads()} />
            <button onClick={() => navigate('/leads/new')} className="btn-primary">
              New lead
            </button>
          </>
        }
      />

      {/* step101: the list and every dependent number reload as soon as the import succeeds; the
          result dialog stays open until the person closes it, and closing it goes to the top. */}
      {widened && (
        <p className="text-xs text-gray-500 px-1" role="status">Showing all statuses for this search</p>
      )}
      <ImportNotice module="leads" visible={filtered} hasFilters={hasFilters || hidesByStatus} onClear={clearFilters} />

      {showImport && (
        <ImportModal
          entityType="lead"
          onClose={() => { setShowImport(false); onImportClosed() }}
          onSuccess={(n) => afterImport(n, filtered)}
        />
      )}
    </>
  )
}

// step044: Segmented and SegButton moved to components/ui/Segmented.jsx now
// that Opportunities is the second caller — which is the graduation condition
// the step041 note set for them. Markup unchanged.

export default LeadsToolbar
