// step090 (A2). Replaces the stage funnel. Stage is disabled in this app, so a stage
// funnel always showed one full bar and "100% drop-off". This is a plain list of lead
// counts by Priority — a field every lead really has. No chart, no percentages of a
// pipeline that does not exist.
import React from 'react'
import { ChartCard } from './ChartShared.jsx'

export function AnalyticsLeadList({ data, isLoading, fill = false }) {
  const rows = data ?? []
  const total = rows.reduce((s, r) => s + r.count, 0)
  return (
    <ChartCard title="Leads by priority" subtitle={total ? `${total.toLocaleString()} leads in this period` : undefined}
               isLoading={isLoading || !data} fill={fill} skeletonHeight={160}>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-4">No leads in this period.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-gray-700">{r.name}</span>
              <span className="font-medium text-gray-900 tabular-nums">{r.count.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  )
}

export default AnalyticsLeadList
