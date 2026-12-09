// ─── DateField ────────────────────────────────────────────────────────────────
// step091 (B9). A date input that shows and accepts the APP's format ("7 Dec 2026")
// instead of the browser's locale order. The value it holds and reports is ISO
// (YYYY-MM-DD), exactly like <input type="date">, and onChange receives
// `{ target: { value } }`, so every existing handler keeps working unchanged.
// Type a date (several day-first spellings are accepted — lib/dateInput.js) or use
// the calendar button, which opens the browser's own picker.
import React, { useEffect, useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { formatDisplayDate, parseDateInput } from '../../lib/dateInput.js'

export function DateField({ value = '', onChange, min, max, className = 'input-base', disabled, id, placeholder = 'e.g. 7 Dec 2026', ...rest }) {
  const [text, setText] = useState(formatDisplayDate(value))
  const [bad, setBad] = useState('')
  const focused = useRef(false)
  const picker = useRef(null)

  // Follow the parent's value unless the person is typing.
  useEffect(() => { if (!focused.current) { setText(formatDisplayDate(value)); setBad('') } }, [value])

  const emit = (iso) => onChange?.({ target: { value: iso } })

  const commit = () => {
    const t = text.trim()
    if (t === '') { setBad(''); if (value) emit(''); return }
    const iso = parseDateInput(t)
    if (!iso) { setBad('Use a date like 7 Dec 2026'); return }
    if (min && iso < min) { setBad(`On or after ${formatDisplayDate(min)}`); return }
    if (max && iso > max) { setBad(`On or before ${formatDisplayDate(max)}`); return }
    setBad(''); setText(formatDisplayDate(iso))
    if (iso !== value) emit(iso)
  }

  const inline = className.includes('w-auto')
  return (
    <span className={`relative ${inline ? 'inline-block' : 'block'}`}>
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        className={`${className} pr-9 ${bad ? 'border-red-300' : ''}`}
        value={text}
        aria-invalid={bad ? true : undefined}
        title={bad || undefined}
        onFocus={() => { focused.current = true }}
        onBlur={() => { focused.current = false; commit() }}
        onChange={(e) => { setText(e.target.value); setBad('') }}
        onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
      />
      <button type="button" tabIndex={-1} disabled={disabled} aria-label="Open calendar" title="Open calendar"
              onClick={() => { picker.current?.showPicker?.() ?? picker.current?.focus() }}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-700">
        <CalendarDays size={14} />
      </button>
      {/* The browser's own picker, kept invisible: it only supplies the calendar. */}
      <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" min={min} max={max} value={value || ''}
             disabled={disabled}
             onChange={(e) => { emit(e.target.value); setText(formatDisplayDate(e.target.value)); setBad('') }}
             className="absolute right-1 bottom-0 w-px h-px opacity-0 pointer-events-none" />
      {bad && <span role="alert" className="block text-xs text-red-500 mt-1">{bad}</span>}
    </span>
  )
}

export default DateField
