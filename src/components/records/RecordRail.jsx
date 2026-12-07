// ─── RecordRail ───────────────────────────────────────────────────────────────
//
// step085. The narrow list on the left of a record page (~280px), collapsible to
// a thin strip, hidden below the lg breakpoint (the page header has a back arrow
// instead). It was LeadRail; the lead and client pages now share it.
//
// The list is the SAME array the page's table shows (same filters and sort —
// passed in), so nothing is fetched here. The search box filters the rail only;
// it does not touch the store's filters or the table.
//
// Props
//   items          rows, in table order
//   selectedId, onSelect(id), onNew, onPrev, onNext, canPrev, canNext
//   noun / plural  'lead' / 'leads' → every label ("New lead", "Search leads"…)
//   storageKey     localStorage key for the collapsed state
//   searchText(i)  → string[] the rail search matches against
//   renderItem(i, active) → the inside of one row button

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus, Search } from 'lucide-react'

export function RecordRail({
  items, selectedId, onSelect, onNew, onPrev, onNext, canPrev, canNext,
  noun, plural, storageKey, searchText, renderItem,
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(storageKey) === '1' } catch { return false }
  })
  const [q, setQ] = useState('')
  const selectedRef = useRef(null)

  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem(storageKey, c ? '0' : '1') } catch { /* private mode */ }
    return !c
  })

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items
    return items.filter((i) => searchText(i).some((v) => (v || '').toLowerCase().includes(s)))
  }, [items, q, searchText])

  // Keep the selected item in view when the selection changes (keys, prev/next).
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, collapsed])

  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center w-10 flex-shrink-0 border-r border-gray-100 py-2">
        <button type="button" onClick={toggle} aria-label={`Show ${noun} list`} title={`Show ${noun} list`}
          className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100">
          <ChevronRight size={16} />
        </button>
      </aside>
    )
  }

  const Plural = plural.charAt(0).toUpperCase() + plural.slice(1)

  return (
    <aside aria-label={Plural} className="hidden lg:flex flex-col w-[280px] flex-shrink-0 border-r border-gray-100 min-h-0">
      <div className="flex items-center gap-1.5 p-2 border-b border-gray-100 flex-shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${plural}`}
                 aria-label={`Search ${plural} in this list`} className="input-base min-h-10 pl-8" />
        </div>
        <button type="button" onClick={onNew} className="btn-primary min-h-10 px-2.5" aria-label={`New ${noun}`} title={`New ${noun}`}>
          <Plus size={15} /> New
        </button>
        <button type="button" onClick={toggle} aria-label={`Hide ${noun} list`} title={`Hide ${noun} list`}
          className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100">
          <ChevronLeft size={16} />
        </button>
      </div>

      <ul className="flex-1 min-h-0 overflow-y-auto">
        {shown.length === 0 && <li className="px-3 py-6 text-sm text-gray-400 text-center">No matching {plural}</li>}
        {shown.map((i) => {
          const active = i.id === selectedId
          return (
            <li key={i.id}>
              <button type="button" ref={active ? selectedRef : undefined}
                onClick={() => onSelect(i.id)} aria-current={active ? 'true' : undefined}
                className={`w-full text-left px-3 py-2 border-b border-gray-100 border-l-2 transition-colors duration-120
                  ${active ? 'bg-teal-50 border-l-teal-500' : 'border-l-transparent hover:bg-gray-50'}`}>
                {renderItem(i, active)}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="flex items-center justify-between gap-2 p-2 border-t border-gray-100 flex-shrink-0">
        <button type="button" onClick={onPrev} disabled={!canPrev} className="btn-secondary min-h-9 flex-1">
          <ChevronUp size={14} /> Prev
        </button>
        <button type="button" onClick={onNext} disabled={!canNext} className="btn-secondary min-h-9 flex-1">
          Next <ChevronDown size={14} />
        </button>
      </div>
    </aside>
  )
}

export default RecordRail
