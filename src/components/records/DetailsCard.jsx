// ─── DetailsCard ──────────────────────────────────────────────────────────────
//
// step085. The tinted, collapsible "Details" card shared by the lead page and
// the client page (it was inline in LeadInfoBlock). The open/closed state is
// remembered per page type in localStorage (`storageKey`), in a try/catch so a
// blocked storage never breaks the page. Children are the rows; they are only
// mounted while the card is open.

import React, { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

export function DetailsCard({ storageKey, title = 'Details', children }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(storageKey) === '1' } catch { return false }
  })
  const toggle = () => setCollapsed((c) => {
    try { localStorage.setItem(storageKey, c ? '0' : '1') } catch { /* private mode */ }
    return !c
  })

  return (
    <div className="mx-4 my-4 px-4 py-4 bg-gray-50 border border-gray-200 rounded-xl">
      <button type="button" onClick={toggle} aria-expanded={!collapsed}
        className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900 -ml-1 px-1 rounded">
        {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        {title}
      </button>

      {!collapsed && (
        <div className="mt-3 pt-3 border-t border-gray-200 space-y-1.5">
          {children}
        </div>
      )}
    </div>
  )
}

export default DetailsCard
