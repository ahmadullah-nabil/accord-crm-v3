// ─── ClientsToolbar ───────────────────────────────────────────────────────────
//
// step071. One ViewHeader row, same shape as LeadsToolbar. Table only (the
// default view); there is no Kanban for clients.
//
// Filter options are the suggested lists PLUS any other value present in the
// data, so an imported "Pilot" status or a third client group is filterable
// without a code change. Import is manager+, like leads and contacts.

import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isManager } from '../../lib/permissions.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { moduleKey } from '../../lib/moduleList.js'
import { optionsFrom, CLIENT_STATUSES } from '../../lib/clientsData.js'
import { Segmented, SegButton } from '../ui/Segmented.jsx'
import { ENDING_CHIPS, OFFBOARDED } from '../../lib/clientOffboarding.js'
import { clientViewCounts } from './ClientsSummaryBar.jsx'
import { BILLING_OPTIONS } from '../../lib/clientBilling.js'
import { ClientsSummaryBar } from './ClientsSummaryBar.jsx'
import { useImportRefresh } from '../../hooks/useImportRefresh.js'
import { ImportNotice } from '../ui/ImportNotice.jsx'
import { ImportModal }  from '../import-export/ImportModal.jsx'
import { ExportButton } from '../import-export/ExportButton.jsx'
import { ViewHeader }   from '../ui/ViewHeader.jsx'
import { ColumnsControl } from '../ui/ColumnsControl.jsx'
import { useClientColumnsStore } from '../../stores/listColumnsStore.js'
import { CLIENT_COLUMNS } from '../../lib/listColumns.js'
import { useImportRequest } from '../ui/ListEmpty.jsx'

const REVIEW_DUE = 'Due within 90 days'
const REVIEW_NONE = 'No terms yet'

export function ClientsToolbar({ clients = [], filtered = [], total }) {
  const {
    searchQuery, setSearchQuery,
    moduleFilter, setModuleFilter,
    assigneeFilter, setAssigneeFilter,
    reviewFilter, setReviewFilter,
    billingFilter, setBillingFilter,
    statusFilter, setStatusFilter,
    viewFilter, endingChip, setEndingChip,
    clearFilters,
  } = useClientsStore()
  const navigate = useNavigate()
  const { columns, toggleColumn, resetColumns } = useClientColumnsStore()

  const user      = useAuthStore((s) => s.user)
  const canImport = isManager(user)
  const [showImport, setShowImport] = useState(false)
  useImportRequest('clients', () => setShowImport(true))   // step091: empty-state Import button
  const { afterImport, onClosed: onImportClosed } = useImportRefresh('clients')
  const { names: assigneeNames } = useAssignableMembers()
  const { names: activeModuleNames, byName } = useOrgModules()

  // step077: active managed modules, plus free-text names clients carry. An
  // ARCHIVED module is not offered here (it still shows as a chip on records).
  const modules  = useMemo(() => {
    const extra = clients.flatMap((c) => c.modules ?? []).filter((m) => !byName.has(moduleKey(m)))
    return optionsFrom(activeModuleNames, extra.map((m) => ({ m })), 'm')
  }, [clients, activeModuleNames, byName])

  const hasFilters =
    Boolean(searchQuery) || statusFilter !== 'All' || moduleFilter !== 'All' ||
    assigneeFilter !== 'All' || reviewFilter !== 'All' || billingFilter !== 'All'
  const noTerms = clients.filter((c) => c.hasTerms === false && c.status !== OFFBOARDED).length
  const statuses = useMemo(() => optionsFrom(CLIENT_STATUSES, clients, 'status').filter((v) => v !== OFFBOARDED), [clients])
  const needDecision = useMemo(() => clientViewCounts(clients).ending, [clients])

  return (
    <>
      <ViewHeader
        title="Clients"
        count={total}
        subtitle={needDecision > 0 ? `${needDecision} need a renewal decision` : undefined}
        tabs={<ClientsSummaryBar clients={clients} />}
        search={{ value: searchQuery, onChange: setSearchQuery, placeholder: 'Search clients', width: 280 }}
        filters={[
          { label: 'Status', value: statusFilter, onChange: setStatusFilter, options: statuses },
          { label: 'Module',  value: moduleFilter,  onChange: setModuleFilter,  options: modules },
          { label: 'Assigned manager', wide: true, value: assigneeFilter, onChange: setAssigneeFilter, options: assigneeNames },
          { label: 'Billing', value: billingFilter, onChange: setBillingFilter, options: BILLING_OPTIONS },
          { label: 'Price review', width: 160, value: reviewFilter === 'due90' ? REVIEW_DUE : reviewFilter === 'noTerms' ? REVIEW_NONE : 'All',
            onChange: (v) => setReviewFilter(v === REVIEW_DUE ? 'due90' : v === REVIEW_NONE ? 'noTerms' : 'All'), options: [REVIEW_DUE, REVIEW_NONE] },
        ]}
        optionsSlot={viewFilter === 'ending' ? (
          <>
            <Segmented>
              {ENDING_CHIPS.map((n) => <SegButton key={n} active={endingChip === n} onClick={() => setEndingChip(n)}>{n} days</SegButton>)}
            </Segmented>
            <span className="text-[13px] text-gray-500">Reminders go out at 90, 60 and 30 days before a contract ends.</span>
          </>
        ) : <ColumnsControl defs={CLIENT_COLUMNS} columns={columns} onToggle={toggleColumn} onReset={resetColumns} />}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        actions={
          <>
            {canImport && (
              <button onClick={() => setShowImport(true)} className="btn-secondary"
                      title="Import clients from CSV">
                Import
              </button>
            )}
            <ExportButton entityType="client" records={filtered} />
            <button onClick={() => navigate('/clients/new')} className="btn-primary">
              New client
            </button>
          </>
        }
      />

      {/* step101: the list and every dependent number reload as soon as the import succeeds; the
          result dialog stays open until the person closes it, and closing it goes to the top. */}
      {noTerms > 0 && (
        <div role="status" className="flex items-center justify-between gap-3 flex-wrap rounded-[10px] border border-[#F0D9A8] bg-[#FFF8EC] px-4 py-3 text-ds-13.5 text-gray-900">
          <p><strong>{noTerms} of {clients.length} clients have no commercial terms yet.</strong> Add terms so billing, price review and renewal reminders can run.</p>
          <button type="button" onClick={() => setReviewFilter('noTerms')} className="font-semibold text-teal-700 underline hover:text-teal-800">Add terms</button>
        </div>
      )}

      <ImportNotice module="clients" visible={filtered.length} hasFilters={hasFilters} onClear={clearFilters} />

      {showImport && (
        <ImportModal
          entityType="client"
          onClose={() => { setShowImport(false); onImportClosed() }}
          onSuccess={(n) => afterImport(n, filtered.length)}
        />
      )}
    </>
  )
}

export default ClientsToolbar
