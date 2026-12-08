// ─── ColumnsMenu ──────────────────────────────────────────────────────────────
// step095. The sliders button in the Prospects toolbar. Opens a small panel with
// one checkbox per column (from lib/prospectColumns.jsx). Company is always on
// (disabled, with a note). Tab / Space work natively; Escape closes and puts the
// focus back on the button; a click outside closes.
import React, { useEffect, useId, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { PROSPECT_COLUMNS } from '../../lib/prospectColumns.jsx'

export function ColumnsMenu({ columns, onToggle, onReset }) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef(null)
  const boxRef = useRef(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div className="relative" ref={boxRef}>
      <button ref={btnRef} type="button" onClick={() => setOpen((o) => !o)}
              aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
              aria-label="Table columns" title="Choose columns"
              className={`inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg border transition-colors duration-120
                ${open ? 'bg-teal-500/10 border-teal-500/40 text-teal-700' : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-900'}`}>
        <SlidersHorizontal size={14} />
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label="Table columns"
             className="absolute left-0 top-full mt-1 z-30 w-60 max-h-[70vh] overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg p-2">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-xs font-medium text-gray-500">Columns</span>
            <button type="button" onClick={onReset} className="text-xs text-teal-700 hover:underline">Reset to default</button>
          </div>
          <ul className="space-y-0.5">
            {PROSPECT_COLUMNS.map((c) => (
              <li key={c.key}>
                <label className={`flex items-center gap-2 px-1 py-1 rounded text-sm ${c.alwaysOn ? 'text-gray-400' : 'text-gray-700 hover:bg-gray-50 cursor-pointer'}`}>
                  <input type="checkbox" checked={c.alwaysOn ? true : Boolean(columns[c.key])} disabled={Boolean(c.alwaysOn)}
                         onChange={() => onToggle(c.key)} className="w-3.5 h-3.5 rounded-sm border-gray-300 accent-teal-600" />
                  <span>{c.label}</span>
                  {c.alwaysOn && <span className="text-xs text-gray-400 ml-auto">always shown</span>}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default ColumnsMenu
