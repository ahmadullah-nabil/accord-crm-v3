// ─── ColumnsControl ───────────────────────────────────────────────────────────
// step117c. THE one control for choosing visible columns, used by Prospects, Leads, Clients,
// Tasks and Meetings (design-reference/column-picker.html). It replaces ColumnsMenu.
//
//   <ColumnsControl defs={…} columns={{key:boolean}} onToggle={(key)=>…} onReset={()=>…} />
//
// Button: outline, sliders icon + "Columns". Teal with the number of columns shown once the
// choice differs from the list's defaults. Popover 300px (44px rows, scrolls after 9). On a
// phone it is a bottom sheet (48px rows, Done button). The first def with alwaysOn is greyed
// with a lock and cannot be switched off. Keyboard: Escape closes, Space toggles, arrows move.
import React, { useEffect, useId, useRef, useState } from 'react'
import { SlidersHorizontal, Lock, Check } from 'lucide-react'
import { isCustomised, shownCount } from '../../lib/tableColumns.js'
import { isPhone } from './DatePicker.jsx'

function Row({ c, on, phone, onToggle, rowRef, onKey }) {
  const locked = Boolean(c.alwaysOn)
  return (
    <button
      type="button" role="checkbox" aria-checked={locked ? true : on} aria-disabled={locked || undefined}
      ref={rowRef} data-column-row={c.key} onKeyDown={onKey}
      onClick={() => { if (!locked) onToggle(c.key) }}
      className={`w-full flex items-center gap-3 px-4 text-left outline-none
        ${phone ? 'min-h-12 px-5 gap-3.5 text-[15px]' : 'min-h-11 text-sm'}
        ${locked ? 'text-faint font-medium cursor-default' : 'text-gray-900 font-medium hover:bg-gray-50 focus-visible:bg-gray-50'}`}>
      <span aria-hidden="true"
            className={`flex-none w-5 h-5 rounded-[5px] inline-flex items-center justify-center
              ${locked ? 'bg-gray-300 text-white' : on ? 'bg-teal-600 text-white' : 'border-[1.5px] border-faint bg-white'}`}>
        {(locked || on) && <Check size={13} strokeWidth={3} />}
      </span>
      <span>{c.label}</span>
      {locked && (
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-faint">
          {!phone && <Lock size={14} aria-hidden="true" />}always shown
        </span>
      )}
    </button>
  )
}

export function ColumnsControl({ defs, columns, onToggle, onReset }) {
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState(false)
  const btnRef = useRef(null)
  const boxRef = useRef(null)
  const listRef = useRef(null)
  const panelId = useId()

  const custom = isCustomised(columns, defs)
  const shown = shownCount(columns, defs)

  const openIt = () => { setPhone(isPhone()); setOpen(true) }
  const close = (refocus = true) => { setOpen(false); if (refocus) btnRef.current?.focus() }

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!phone && boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open, phone])

  // Opening puts the keyboard on the first row that can be toggled.
  useEffect(() => {
    if (!open) return
    const rows = listRef.current?.querySelectorAll('[data-column-row]')
    ;(rows?.[1] || rows?.[0])?.focus()
  }, [open])

  const onRowKey = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const rows = [...listRef.current.querySelectorAll('[data-column-row]')]
    const i = rows.indexOf(e.currentTarget)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
    rows[next]?.focus()
  }

  const rowsEl = (
    <div ref={listRef} role="group" aria-label="Columns"
         className={phone ? 'max-h-[288px] overflow-y-auto' : 'max-h-[396px] overflow-y-auto'}>
      {defs.map((c) => (
        <Row key={c.key} c={c} on={Boolean(columns[c.key])} phone={phone} onToggle={onToggle} onKey={onRowKey} />
      ))}
    </div>
  )

  return (
    <div className="relative flex-none" ref={boxRef}>
      <button ref={btnRef} type="button" onClick={() => (open ? close(false) : openIt())}
              aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
              title="Choose columns"
              className={`inline-flex items-center gap-2 min-h-11 px-3.5 rounded-lg border text-sm font-semibold text-gray-900 transition-colors duration-120
                ${custom ? 'border-teal-600 bg-teal-50/40' : 'border-gray-300 bg-white hover:border-gray-400'}`}>
        <SlidersHorizontal size={18} className="text-gray-600" aria-hidden="true" />
        Columns
        {custom && (
          <span data-columns-count className="min-w-5 h-5 px-1.5 rounded-[10px] bg-teal-50 text-teal-800 text-xs font-bold inline-flex items-center justify-center"
                aria-label={`${shown} columns shown`}>{shown}</span>
        )}
      </button>

      {open && !phone && (
        <div id={panelId} role="dialog" aria-label="Columns"
             className="absolute left-0 top-full mt-1.5 z-30 w-[300px] bg-white border border-gray-200 rounded-xl overflow-hidden shadow-[0_12px_32px_rgba(22,32,42,.16)]">
          <div className="flex items-center justify-between pt-3.5 px-4 pb-2.5">
            <span className="text-[13px] font-bold text-gray-500 tracking-wide">COLUMNS</span>
            <button type="button" onClick={onReset} className="text-[13px] font-semibold text-teal-600 hover:text-teal-800">Reset to default</button>
          </div>
          {rowsEl}
          <div className="px-4 py-2.5 border-t border-gray-100 text-[12.5px] text-gray-500">{shown} of {defs.length} shown</div>
        </div>
      )}

      {open && phone && (
        <div className="fixed inset-0 z-50" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => close()} aria-hidden="true" />
          <div id={panelId} role="dialog" aria-modal="true" aria-label="Columns"
               className="absolute left-0 right-0 bottom-0 bg-white rounded-t-[20px] shadow-[0_-10px_30px_rgba(22,32,42,.2)]">
            <div className="w-10 h-1 rounded-sm bg-gray-300 mx-auto mt-2.5 mb-1.5" aria-hidden="true" />
            <div className="flex items-center justify-between px-5 pt-1.5 pb-2.5">
              <b className="text-[17px] text-gray-900">Columns</b>
              <button type="button" onClick={onReset} className="text-sm font-semibold text-teal-600">Reset to default</button>
            </div>
            {rowsEl}
            {defs.length > 6 && <p className="px-5 py-2.5 text-[13px] text-gray-500">+ {defs.length - 6} more, scroll</p>}
            <div className="px-4 pt-2.5 pb-5 border-t border-gray-100">
              <button type="button" onClick={() => close()} className="w-full min-h-12 rounded-lg bg-teal-600 text-white font-semibold text-[15px]">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ColumnsControl
