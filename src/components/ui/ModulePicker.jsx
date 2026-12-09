// ─── ModulePicker ────────────────────────────────────────────────────────────
// Moved out of the old lead form modal (deleted in Batch 5). A drop-down multi-select of the module list. The lead and
// client forms now draw module pills (ModulePills / ModuleChips) per the design, so nothing mounts this today; it is kept
// as the shared drop-down variant.
import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { parseCustomModules } from '../../lib/modules.js'

/** Multi-select of the module list, as a dropdown (16 checkboxes inline would
 *  make the form three screens tall). A free-text box at the bottom keeps the
 *  "anything else" modules the importer and old leads can carry. */
export function ModulePicker({ options, selected, custom, onToggle, onCustom, listError, id = 'lead-modules' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const count = selected.length + parseCustomModules(custom).length

  return (
    <div className="relative" ref={ref}
         onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}>
      <button type="button" id={id} onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className={`input-base flex items-center justify-between text-left
                          ${count ? 'text-gray-900' : 'text-gray-400'}`}>
        <span className="truncate">{count ? `${count} selected` : 'Select modules'}</span>
        <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-gray-200
                        rounded-lg shadow-card-md p-2 max-h-64 overflow-y-auto">
          {listError && (
            <p role="alert" className="px-1.5 py-1 text-xs text-red-600">
              Could not load your module list — showing the built-in one.
            </p>
          )}
          {options.map((m) => (
            <label key={m.name} className="flex items-center gap-2 px-1.5 py-1 rounded-md text-sm text-gray-700
                                      cursor-pointer hover:bg-gray-50">
              <input type="checkbox" checked={selected.includes(m.name)} onChange={() => onToggle(m.name)} />
              <span className="truncate">{m.name}{m.archived && <span className="text-gray-400"> (archived)</span>}</span>
            </label>
          ))}
          <input className="input-base mt-2" placeholder="Anything else — comma-separated"
                 value={custom} onChange={onCustom} />
        </div>
      )}
    </div>
  )
}

export default ModulePicker
