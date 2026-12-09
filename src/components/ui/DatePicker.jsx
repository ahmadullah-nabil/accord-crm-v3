// ─── DatePicker (step116c) ─────────────────────────────────────────────────────
// The calendar of design-reference/date-picker.html. It replaces the browser's own date calendar everywhere (DateField draws it).
//   · a 320px pop-up under the field on a computer, a bottom sheet on a phone (46px day cells, a Done button)
//   · teal selected day, teal ring for today (today = today in Asia/Dhaka), grey days of other months, weeks start on Sunday
//   · Clear and Today links; click the month name to choose a month and year; arrows for months
//   · quick choices (Today, Tomorrow, In 3 days, Next week) only when `quick` is set
//   · keyboard: arrows move a day / a week, PageUp / PageDown a month, Home / End the start / end of the week, Enter selects,
//     Esc closes ONLY the picker (the dialog under it stays open); DateField puts the focus back on the field
// The value it reads and reports is ISO 'YYYY-MM-DD', exactly the format the app stores. Rules live in lib/datePick.js.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  WEEKDAYS, MONTHS_SHORT, todayDhaka, parts, isoOf, daysInMonth, addMonths, monthGrid, monthTitle, formatField,
  isDisabled, quickChoices, moveFocus,
} from '../../lib/datePick.js'

const INK = '#16202A'
const GREY = '#9AA5B1'
const HEAD = 'w-9 h-9 rounded-lg border border-[#CBD2D9] bg-white text-[15px] hover:bg-gray-50 flex items-center justify-center'
const LINK = 'font-semibold text-[13.5px] text-teal-600 hover:text-[#095A4D] min-h-9 px-1 disabled:text-gray-400'

/** Phone-sized screen: the picker is a bottom sheet. */
export const isPhone = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches

export function DatePicker({ value, min, max, quick = false, anchorRef, onSelect, onClose, sheet = false }) {
  const today = useMemo(() => todayDhaka(), [])
  const startIso = parts(value) ? value : today
  const [focusIso, setFocusIso] = useState(startIso)       // the day the keyboard is on; its month is the month shown
  const [mode, setMode] = useState('days')                  // 'days' | 'months'
  const [year, setYear] = useState(parts(startIso).y)
  const [pos, setPos] = useState(null)
  const panel = useRef(null)
  const grid = useRef(null)
  const wantFocus = useRef(true)
  const cell = sheet ? 46 : 40
  const sel = parts(focusIso)
  const days = useMemo(() => monthGrid(sel.y, sel.m), [sel.y, sel.m])
  const chips = quick ? quickChoices(today) : []

  const pick = (iso) => {
    if (!iso || isDisabled(iso, min, max)) return
    onSelect(iso)
    if (!sheet) onClose()
  }
  const go = (iso, keyboard = false) => { wantFocus.current = keyboard; setFocusIso(iso) }

  // On a phone the page behind the sheet must not scroll. The body is pinned where it is (so the page does not jump to the top)
  // and put back, with the same scroll position, when the sheet closes.
  useEffect(() => {
    if (!sheet) return undefined
    const body = document.body
    const y = window.scrollY
    const prev = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width, overflow: body.style.overflow }
    Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' })
    return () => { Object.assign(body.style, prev); window.scrollTo(0, y) }
  }, [sheet])

  // Put the focus on the day the keyboard is on (when opening, and after a keyboard move).
  useEffect(() => {
    if (mode === 'days' && wantFocus.current) grid.current?.querySelector(`[data-iso="${focusIso}"]`)?.focus({ preventScroll: true })
  }, [focusIso, mode])

  // Place the pop-up under the field (or above it when there is no room). The sheet needs no placing.
  useLayoutEffect(() => {
    if (sheet) return undefined
    const place = () => {
      const r = anchorRef?.current?.getBoundingClientRect(), h = panel.current?.offsetHeight ?? 380
      if (!r) return
      const below = window.innerHeight - r.bottom
      // under the field if it fits, else above it, else pushed up just enough to stay on screen
      const top = below >= h + 12 ? r.bottom + 6 : r.top >= h + 12 ? r.top - h - 6 : Math.max(8, Math.min(r.bottom + 6, window.innerHeight - h - 8))
      setPos({ top, left: Math.max(8, Math.min(r.left, window.innerWidth - 320 - 8)) })
    }
    place()
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [sheet, anchorRef, mode, chips.length])

  // Esc closes only the picker (capture phase: the dialog under it never sees it). A click outside closes it.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose() } }
    const onDown = (e) => {
      if (sheet) return
      if (!panel.current?.contains(e.target) && !anchorRef?.current?.contains(e.target)) onClose({ refocus: false })
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown); window.addEventListener('touchstart', onDown)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('mousedown', onDown); window.removeEventListener('touchstart', onDown) }
  }, [sheet, anchorRef, onClose])

  const onGridKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(focusIso); return }
    const next = moveFocus(focusIso, e.key, e.shiftKey)
    if (next) { e.preventDefault(); go(next, true) }
  }

  const monthsView = (
    <>
      <div className="flex items-center justify-between mb-3">
        <button type="button" className={HEAD} aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>&#8249;</button>
        <div className="font-bold text-[15px]" aria-live="polite">{year}</div>
        <button type="button" className={HEAD} aria-label="Next year" onClick={() => setYear((y) => y + 1)}>&#8250;</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MONTHS_SHORT.map((name, i) => {
          const on = year === sel.y && i + 1 === sel.m
          return (
            <button key={name} type="button" aria-pressed={on}
                    onClick={() => { go(isoOf(year, i + 1, Math.min(sel.d, daysInMonth(year, i + 1)))); setMode('days') }}
                    className={`h-11 rounded-lg text-[14px] border ${on ? 'bg-teal-600 border-teal-600 text-white font-bold' : 'bg-white border-[#E4E7EB] text-[#16202A] font-medium hover:bg-gray-50'}`}>{name}</button>
          )
        })}
      </div>
      <p className="text-ds-12.5 text-gray-500 mt-3">Pick a month. Use the arrows to jump years, for example for contract end dates.</p>
    </>
  )

  const daysView = (
    <>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Quick choices">
          {chips.map((c) => {
            const on = value === c.iso
            return (
              <button key={c.key} type="button" disabled={isDisabled(c.iso, min, max)} onClick={() => pick(c.iso)}
                      className={`px-3 py-[7px] rounded-full text-[13px] font-semibold border disabled:opacity-40 ${on ? 'border-teal-600 bg-[#E3F3F0] text-[#0B6556]' : 'border-[#CBD2D9] bg-white text-[#43505C] hover:bg-gray-50'}`}>{c.label}</button>
            )
          })}
        </div>
      )}
      <div className="flex items-center justify-between mb-1.5">
        <button type="button" className={HEAD} aria-label="Previous month" onClick={() => go(addMonths(focusIso, -1))}>&#8249;</button>
        <button type="button" onClick={() => { setYear(sel.y); setMode('months') }} aria-label={`${monthTitle(sel.y, sel.m)}, choose month and year`}
                className="font-bold text-[15px] px-2.5 py-2 rounded-lg hover:bg-gray-50 flex items-center gap-1.5">
          {monthTitle(sel.y, sel.m)}<span className="text-[11px] text-gray-500" aria-hidden="true">&#9662;</span>
        </button>
        <button type="button" className={HEAD} aria-label="Next month" onClick={() => go(addMonths(focusIso, 1))}>&#8250;</button>
      </div>
      <div className="grid grid-cols-7 justify-items-center">
        {WEEKDAYS.map((w) => <div key={w} className="text-[12px] font-semibold text-gray-500 py-1.5" style={{ width: cell }}>{w}</div>)}
      </div>
      <div ref={grid} role="group" aria-label={monthTitle(sel.y, sel.m)} onKeyDown={onGridKey} className="grid grid-cols-7 justify-items-center gap-y-0.5">
        {days.map((d) => {
          const selected = d.iso === value, isToday = d.iso === today, off = isDisabled(d.iso, min, max)
          return (
            <button key={d.iso} type="button" data-iso={d.iso} tabIndex={d.iso === focusIso ? 0 : -1}
                    aria-label={formatField(d.iso)} aria-pressed={selected} aria-current={isToday ? 'date' : undefined} aria-disabled={off || undefined}
                    onClick={() => pick(d.iso)}
                    style={{ width: cell, height: cell, color: selected ? '#fff' : isToday ? '#0B6556' : d.inMonth ? INK : GREY, opacity: off ? 0.35 : 1 }}
                    className={`rounded-full flex items-center justify-center text-[14px] ${selected ? 'bg-teal-600 font-bold' : isToday ? 'font-bold shadow-[inset_0_0_0_1.5px_#0E7C6B] hover:bg-gray-50' : 'font-medium hover:bg-gray-100'} ${off ? 'cursor-not-allowed' : ''}`}>
              {d.day}
            </button>
          )
        })}
      </div>
    </>
  )

  const footer = (
    <div className="flex items-center justify-between mt-2.5 pt-2.5 border-t border-[#EEF1F4]">
      <button type="button" className={LINK} onClick={() => { onSelect(''); if (!sheet) onClose() }}>Clear</button>
      <div className="flex items-center gap-3.5">
        <button type="button" className={LINK} disabled={isDisabled(today, min, max)} onClick={() => pick(today)}>Today</button>
        {sheet && <button type="button" className="min-h-10 px-4 rounded-lg bg-teal-600 hover:bg-[#095A4D] text-white font-semibold" onClick={onClose}>Done</button>}
      </div>
    </div>
  )

  if (sheet) {
    return createPortal(
      <div className="fixed inset-0 z-[160] flex items-end bg-[#16202A]/45 overscroll-none" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Choose a date"
             className="w-full bg-white rounded-t-[20px] px-4 pt-2.5 pb-[18px] shadow-[0_-10px_30px_rgba(22,32,42,.2)] max-h-[92vh] overflow-y-auto">
          <div className="font-bold text-[16px] mb-2">Choose a date</div>
          {mode === 'days' ? daysView : monthsView}
          {footer}
        </div>
      </div>, document.body)
  }
  return createPortal(
    <div ref={panel} role="dialog" aria-label="Choose a date" style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? 0, width: 320 }}
         className="z-[150] bg-white border border-[#E4E7EB] rounded-xl p-4 shadow-[0_12px_32px_rgba(22,32,42,.16)]">
      {mode === 'days' ? daysView : monthsView}
      {footer}
    </div>, document.body)
}

export default DatePicker
