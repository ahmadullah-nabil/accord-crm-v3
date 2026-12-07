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
import { useQueryClient } from '@tanstack/react-query'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isManager } from '../../lib/permissions.js'
import { HRM_MODULES } from '../../lib/modules.js'
import {
  CLIENT_GROUPS, PAYMENT_STATUSES, optionsFrom,
} from '../../lib/clientsData.js'
import { ImportModal }  from '../import-export/ImportModal.jsx'
import { ExportButton } from '../import-export/ExportButton.jsx'
import { ViewHeader }   from '../ui/ViewHeader.jsx'

const PRICING_FILTER = ['Per employee', 'Fixed', 'No pricing model']
const PRICING_VALUE  = { 'Per employee': 'per_employee', 'Fixed': 'fixed', 'No pricing model': 'none' }
const PRICING_LABEL  = { per_employee: 'Per employee', fixed: 'Fixed', none: 'No pricing model' }

export function ClientsToolbar({ clients = [], filtered = [], total }) {
  const {
    searchQuery, setSearchQuery,
    groupFilter, setGroupFilter,
    pricingFilter, setPricingFilter,
    moduleFilter, setModuleFilter,
    paymentFilter, setPaymentFilter,
    assigneeFilter, setAssigneeFilter,
    statusFilter,
    openAddModal, clearFilters,
  } = useClientsStore()

  const user      = useAuthStore((s) => s.user)
  const canImport = isManager(user)
  const [showImport, setShowImport] = useState(false)
  const qc = useQueryClient()
  const { names: assigneeNames } = useAssignableMembers()

  const groups   = useMemo(() => optionsFrom(CLIENT_GROUPS,    clients, 'clientGroup'),   [clients])
  const payments = useMemo(() => optionsFrom(PAYMENT_STATUSES, clients, 'paymentStatus'), [clients])
  const modules  = useMemo(
    () => optionsFrom(HRM_MODULES, clients.flatMap((c) => (c.modules ?? []).map((m) => ({ m }))), 'm'),
    [clients],
  )

  const hasFilters =
    Boolean(searchQuery) || statusFilter !== 'All' || groupFilter !== 'All' ||
    pricingFilter !== 'All' || moduleFilter !== 'All' || paymentFilter !== 'All' ||
    assigneeFilter !== 'All'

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
          { label: 'Team lead', value: assigneeFilter, onChange: setAssigneeFilter, options: assigneeNames },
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

      {showImport && (
        <ImportModal
          entityType="client"
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            setShowImport(false)
            qc.invalidateQueries({ queryKey: ['clients'] })
          }}
        />
      )}
    </>
  )
}

export default ClientsToolbar
