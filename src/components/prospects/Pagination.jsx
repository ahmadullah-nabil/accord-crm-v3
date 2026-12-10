// step087. Footer for a server-paged table: range, total, page buttons.
import React from 'react'
import { PAGE_SIZES } from '../../lib/prospectsData.js'
import { Select } from '../ui/Select.jsx'

/** [1, '…', 4, 5, 6, '…', 20] — pure, tested. */
export function pageWindow(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const out = [1]
  const from = Math.max(2, page - 1); const to = Math.min(pages - 1, page + 1)
  if (from > 2) out.push('…')
  for (let i = from; i <= to; i += 1) out.push(i)
  if (to < pages - 1) out.push('…')
  out.push(pages)
  return out
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, selectedCount = 0 }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const btn = 'px-2.5 py-1.5 rounded-md text-[13px] transition-colors duration-120'
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 bg-white border-t border-gray-200 text-[13px] text-gray-500">
      <span className="tnum">
        {total === 0 ? 'No results' : <>Showing {from.toLocaleString('en-US')} to {to.toLocaleString('en-US')} of {total.toLocaleString('en-US')}</>}
        {selectedCount > 0 && <span className="text-teal-700 font-medium"> · {selectedCount} selected</span>}
      </span>
      <div className="flex items-center gap-1.5 ml-auto">
        {onPageSize && (
          <label className="flex items-center gap-1.5 mr-2">
            Rows
            <Select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Rows per page"
                    size="sm" triggerClassName="text-[13px] rounded-md pl-1.5 pr-5 py-1 border border-transparent hover:border-gray-300 bg-white text-gray-500 cursor-pointer">
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </label>
        )}
        {pages > 1 && (
          <nav className="flex items-center gap-1.5" aria-label="Pagination">
            {pageWindow(page, pages).map((n, i) => (n === '\u2026'
              ? <span key={`e${i}`} className="px-2.5 py-1.5">...</span>
              : (
                <button key={n} type="button" onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined}
                        aria-label={`Page ${n}`}
                        className={`${btn} tnum ${n === page ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-gray-500 hover:bg-gray-100'}`}>
                  {n}
                </button>
              )))}
          </nav>
        )}
      </div>
    </div>
  )
}

export default Pagination
