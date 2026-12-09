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
import { AlertTriangle } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { billingLabel } from '../../lib/clientBilling.js'
import { Avatar }    from '../ui/Avatar.jsx'
import { DataTable } from '../ui/DataTable.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'
import { reviewState, formatDate } from '../../lib/commercialTerms.js'
import { todayLocal } from '../../lib/dates.js'
import { monthlyAmount, pricingLabel, fmtMoney, amountOrZero } from '../../lib/clientPricing.js'
import { statusColor, fmtDate } from '../../lib/clientsData.js'

const Dash = () => <span className="text-faint">—</span>

export function ModuleChips({ modules = [], max = 2 }) {
  if (!modules.length) return <Dash />
  const shown = modules.slice(0, max)
  const rest  = modules.length - shown.length
  return (
    <span className="flex items-center gap-1.5 text-ds-12 leading-[1.45] flex-wrap min-w-0">
      {shown.map((m) => (
        <span key={m} className="badge leading-[1.45] bg-chip-grey-bg text-chip-grey max-w-[9rem] truncate" title={m}>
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
  const fromTerms = client.termsMonthly ?? null
  const { amount: legacy, overCovered } = monthlyAmount(client)
  const amount = fromTerms ?? legacy
  const label = fromTerms === null ? pricingLabel(client) : null
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className="text-gray-900 tnum">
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
  if (!client.priceReviewDate) {
    return client.hasTerms === false
      ? <span className="badge bg-chip-amber-bg text-chip-amber">Add terms</span>
      : <Dash />
  }
  const r = reviewState(client.priceReviewDate, todayLocal())
  const tone = r.state === 'passed' ? 'text-chip-red font-medium' : r.state === 'soon' ? 'text-chip-amber font-medium' : 'text-gray-900'
  return <span className={`text-sm ${tone}`} title={r.days < 0 ? 'Review date passed' : `${r.days} days to go`}>{formatDate(client.priceReviewDate)}</span>
}

export function ClientsTable({ clients = [], isLoading = false }) {
  const { sortField, sortDir, setSort } = useClientsStore()
  const navigate = useNavigate()
  const openDetail = (id) => navigate(`/clients/${id}`)   // step085: full page, not a side panel

  // step115: the columns of design-reference/clients-list.html. Group, Team lead and Payment are gone.
  const columns = [
    {
      key: 'name', label: 'Client', sortable: true, width: '19.6%', cellStyle: { paddingLeft: 16, paddingRight: 4 },
      render: (c) => (
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={c.name || 'Client'} size="row" tinted />
          {c.name
            ? <span className="font-semibold text-gray-900 truncate">{c.name}</span>
            : <span className="text-gray-500 italic">Unnamed client</span>}
        </div>
      ),
    },
    { key: 'assignee', label: 'Assigned manager', sortable: true, width: '9.9%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => (c.managerName
        ? <div className="flex items-center gap-2"><Avatar name={c.managerName} size="mini" /><span className="truncate">{c.managerName}</span></div>
        : <Dash />) },
    { key: 'modules', label: 'Modules', width: '14.2%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => <ModuleChips modules={c.modules} /> },
    { key: 'headcount', label: 'Headcount', sortable: true, align: 'right', width: '7.5%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => (c.headcount === null ? <Dash /> : <span className="tnum">{c.headcount.toLocaleString('en-US')}</span>) },
    { key: 'monthly', label: 'Monthly, ex VAT', sortable: true, align: 'right', width: '9.7%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => <MonthlyCell client={c} /> },
    { key: 'billing', label: 'Billing', width: '10.8%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => (billingLabel(c) ? <span className="text-[13px] text-gray-700">{billingLabel(c)}</span> : <Dash />) },
    { key: 'contractEnd', label: 'Contract end', sortable: true, width: '9.1%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => fmtDate(c.contractEndDate) || <Dash /> },
    { key: 'priceReview', label: 'Price review', sortable: true, width: '10.8%', cellStyle: { paddingLeft: 4, paddingRight: 4 },
      render: (c) => <PriceReviewCell client={c} /> },
    { key: 'status', label: 'Status', sortable: true, width: '8.5%', cellStyle: { paddingLeft: 4, paddingRight: 16 },
      render: (c) => (c.status ? <span className={`badge ${statusColor(c.status)}`}>{c.status}</span> : <Dash />) },
  ]

  const monthlyByCur = {}
  for (const c of clients) {
    const cur = (c.currency || 'BDT').toUpperCase()
    monthlyByCur[cur] = (monthlyByCur[cur] ?? 0) + (c.termsMonthly ?? amountOrZero(c))   // same figure the Monthly column shows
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
      fixed
      rowPadY={12}
      aggregates={[
        { label: 'Clients',   value: clients.length },
        { label: 'Headcount', value: headcountTotal.toLocaleString('en-US') },
        { label: 'Monthly, without VAT', value: monthlyText },
      ]}
      empty={{ node: <ListEmpty module="clients" /> }}
    />
  )
}

export default ClientsTable
