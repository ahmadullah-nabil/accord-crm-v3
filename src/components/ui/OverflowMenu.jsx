// ─── OverflowMenu ─────────────────────────────────────────────────────────────
// step091 (B7). The "…" menu for rarely used or destructive actions on a record page
// (Delete, Convert to opportunity). Always visible (unlike a table row's hover menu),
// labelled for screen readers and with a tooltip; Esc and an outside click close it.
// Items: [{ label, icon, onClick, danger, disabled, title }] — labels are words, not icons.
import React, { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

export function OverflowMenu({ items, label = 'More actions' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const list = (items ?? []).filter(Boolean)
  if (list.length === 0) return null

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={label} title={label}
              aria-haspopup="menu" aria-expanded={open}
              className="p-2 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors duration-120">
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-20 min-w-[11rem] py-1 bg-white border border-gray-200 rounded-lg shadow-card-lg animate-fade-in">
          {list.map((a) => (
            <button key={a.label} type="button" role="menuitem" disabled={a.disabled} title={a.title}
                    onClick={() => { setOpen(false); a.onClick() }}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-sm text-left transition-colors duration-120
                      ${a.disabled ? 'text-gray-300 cursor-not-allowed' : a.danger ? 'text-red-600 hover:bg-red-500/10' : 'text-gray-700 hover:bg-gray-100'}`}>
              {a.icon && <a.icon size={14} className={a.danger ? '' : 'text-gray-400'} />}
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default OverflowMenu
