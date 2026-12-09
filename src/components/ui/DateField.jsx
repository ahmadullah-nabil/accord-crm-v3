// ─── DateField ────────────────────────────────────────────────────────────────
// step091 (B9), calendar replaced in step116c. A date input that shows and accepts the APP's format instead of the browser's
// locale order. The value it holds and reports is ISO (YYYY-MM-DD), exactly as before, and onChange receives
// `{ target: { value } }`, so every existing handler keeps working unchanged.
//   Typing: 14 Dec 2026, 14/12/2026, 2026-12-14 (and the field's own text, Thu 14 Dec 2026). Accepted on Enter or when the
//   focus leaves; a date that does not exist (31/02/2026) shows the design's error text and is not accepted.
//   Calendar: the calendar button (or the Down arrow in the field) opens DatePicker (design-reference/date-picker.html), the
//   app's own calendar. There is no browser date input any more (npm run check:dates keeps it that way).
//   `quick`: show the quick choices (Today, Tomorrow, In 3 days, Next week). Only the task due date and the lead next follow-up use it.
//   `min` / `max`: optional ISO limits.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { formatField, judge } from '../../lib/datePick.js'
import { DatePicker, isPhone } from './DatePicker.jsx'

export function DateField({ value = '', onChange, min, max, quick = false, className = 'input-base', disabled, id, placeholder = 'Choose a date', ...rest }) {
  const [text, setText] = useState(formatField(value))
  const [bad, setBad] = useState('')
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const focused = useRef(false)
  const input = useRef(null)
  const wrap = useRef(null)

  // Follow the parent's value unless the person is typing.
  useEffect(() => { if (!focused.current) { setText(formatField(value)); setBad('') } }, [value])

  const emit = (iso) => onChange?.({ target: { value: iso } })

  const commit = () => {
    const r = judge(text, { min, max })
    if (r.empty) { setBad(''); if (value) emit(''); return }
    if (!r.ok) { setBad(r.message); return }
    setBad(''); setText(formatField(r.iso))
    if (r.iso !== value) emit(r.iso)
  }

  // Closing puts the focus back on the field, except when the person clicked somewhere else (the click keeps its own focus).
  const close = useCallback((how) => { setOpen(false); if (how?.refocus !== false) input.current?.focus() }, [])
  const openPicker = () => { if (disabled) return; commit(); setSheet(isPhone()); setOpen(true) }

  const inline = className.includes('w-auto')
  return (
    <span ref={wrap} className={`relative ${inline ? 'inline-block' : 'block'}`}>
      <input
        {...rest}
        ref={input}
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        className={`${className} pr-10 ${bad ? '!border-[#B42318]' : ''} ${open ? '!border-teal-600 shadow-[0_0_0_3px_rgba(14,124,107,.18)]' : ''}`}
        value={text}
        aria-invalid={bad ? true : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onFocus={() => { focused.current = true }}
        onBlur={() => { focused.current = false; commit() }}
        onChange={(e) => { setText(e.target.value); setBad('') }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const changed = text.trim() !== formatField(value)
            commit()
            if (changed || bad) e.preventDefault()           // the first Enter accepts the typed date; it does not also save the form
          } else if (e.key === 'ArrowDown' && !open) { e.preventDefault(); openPicker() }
        }}
      />
      <button type="button" tabIndex={-1} disabled={disabled} aria-label="Open calendar" title="Open calendar"
              onClick={() => (open ? setOpen(false) : openPicker())}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded text-gray-500 hover:text-gray-900">
        <CalendarDays size={18} />
      </button>
      {bad && <span role="alert" className="block text-ds-12.5 text-[#B42318] mt-1">{bad}</span>}
      {open && (
        <DatePicker value={value} min={min} max={max} quick={quick} anchorRef={wrap} sheet={sheet}
                    onSelect={(iso) => { setBad(''); setText(formatField(iso)); if (iso !== value) emit(iso) }}
                    onClose={close} />
      )}
    </span>
  )
}

export default DateField
