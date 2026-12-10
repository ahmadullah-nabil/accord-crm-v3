// ─── TimeField (step116b) ──────────────────────────────────────────────────────
// The Time field of design-reference/meeting-form.html: a text box that shows "3:30 PM" and a clock button that opens a
// clock-style picker (hour, minute in 5-minute steps, AM/PM, "Now" and "Done"). Typing still works: 9:30 AM, 09:30,
// 930pm, 21:30 (lib/timeParse.js). The value it holds and reports is 24-hour 'HH:MM', exactly as before, and onChange
// receives `{ target: { value } }` like DateField, so the form code did not change. The caption under the box
// is the zone the time is in (Asia/Dhaka); the database turns date + time + zone into the UTC start, as it always did.
// The picker is drawn in a portal, so it is never clipped by the dialog's scrolling body; it works by touch (36px rows).
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clock } from 'lucide-react'
import { format12, fromParts, HOURS_12, MINUTE_STEPS, nowIn, to24, toParts } from '../../lib/timeParse.js'

const pad = (n) => String(n).padStart(2, '0')
const WIDTH = 280

function Column({ items, selected, onPick, label, wide }) {
  const ref = useRef(null)
  // Keep the chosen row in view when the picker opens or the value changes.
  useLayoutEffect(() => {
    const box = ref.current
    const row = box?.querySelector('[aria-selected="true"]')
    if (box && row) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2)
  }, [selected])
  return (
    <div ref={ref} role="listbox" aria-label={label} className={`overflow-y-auto max-h-[180px] flex flex-col gap-0.5 ${wide ? 'w-16' : 'flex-1'}`}>
      {items.map((it) => {
        const on = it.value === selected
        return (
          <button key={it.value} type="button" role="option" aria-selected={on}
                  onClick={() => onPick(it.value)}
                  className={`min-h-9 flex items-center justify-center rounded-lg text-[14px] tabular-nums ${on ? 'bg-teal-600 text-white font-bold' : 'text-gray-900 font-medium hover:bg-gray-100'}`}>
            {it.label}
          </button>
        )
      })}
    </div>
  )
}

export function TimeField({ value = '', onChange, timezone = 'Asia/Dhaka', disabled, id, className = 'input-base', placeholder = '3:30 PM', error, hideZone = false }) {
  const [text, setText] = useState(format12(value))
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const focused = useRef(false)
  const input = useRef(null)
  const pop = useRef(null)

  useEffect(() => { if (!focused.current) setText(format12(value)) }, [value])

  const emit = useCallback((v) => onChange?.({ target: { value: v } }), [onChange])

  // Typed text -> 24-hour value. Unreadable text is passed on as it is, so the form's validation can say so.
  const commit = () => {
    const t = text.trim()
    if (t === '') { if (value) emit(''); return }
    const v = to24(t)
    if (v) { setText(format12(v)); if (v !== value) emit(v) } else if (t !== value) emit(t)
  }

  const place = useCallback(() => {
    const r = input.current?.getBoundingClientRect()
    if (!r) return
    const h = 292
    const below = window.innerHeight - r.bottom
    const top = below >= h + 12 || r.top < h + 12 ? r.bottom + 6 : r.top - h - 6
    const left = Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8))
    setPos({ top, left })
  }, [])

  useLayoutEffect(() => { if (open) place() }, [open, place])
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!pop.current?.contains(e.target) && !input.current?.parentElement?.contains(e.target)) setOpen(false) }
    // Esc closes the picker only (capture phase, so the dialog under it stays open).
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); input.current?.focus() } }
    window.addEventListener('mousedown', onDown); window.addEventListener('touchstart', onDown)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('mousedown', onDown); window.removeEventListener('touchstart', onDown)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true)
    }
  }, [open, place])

  const parts = toParts(value)
  const pick = (patch) => {
    const base = parts ?? { hour12: 9, minute: 0, ampm: 'AM' }
    const v = fromParts({ ...base, ...patch })
    emit(v); setText(format12(v))
  }

  return (
    <>
      <span className="relative block">
        <input ref={input} id={id} type="text" inputMode="text" autoComplete="off" placeholder={placeholder} disabled={disabled}
               className={`${className} pr-10 tabular-nums font-semibold ${open ? '!border-2 !border-teal-600' : ''}`}
               value={text} aria-haspopup="dialog" aria-expanded={open} aria-invalid={error ? true : undefined}
               onFocus={() => { focused.current = true }}
               onBlur={() => { focused.current = false; commit() }}
               onChange={(e) => setText(e.target.value)}
               onKeyDown={(e) => {
                 if (e.key === 'Enter') {
                   const changed = text.trim() !== format12(value)
                   commit()
                   if (changed || open) { e.preventDefault(); setOpen(false) }   // the first Enter confirms the time; it does not also save the form
                 }
               }} />
        <button type="button" disabled={disabled} aria-label="Open time picker" title="Open time picker"
                onClick={() => { if (!open) commit(); setOpen((o) => !o) }}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded text-gray-500 hover:text-gray-900">
          <Clock size={15} />
        </button>
      </span>
      {!hideZone && <div className="text-ds-12.5 text-gray-500 mt-1.5">{timezone || 'Asia/Dhaka'}</div>}
      {open && pos && createPortal(
        <div ref={pop} role="dialog" aria-label="Select time"
             style={{ position: 'fixed', top: pos.top, left: pos.left, width: WIDTH }}
             className="z-[150] bg-white border border-gray-200 rounded-xl p-3.5 shadow-[0_12px_40px_rgba(22,32,42,.2)]">
          <div className="flex items-baseline justify-between mb-2.5">
            <span className="text-ds-12.5 font-semibold text-gray-500">Select time</span>
            <span className="text-[24px] font-bold tabular-nums leading-none">
              {parts ? `${parts.hour12}:${pad(parts.minute)}` : '--:--'}{' '}
              <span className="text-[15px] text-teal-600">{parts?.ampm ?? ''}</span>
            </span>
          </div>
          <div className="flex gap-1.5">
            <Column label="Hour" items={HOURS_12.map((h) => ({ value: h, label: h }))} selected={parts?.hour12} onPick={(h) => pick({ hour12: h })} />
            <Column label="Minute" items={MINUTE_STEPS.map((m) => ({ value: m, label: pad(m) }))} selected={parts?.minute} onPick={(m) => pick({ minute: m })} />
            <Column label="AM or PM" wide items={[{ value: 'AM', label: 'AM' }, { value: 'PM', label: 'PM' }]} selected={parts?.ampm} onPick={(a) => pick({ ampm: a })} />
          </div>
          <div className="flex items-center justify-between mt-3">
            <button type="button" className="text-[13px] font-semibold text-teal-600 hover:text-[#095A4D] min-h-9 px-1"
                    onClick={() => { const v = nowIn(timezone || 'Asia/Dhaka'); emit(v); setText(format12(v)) }}>Now</button>
            <button type="button" className="min-h-10 px-4 rounded-lg bg-teal-600 hover:bg-[#095A4D] text-white font-semibold"
                    onClick={() => { setOpen(false); input.current?.focus() }}>Done</button>
          </div>
        </div>, document.body)}
    </>
  )
}

export default TimeField
