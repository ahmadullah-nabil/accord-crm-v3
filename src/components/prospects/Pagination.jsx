// step087. Footer for a server-paged table: range, total, page buttons.
import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PAGE_SIZES } from '../../lib/prospectsData.js'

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
  const btn = 'min-w-8 min-h-8 px-2 rounded-md text-xs font-medium transition-colors duration-120'
  return (
    <div className="sticky bottom-0 z-10 flex items-center gap-3 flex-wrap px-3 py-1.5 bg-white/95 border-t border-gray-200 backdrop-blur-sm">
      <span className="text-xs text-gray-500 tnum">
        {total === 0 ? 'No results' : <>Showing <b className="font-medium text-gray-900">{from.toLocaleString()}–{to.toLocaleString()}</b> of <b className="font-medium text-gray-900">{total.toLocaleString()}</b></>}
        {selectedCount > 0 && <span className="text-teal-700 font-medium"> · {selectedCount} selected</span>}
      </span>
      {onPageSize && (
        <label className="flex items-center gap-1.5 text-xs text-gray-500 ml-auto">
          Rows
          <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Rows per page"
                  className="text-xs rounded-md px-1.5 min-h-8 border border-gray-200 bg-white text-gray-700 cursor-pointer">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      {pages > 1 && (
        <nav className={`flex items-center gap-1 ${onPageSize ? '' : 'ml-auto'}`} aria-label="Pagination">
          <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page"
                  className={`${btn} text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent`}>
            <ChevronLeft size={14} className="mx-auto" />
          </button>
          {pageWindow(page, pages).map((n, i) => (n === '…'
            ? <span key={`e${i}`} className="px-1 text-gray-300">…</span>
            : (
              <button key={n} type="button" onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined}
                      className={`${btn} tnum ${n === page ? 'bg-teal-50 text-teal-700' : 'text-gray-600 hover:bg-gray-100'}`}>
                {n}
              </button>
            )))}
          <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page"
                  className={`${btn} text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent`}>
            <ChevronRight size={14} className="mx-auto" />
          </button>
        </nav>
      )}
    </div>
  )
}

export default Pagination
