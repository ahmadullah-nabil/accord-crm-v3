// ─── ClientsToolbar ───────────────────────────────────────────────────────────
//
// step071. One ViewHeader row, same shape as LeadsToolbar. Table only (the
// default view); there is no Kanban for clients.
//
// Filter options are the suggested lists PLUS any other value present in the
// data, so an imported "Pilot" status or a third client group is filterable
// without a code change. Import is manager+, like leads and contacts.

import React, { useMemo, useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isManager } from '../../lib/permissions.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { moduleKey } from '../../lib/moduleList.js'
import {
  CLIENT_GROUPS, PAYMENT_STATUSES, optionsFrom,
} from '../../lib/clientsData.js'
import { useImportRefresh } from '../../hooks/useImportRefresh.js'
import { ImportNotice } from '../ui/ImportNotice.jsx'
import { ImportModal }  from '../import-export/ImportModal.jsx'
import { ExportButton } from '../import-export/ExportButton.jsx'
import { ViewHeader }   from '../ui/ViewHeader.jsx'
import { useImportRequest } from '../ui/ListEmpty.jsx'

const PRICING_FILTER = ['Per employee', 'Fixed', 'No pricing model']
const PRICING_VALUE  = { 'Per employee': 'per_employee', 'Fixed': 'fixed', 'No pricing model': 'none' }
const REVIEW_DUE = 'Due within 90 days'
const PRICING_LABEL  = { per_employee: 'Per employee', fixed: 'Fixed', none: 'No pricing model' }

export function ClientsToolbar({ clients = [], filtered = [], total }) {
  const {
    searchQuery, setSearchQuery,
    groupFilter, setGroupFilter,
    pricingFilter, setPricingFilter,
    moduleFilter, setModuleFilter,
    paymentFilter, setPaymentFilter,
    assigneeFilter, setAssigneeFilter,
    reviewFilter, setReviewFilter,
    statusFilter,
    openAddModal, clearFilters,
  } = useClientsStore()

  const user      = useAuthStore((s) => s.user)
  const canImport = isManager(user)
  const [showImport, setShowImport] = useState(false)
  useImportRequest('clients', () => setShowImport(true))   // step091: empty-state Import button
  const { afterImport, onClosed: onImportClosed } = useImportRefresh('clients')
  const { names: assigneeNames } = useAssignableMembers()
  const { names: activeModuleNames, byName } = useOrgModules()

  const groups   = useMemo(() => optionsFrom(CLIENT_GROUPS,    clients, 'clientGroup'),   [clients])
  const payments = useMemo(() => optionsFrom(PAYMENT_STATUSES, clients, 'paymentStatus'), [clients])
  // step077: active managed modules, plus free-text names clients carry. An
  // ARCHIVED module is not offered here (it still shows as a chip on records).
  const modules  = useMemo(() => {
    const extra = clients.flatMap((c) => c.modules ?? []).filter((m) => !byName.has(moduleKey(m)))
    return optionsFrom(activeModuleNames, extra.map((m) => ({ m })), 'm')
  }, [clients, activeModuleNames, byName])

  const hasFilters =
    Boolean(searchQuery) || statusFilter !== 'All' || groupFilter !== 'All' ||
    pricingFilter !== 'All' || moduleFilter !== 'All' || paymentFilter !== 'All' ||
    assigneeFilter !== 'All' || reviewFilter !== 'All'

  return (
    <>
      <ViewHeader
        title="All clients"
        count={filtered.length}
        total={total}
        search={{ value: searchQuery, onChange: setSearchQuery, placeholder: 'Search clients' }}
        filters={[
          { label: 'Group',   value: groupFilter,   onChange: setGroupFilter,   options: groups },
          { label: 'Pricing',
            value: pricingFilter === 'All' ? 'All' : PRICING_LABEL[pricingFilter],
            onChange: (v) => setPricingFilter(v === 'All' ? 'All' : PRICING_VALUE[v]),
            options: PRICING_FILTER },
          { label: 'Module',  value: moduleFilter,  onChange: setModuleFilter,  options: modules },
          { label: 'Payment', value: paymentFilter, onChange: setPaymentFilter, options: payments },
          { label: 'Assigned manager', value: assigneeFilter, onChange: setAssigneeFilter, options: assigneeNames },
          { label: 'Price review', value: reviewFilter === 'due90' ? REVIEW_DUE : 'All',
            onChange: (v) => setReviewFilter(v === REVIEW_DUE ? 'due90' : 'All'), options: [REVIEW_DUE] },
        ]}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        actions={
          <>
            {canImport && (
              <button onClick={() => setShowImport(true)} className="btn-secondary"
                      title="Import clients from CSV">
                <Upload size={14} /> Import
              </button>
            )}
            <ExportButton entityType="client" records={filtered} />
            <button onClick={openAddModal} className="btn-primary">
              <Plus size={14} /> New client
            </button>
          </>
        }
      />

      {/* step101: the list and every dependent number reload as soon as the import succeeds; the
          result dialog stays open until the person closes it, and closing it goes to the top. */}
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
