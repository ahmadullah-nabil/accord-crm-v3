// ─── LeadRail ─────────────────────────────────────────────────────────────────
//
// step079. The narrow list of leads on the left of the lead page (~280px),
// collapsible to a thin strip; hidden below the lg breakpoint (the page header
// has a back arrow instead).
//
// The list is the SAME array the Leads table shows (same filters and sort —
// passed in from the store), so nothing is fetched here. The search box filters
// the rail only; it does not touch the store's filters or the table.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus, Search } from 'lucide-react'
import { formatShortDate } from '../../lib/leadActivity.js'

const KEY = 'accord.leadRail.collapsed'

export function LeadRail({ leads, selectedId, onSelect, onNew, onPrev, onNext, canPrev, canNext }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(KEY) === '1' } catch { return false }
  })
  const [q, setQ] = useState('')
  const selectedRef = useRef(null)

  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem(KEY, c ? '0' : '1') } catch { /* private mode */ }
    return !c
  })

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return leads
    return leads.filter((l) =>
      [l.company, l.name, l.phone, l.email].some((v) => (v || '').toLowerCase().includes(s)))
  }, [leads, q])

  // Keep the selected item in view when the selection changes (keys, prev/next).
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, collapsed])

  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center w-10 flex-shrink-0 border-r border-gray-100 py-2">
        <button type="button" onClick={toggle} aria-label="Show lead list" title="Show lead list"
          className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100">
          <ChevronRight size={16} />
        </button>
      </aside>
    )
  }

  return (
    <aside aria-label="Leads" className="hidden lg:flex flex-col w-[280px] flex-shrink-0 border-r border-gray-100 min-h-0">
      <div className="flex items-center gap-1.5 p-2 border-b border-gray-100 flex-shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads"
                 aria-label="Search leads in this list" className="input-base min-h-10 pl-8" />
        </div>
        <button type="button" onClick={onNew} className="btn-primary min-h-10 px-2.5" aria-label="New lead" title="New lead">
          <Plus size={15} /> New
        </button>
        <button type="button" onClick={toggle} aria-label="Hide lead list" title="Hide lead list"
          className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100">
          <ChevronLeft size={16} />
        </button>
      </div>

      <ul className="flex-1 min-h-0 overflow-y-auto">
        {shown.length === 0 && <li className="px-3 py-6 text-sm text-gray-400 text-center">No matching leads</li>}
        {shown.map((l) => {
          const active = l.id === selectedId
          const contact = l.phone || l.email
          return (
            <li key={l.id}>
              <button type="button" ref={active ? selectedRef : undefined}
                onClick={() => onSelect(l.id)} aria-current={active ? 'true' : undefined}
                className={`w-full text-left px-3 py-2 border-b border-gray-100 border-l-2 transition-colors duration-120
                  ${active ? 'bg-teal-50 border-l-teal-500' : 'border-l-transparent hover:bg-gray-50'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-gray-900 truncate">{l.company || l.name || 'Unnamed lead'}</span>
                  {l.lastActivity && (
                    <span className="text-xs text-gray-400 tnum flex-shrink-0">{formatShortDate(l.lastActivity)}</span>
                  )}
                </div>
                {l.company && l.name && <p className="text-sm text-gray-500 truncate">{l.name}</p>}
                {contact && <p className="text-xs text-gray-400 truncate">{contact}</p>}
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

export default LeadRail
