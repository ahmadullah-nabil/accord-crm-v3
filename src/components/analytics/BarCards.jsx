// step115b Batch 5: the cards drawn in design-reference/analytics.html. Plain markup, no chart library: a label, a
// teal bar on a grey track, and the number printed at the right, so a bar is never the only carrier of a figure.
import React from 'react'
import { Skeleton } from '../ui/Skeleton.jsx'
import { ErrorCard } from '../ui/StateCards.jsx'

export function StatCard({ label, value, sub, isLoading }) {
  return (
    <div className="flex-1 min-w-0 bg-white border border-gray-200 rounded-3xl px-4 py-4">
      <div className="text-ds-12.5 text-gray-500">{label}</div>
      {isLoading
        ? <Skeleton className="h-7 w-20 mt-1.5" />
        : <div className="text-2xl font-bold mt-0.5">{value}</div>}
      <div className="text-ds-12.5 text-gray-500 min-h-[18px]">{isLoading ? '' : sub}</div>
    </div>
  )
}

export function BarRow({ label, sub, value, pct }) {
  return (
    <div className="grid grid-cols-[150px_1fr_56px] gap-3 items-center">
      <div className="text-ds-13.5">
        {label}
        <div className="text-xs text-gray-500">{sub}</div>
      </div>
      <div className="h-3 rounded-md bg-chip-grey-bg" role="presentation">
        <div className="h-3 rounded-md bg-teal-600" style={{ width: `${pct}%` }} />
      </div>
      <div className="text-right font-semibold tnum">{value}</div>
    </div>
  )
}

/** The white card shell: 22px padding, 16/700 title, 12.5 muted subtitle. */
export function Card({ title, subtitle, children, className = '' }) {
  return (
    <div className={`bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-3.5 ${className}`}>
      {title && (
        <div>
          <div className="text-base font-bold">{title}</div>
          {subtitle && <div className="text-ds-12.5 text-gray-500">{subtitle}</div>}
        </div>
      )}
      {children}
    </div>
  )
}

/** rows: [{ label, sub, value, display?, pct }] */
export function BarCard({ title, subtitle, rows, isLoading, isError, onRetry, empty = 'Nothing in this period.', footnote, className = '' }) {
  if (isError) return <ErrorCard title={`We could not load ${title.toLowerCase()}`} onRetry={onRetry} className={className} />
  return (
    <Card title={title} subtitle={subtitle} className={className}>
      {isLoading ? (
        <div aria-busy="true" className="flex flex-col gap-3.5">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-3 w-full" />)}
        </div>
      ) : !rows?.length || rows.every((r) => !r.value) ? (
        <p className="text-ds-13.5 text-gray-500">{empty}</p>
      ) : (
        rows.map((r) => (
          <BarRow key={r.label} label={r.label} sub={r.sub} value={r.display ?? Number(r.value).toLocaleString('en-US')} pct={r.pct} />
        ))
      )}
      {footnote && <div className="text-ds-12.5 text-gray-500">{footnote}</div>}
    </Card>
  )
}
