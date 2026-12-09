// ─── ClientsTable ─────────────────────────────────────────────────────────────
//
// step071. DataTable consumer. Column ORDER is the requirement: client name,
// modules, headcount, monthly amount come first; everything else follows.
//
// Every cell renders a blank as "—" and nothing here can throw on a null field.
// The Monthly column shows the CALCULATED amount (lib/clientPricing.js, the same
// helper the record page, summary bar and CSV use) with the readable pricing
// line underneath, and a small amber hint when a fixed fee covers fewer people
// than the client has. The hint never blocks anything.

import React from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeCheck, Boxes, Users, Banknote, Tag, Layers, User, Wallet, CalendarDays,
         Eye, Pencil, Trash2, AlertTriangle } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useDeleteClient } from '../../hooks/useClients.js'
import { useBatchClientPermissions } from '../../hooks/usePermissions.js'
import { Avatar }    from '../ui/Avatar.jsx'
import { DataTable } from '../ui/DataTable.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'
import { reviewState, formatDate } from '../../lib/commercialTerms.js'
import { todayLocal } from '../../lib/dates.js'
import { monthlyAmount, pricingLabel, fmtMoney, amountOrZero } from '../../lib/clientPricing.js'
import { statusColor, paymentStatusColor, fmtDate } from '../../lib/clientsData.js'

const Dash = () => <span className="text-gray-300">—</span>

export function ModuleChips({ modules = [], max = 2 }) {
  if (!modules.length) return <Dash />
  const shown = modules.slice(0, max)
  const rest  = modules.length - shown.length
  return (
    <span className="flex items-center gap-1 min-w-0">
      {shown.map((m) => (
        <span key={m} className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 truncate max-w-[9rem]">
          {m}
        </span>
      ))}
      {rest > 0 && (
        <span className="text-xs text-gray-500 flex-shrink-0" title={modules.slice(max).join(', ')}>
          +{rest}
        </span>
      )}
    </span>
  )
}

export function MonthlyCell({ client }) {
  const { amount, overCovered } = monthlyAmount(client)
  const label = pricingLabel(client)
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className="font-medium text-gray-900 tnum">
        {amount === null ? <Dash /> : fmtMoney(amount, client.currency)}
      </span>
      {label && <span className="text-xs text-gray-500 tnum">{label}</span>}
      {overCovered && (
        <span className="text-xs text-amber-700 inline-flex items-center gap-1"
              title={`Headcount ${client.headcount} is above the ${client.employeesCovered} employees the fixed fee covers`}>
          <AlertTriangle size={11} /> over covered headcount
        </span>
      )}
    </span>
  )
}

function PriceReviewCell({ client }) {
  if (!client.priceReviewDate) return <span className="text-xs text-gray-400">{client.hasTerms === false ? 'No terms' : '—'}</span>
  const r = reviewState(client.priceReviewDate, todayLocal())
  const tone = r.state === 'passed' ? 'text-red-600 font-medium' : r.state === 'soon' ? 'text-amber-700 font-medium' : 'text-gray-700'
  return <span className={`text-sm ${tone}`} title={r.days < 0 ? 'Review date passed' : `${r.days} days to go`}>{formatDate(client.priceReviewDate)}</span>
}

export function ClientsTable({ clients = [], isLoading = false }) {
  const { sortField, sortDir, setSort, openEditModal, openAddModal } = useClientsStore()
  const navigate = useNavigate()
  const openDetail = (id) => navigate(`/clients/${id}`)   // step085: full page, not a side panel
  const { getPermissions } = useBatchClientPermissions()
  const del = useDeleteClient()

  const columns = [
    {
      key: 'name', label: 'Client', icon: BadgeCheck, sortable: true, width: '240px',
      render: (c) => (
        <div className="flex items-center gap-2 min-w-0">
          <Avatar name={c.name || 'Client'} size="xs" />
          {c.name
            ? <span className="font-medium text-gray-900 truncate">{c.name}</span>
            : <span className="text-gray-400 italic">Unnamed client</span>}
        </div>
      ),
    },
    { key: 'modules', label: 'Modules', icon: Boxes, width: '260px',
      render: (c) => <ModuleChips modules={c.modules} /> },
    { key: 'headcount', label: 'Headcount', icon: Users, sortable: true, align: 'right', width: '110px',
      render: (c) => (c.headcount === null ? <Dash /> : <span className="tnum">{c.headcount.toLocaleString('en-US')}</span>) },
    { key: 'monthly', label: 'Monthly', icon: Banknote, sortable: true, align: 'right', width: '190px',
      render: (c) => <MonthlyCell client={c} /> },
    { key: 'status', label: 'Status', icon: Tag, sortable: true, width: '110px',
      render: (c) => (c.status ? <span className={`badge ${statusColor(c.status)}`}>{c.status}</span> : <Dash />) },
    { key: 'clientGroup', label: 'Group', icon: Layers, sortable: true, width: '130px',
      render: (c) => c.clientGroup || <Dash /> },
    { key: 'assignee', label: 'Assigned manager', icon: User, sortable: true, width: '150px',
      render: (c) => (c.managerName
        ? <div className="flex items-center gap-1.5"><Avatar name={c.managerName} size="xs" /><span className="truncate">{c.managerName}</span></div>
        : <Dash />) },
    { key: 'paymentStatus', label: 'Payment', icon: Wallet, sortable: true, width: '130px',
      render: (c) => (c.paymentStatus
        ? <span className={`badge ${paymentStatusColor(c.paymentStatus)}`}>{c.paymentStatus}</span>
        : <Dash />) },
    { key: 'priceReview', label: 'Price review', icon: CalendarDays, sortable: true, width: '150px',
      render: (c) => <PriceReviewCell client={c} /> },
    { key: 'signingDate', label: 'Signed', icon: CalendarDays, sortable: true, width: '120px',
      render: (c) => fmtDate(c.signingDate) || <Dash /> },
  ]

  const monthlyByCur = {}
  for (const c of clients) {
    const cur = (c.currency || 'BDT').toUpperCase()
    monthlyByCur[cur] = (monthlyByCur[cur] ?? 0) + amountOrZero(c)
  }
  const monthlyText = Object.entries(monthlyByCur).map(([cur, n]) => fmtMoney(n, cur)).join(' · ') || '—'
  const headcountTotal = clients.reduce((s, c) => s + (c.headcount ?? 0), 0)

  return (
    <DataTable
      columns={columns}
      rows={clients}
      isLoading={isLoading}
      sort={{ field: sortField, dir: sortDir }}
      onSort={setSort}
      onRowClick={(c) => openDetail(c.id)}
      onAddNew={openAddModal}
      rowActions={(c) => {
        const perms = getPermissions(c)
        return [
          { label: 'Open', icon: Eye, onClick: () => openDetail(c.id) },
          perms.canEdit && { label: 'Edit', icon: Pencil, onClick: () => openEditModal(c.id) },
          perms.canDelete && {
            label: 'Delete', icon: Trash2, danger: true,
            onClick: () => {
              if (confirm(`Delete client "${c.name || 'Unnamed client'}"?`)) del.mutate(c.id)
            },
          },
        ].filter(Boolean)
      }}
      aggregates={[
        { label: 'Clients',   value: clients.length },
        { label: 'Headcount', value: headcountTotal.toLocaleString('en-US') },
        { label: 'Monthly',   value: monthlyText },
      ]}
      empty={{ node: <ListEmpty module="clients" /> }}
    />
  )
}

export default ClientsTable
