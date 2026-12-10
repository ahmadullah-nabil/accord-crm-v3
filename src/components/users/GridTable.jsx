// step115b Batch 5: the grid list card drawn in members.html, members-invitations.html and modules.html:
// 12px radius card, pale header row (12.5 / 600 / muted), 20px side padding, 1px row dividers. Rows are CSS grids so the
// column fractions are exactly the design's.
import React from 'react'

export function GridTable({ cols, heads, label, overflowVisible = false, children }) {
  return (
    <div role="table" aria-label={label}
         className={`bg-white border border-gray-200 rounded-3xl relative ${overflowVisible ? 'overflow-visible' : 'overflow-hidden'}`}>
      <div role="row" className={`grid px-5 py-3 bg-gray-50 text-ds-12.5 font-semibold text-gray-500 ${overflowVisible ? 'rounded-t-[11px]' : ''}`}
           style={{ gridTemplateColumns: cols }}>
        {heads.map((h, i) => <div key={i} role="columnheader">{h}</div>)}
      </div>
      {children}
    </div>
  )
}

export function GridRow({ cols, padY = 12, children, className = '', ...rest }) {
  return (
    <div role="row" className={`grid items-center px-5 border-t border-gray-200 ${className}`} style={{ gridTemplateColumns: cols, paddingTop: padY, paddingBottom: padY }} {...rest}>
      {React.Children.map(children, (c, i) => <div role="cell" className="min-w-0" key={i}>{c}</div>)}
    </div>
  )
}

export default GridTable
