// ─── ClientsSummaryBar ────────────────────────────────────────────────────────
//
// step071. Figures, then the two facet rows (status, module).
//
//   • Clients / Monthly revenue / split by pricing model — from the ONE helper
//     in lib/clientPricing.js, over ALL clients (not the filtered list), so the
//     headline does not shift while you narrow the table beneath it.
//   • Currencies are never added together. One currency (the normal case) is a
//     single line; a second one adds its own line instead of a wrong sum.
//   • Status and Module chips are filters and read the same store the toolbar
//     does. Module chips list only modules that have at least one client.

import React, { useMemo } from 'react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { totalsByCurrency, fmtMoney } from '../../lib/clientPricing.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { moduleKey } from '../../lib/moduleList.js'
import { CLIENT_STATUSES, optionsFrom, statusDot } from '../../lib/clientsData.js'

function Tile({ label, children, sub }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 min-w-[9rem]">
      <p className="text-xs uppercase tracking-wide text-gray-500 leading-none">{label}</p>
      <div className="font-display font-semibold text-gray-900 text-h2 leading-tight tabular-nums">
        {children}
      </div>
      {sub && <p className="text-xs text-gray-500 leading-tight">{sub}</p>}
    </div>
  )
}

export function ClientsSummaryBar({ clients = [] }) {
  const { statusFilter, setStatusFilter, moduleFilter, setModuleFilter } = useClientsStore()
  const { byName } = useOrgModules()   // step077: canonical names; archived ones are not facets

  const totals = useMemo(() => totalsByCurrency(clients), [clients])
  const unpriced = useMemo(
    () => clients.filter((c) => !c.pricingModel && c.monthlyOverride === null).length,
    [clients],
  )

  const statusItems = useMemo(() => [
    { key: 'All', label: 'All', count: clients.length },
    ...optionsFrom(CLIENT_STATUSES, clients, 'status').map((s) => ({
      key: s, label: s, count: clients.filter((c) => c.status === s).length, dotClass: statusDot(s),
    })),
  ], [clients])

  const moduleItems = useMemo(() => {
    const counts = new Map()
    for (const c of clients) {
      for (const raw of c.modules ?? []) {
        const mod = byName.get(moduleKey(raw))
        if (mod && mod.status === 'archived') continue          // step077: not a facet choice
        const m = mod ? mod.name : raw
        counts.set(m, (counts.get(m) ?? 0) + 1)
      }
    }
    return [
      { key: 'All', label: 'All modules', count: clients.length },
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([m, n]) => ({ key: m, label: m, count: n })),
    ]
  }, [clients, byName])

  const multi = totals.length > 1

  return (
    <div className="space-y-2">
      <div className="flex items-stretch gap-2 flex-wrap">
        <Tile label="Clients" sub={unpriced ? `${unpriced} without pricing` : undefined}>
          {clients.length}
        </Tile>

        <Tile label="Monthly revenue">
          {totals.length === 0
            ? <span className="text-gray-300">—</span>
            : totals.map((t) => (
                <div key={t.currency}>{fmtMoney(t.total, t.currency)}</div>
              ))}
        </Tile>

        <Tile label="Per employee">
          {totals.length === 0
            ? <span className="text-gray-300">—</span>
            : totals.map((t) => <div key={t.currency}>{fmtMoney(t.perEmployee, t.currency)}</div>)}
        </Tile>

        <Tile label="Fixed fee">
          {totals.length === 0
            ? <span className="text-gray-300">—</span>
            : totals.map((t) => <div key={t.currency}>{fmtMoney(t.fixed, t.currency)}</div>)}
        </Tile>

        {totals.some((t) => t.other > 0) && (
          <Tile label="Override only" sub="no pricing model">
            {totals.map((t) => <div key={t.currency}>{fmtMoney(t.other, t.currency)}</div>)}
          </Tile>
        )}
      </div>

      {multi && (
        <p className="text-xs text-gray-500">
          More than one currency is in use, so totals are shown per currency and not added together.
        </p>
      )}

      <FacetChips items={statusItems} value={statusFilter} onChange={setStatusFilter} />
      {moduleItems.length > 1 && (
        <FacetChips items={moduleItems} value={moduleFilter} onChange={setModuleFilter} />
      )}
    </div>
  )
}

export default ClientsSummaryBar
