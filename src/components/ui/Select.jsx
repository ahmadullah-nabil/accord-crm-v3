// ─── Select (step117 A2) ───────────────────────────────────────────────────────
// THE select of the app. There is no native <select> anywhere in src (npm run check:selects keeps it that way), and this
// component does not render one either.
//   API: drop-in for <select>. Children are <option> / <optgroup> exactly as before (a plain <option>text</option> has the text as
//   its value), or pass `options={[{ value, label, disabled }, ...]}` (or [value, label] pairs / plain strings) instead.
//   value / defaultValue, onChange({ target: { value, name }, currentTarget }), disabled, id, name, className, aria-label,
//   aria-invalid, onBlur / onFocus. An <option value=""> is the empty (placeholder) choice and shows muted when selected.
//   `name` renders a hidden input, so a surrounding <form> still posts it. `required` is NOT enforced by the browser (there is no
//   native control): forms validate in JS, as they already did.
//   size="sm": compact trigger (table rows, pagination); `triggerClassName` replaces the trigger look entirely (filter chips).
// Look: the trigger is the .input-base field with the grey ▾ at the right; the list is a popover under it (above it when there is no
//   room), the selected row has the teal tint and a tick, rows are 44px tall, hover/active highlight; a search box on top only when
//   there are more than 8 options. On a phone (same breakpoint as DatePicker) the list is a bottom sheet with a backdrop.
// Keyboard (focus stays on the trigger, or on the search box): arrows, Home/End, Enter/Space select (Space/Enter/arrows open),
//   Esc closes ONLY the select (capture phase, the dialog under it never sees it) and refocuses the trigger, Tab closes,
//   letters jump to the first match (700ms buffer) when there is no search box.
// Layering: portal to <body>, z-[170]: above Modal (z-[100]) and DatePicker (z-[150]/[160]).
import React, { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import { isPhone } from './DatePicker.jsx'

const SEARCH_MIN = 8          // search box only when there are MORE options than this
const ROW = 44
const LIST_MAX = 288

const textOf = (node) => React.Children.toArray(node).map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : c?.props ? textOf(c.props.children) : '')).join('')

/** [{ kind:'group', label } | { kind:'opt', value, label, text, disabled }] from <option>/<optgroup> children or the options prop. */
export function parseOptions(children, options) {
  const out = []
  const push = (value, label, disabled) => out.push({ kind: 'opt', value: String(value ?? ''), label, text: textOf(label), disabled: !!disabled })
  if (options) {
    options.forEach((o) => {
      if (Array.isArray(o)) push(o[0], o[1], false)
      else if (o && typeof o === 'object') push(o.value, o.label ?? String(o.value), o.disabled)
      else push(o, String(o), false)
    })
    return out
  }
  const walk = (nodes) => React.Children.forEach(nodes, (el) => {
    if (!React.isValidElement(el)) return
    if (el.type === React.Fragment) return walk(el.props.children)
    if (el.type === 'optgroup') { out.push({ kind: 'group', label: el.props.label }); return walk(el.props.children) }
    if (el.type === 'option') push(el.props.value !== undefined ? el.props.value : textOf(el.props.children), el.props.children, el.props.disabled)
  })
  walk(children)
  return out
}

export const Select = forwardRef(function Select({
  children, options, value, defaultValue, onChange, onBlur, onFocus, disabled, id, name, className = 'input-base', size,
  triggerClassName, chipLabel, chipValue, placeholder = '', title, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, 'aria-invalid': invalid,
  'aria-describedby': describedBy, required, autoFocus, 'data-testid': testId,
}, ref) {
  const items = useMemo(() => parseOptions(children, options), [children, options])
  const opts = useMemo(() => items.filter((i) => i.kind === 'opt'), [items])
  const [inner, setInner] = useState(defaultValue ?? '')
  const current = String(value !== undefined ? value : inner ?? '')
  const selected = opts.find((o) => o.value === current)
  const hasSearch = opts.length > SEARCH_MIN

  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)       // index in `shown` (the options on screen)
  const [pos, setPos] = useState(null)
  const trigger = useRef(null)
  const panel = useRef(null)
  const listRef = useRef(null)
  const searchRef = useRef(null)
  const buffer = useRef({ text: '', t: 0 })
  const uid = useId().replace(/:/g, '')
  const setRefs = useCallback((el) => { trigger.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el }, [ref])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? opts.filter((o) => o.text.toLowerCase().includes(q)) : opts
  }, [opts, query])
  // Rows to draw: group headings only when nothing is being searched.
  const rows = useMemo(() => (query.trim() ? shown.map((o) => ({ ...o, idx: shown.indexOf(o) })) : (() => {
    let n = 0
    return items.map((i) => (i.kind === 'group' ? i : { ...i, idx: n++ }))
  })()), [items, shown, query])

  const optId = (i) => `${uid}-o${i}`
  const firstEnabled = (from, dir) => { for (let i = from; i >= 0 && i < shown.length; i += dir) if (!shown[i].disabled) return i; return -1 }

  const openList = useCallback(() => {
    if (disabled || open) return
    const at = opts.findIndex((o) => o.value === current)
    setQuery(''); setSheet(isPhone()); setOpen(true)
    setActive(at >= 0 && !opts[at].disabled ? at : opts.findIndex((o) => !o.disabled))
  }, [disabled, open, opts, current])

  const close = useCallback((refocus = true) => {
    setOpen(false); setQuery('')
    if (refocus) trigger.current?.focus({ preventScroll: true })
  }, [])

  const choose = (o) => {
    if (!o || o.disabled) return
    if (value === undefined) setInner(o.value)
    if (o.value !== current) onChange?.({ target: { value: o.value, name }, currentTarget: { value: o.value, name }, type: 'change' })
    close()
  }

  // Place the popover under the trigger, or above it when there is no room (the sheet needs no placing).
  useLayoutEffect(() => {
    if (!open || sheet) return undefined
    const place = () => {
      const r = trigger.current?.getBoundingClientRect()
      if (!r) return
      const natural = Math.min(LIST_MAX, shown.length * ROW + 8) + (hasSearch ? 56 : 0)
      const below = window.innerHeight - r.bottom - 12, above = r.top - 12
      const down = below >= natural || below >= above
      const room = Math.max(120, down ? below : above) - 6
      const w = Math.max(r.width, size === 'sm' ? 150 : 180)
      setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), width: w, maxH: Math.min(LIST_MAX, room - (hasSearch ? 56 : 0)),
        ...(down ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) })
    }
    place()
    const onScroll = (e) => { if (!panel.current?.contains(e.target)) place() }
    window.addEventListener('resize', place); window.addEventListener('scroll', onScroll, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', onScroll, true) }
  }, [open, sheet, shown.length, hasSearch, size])

  // Esc closes only the select (capture phase: the dialog under it never sees it). A press outside closes it.
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close() } }
    const onDown = (e) => {
      if (!panel.current?.contains(e.target) && !trigger.current?.contains(e.target)) close(false)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown); window.addEventListener('touchstart', onDown)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('mousedown', onDown); window.removeEventListener('touchstart', onDown) }
  }, [open, close])

  // A phone sheet pins the page behind it (restored when it closes).
  useEffect(() => {
    if (!open || !sheet) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open, sheet])

  // The search box takes the focus on a computer; on a phone the focus stays on the trigger (no keyboard pops up).
  useEffect(() => { if (open && hasSearch && !sheet) searchRef.current?.focus({ preventScroll: true }) }, [open, hasSearch, sheet])

  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`#${optId(active)}`)?.scrollIntoView?.({ block: 'nearest' })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open, pos, sheet])

  const jump = (ch) => {
    const now = Date.now(), b = buffer.current
    b.text = now - b.t > 700 ? ch : b.text + ch
    b.t = now
    const q = b.text.toLowerCase()
    const at = shown.findIndex((o) => !o.disabled && o.text.toLowerCase().startsWith(q))
    if (at >= 0) setActive(at)
  }

  const onKey = (e, fromSearch) => {
    const k = e.key
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); openList() }
      else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !hasSearch) { e.preventDefault(); openList(); jump(k) }
      return
    }
    if (k === 'Tab') { close(false); return }
    if (k === 'ArrowDown') { e.preventDefault(); const n = firstEnabled(active + 1, 1); if (n >= 0) setActive(n) }
    else if (k === 'ArrowUp') { e.preventDefault(); const n = firstEnabled(active - 1, -1); if (n >= 0) setActive(n) }
    else if (k === 'Home') { if (fromSearch) return; e.preventDefault(); setActive(firstEnabled(0, 1)) }
    else if (k === 'End') { if (fromSearch) return; e.preventDefault(); setActive(firstEnabled(shown.length - 1, -1)) }
    else if (k === 'PageDown') { e.preventDefault(); const n = firstEnabled(Math.min(shown.length - 1, active + 7), -1); if (n >= 0) setActive(n) }
    else if (k === 'PageUp') { e.preventDefault(); const n = firstEnabled(Math.max(0, active - 7), 1); if (n >= 0) setActive(n) }
    else if (k === 'Enter' || (k === ' ' && !fromSearch)) { e.preventDefault(); choose(shown[active]) }
    else if (k.length === 1 && !fromSearch && !hasSearch && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); jump(k) }
  }

  const label = selected ? selected.label : placeholder
  const muted = !selected || selected.value === '' || !selected.text
  const sm = size === 'sm'
  const look = triggerClassName ?? `${className} text-left ${sm ? '!min-h-0 !py-1 !text-[13px]' : ''}`
  const inline = (!!triggerClassName && !/\bw-full\b/.test(triggerClassName)) || (!triggerClassName && (/\bw-auto\b/.test(className) || sm))
  const activeId = open && active >= 0 && shown[active] ? optId(active) : undefined

  const list = (
    <>
      {hasSearch && (
        <div className="p-2 border-b border-gray-100">
          <input ref={searchRef} type="text" value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }} onKeyDown={(e) => onKey(e, true)}
                 role="combobox" aria-expanded="true" aria-controls={`${uid}-l`} aria-activedescendant={activeId} aria-label="Search options"
                 placeholder="Search" autoComplete="off" className="input-base !min-h-10 !py-1.5" />
        </div>
      )}
      <div ref={listRef} id={`${uid}-l`} role="listbox" aria-label={ariaLabel} style={{ maxHeight: sheet ? '55vh' : pos?.maxH ?? LIST_MAX }} className="overflow-y-auto overscroll-contain py-1">
        {rows.map((r, k) => {
          if (r.kind === 'group') return <div key={`g${k}`} role="presentation" className="px-3.5 pt-2 pb-1 text-[11.5px] font-semibold uppercase tracking-wide text-gray-500">{r.label}</div>
          const on = r.value === current, hot = r.idx === active
          return (
            <div key={`${r.value}-${k}`} id={optId(r.idx)} role="option" aria-selected={on} aria-disabled={r.disabled || undefined}
                 data-value={r.value}
                 onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => !r.disabled && setActive(r.idx)} onClick={() => choose(r)}
                 style={{ minHeight: ROW }}
                 className={`flex items-center justify-between gap-3 px-3.5 py-2 text-sm cursor-pointer select-none
                   ${r.disabled ? 'text-gray-400 cursor-not-allowed' : on ? 'bg-teal-50 text-teal-700 font-semibold' : 'text-gray-900'}
                   ${!r.disabled && hot ? (on ? '!bg-teal-100' : 'bg-gray-100') : ''}`}>
              <span className={`min-w-0 break-words ${r.value === '' && !on ? 'text-gray-500' : ''}`}>{r.label || ' '}</span>
              {on && <Check size={16} strokeWidth={2.5} aria-hidden="true" data-testid="select-tick" className="shrink-0 text-teal-600" />}
            </div>
          )
        })}
        {shown.length === 0 && <div className="px-3.5 py-3 text-sm text-gray-500">No match</div>}
      </div>
    </>
  )

  return (
    <span className={`relative ${inline ? 'inline-block max-w-full' : 'block'}`}>
      <button
        ref={setRefs} type="button" id={id} disabled={disabled} title={title} autoFocus={autoFocus} data-testid={testId}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${uid}-l` : undefined}
        aria-activedescendant={open && !(hasSearch && !sheet) ? activeId : undefined}
        aria-label={ariaLabel} aria-labelledby={labelledBy} aria-invalid={invalid} aria-describedby={describedBy} aria-required={required || undefined}
        onClick={() => (open ? close() : openList())} onKeyDown={(e) => onKey(e, false)} onBlur={onBlur} onFocus={onFocus}
        className={`${look} text-left relative flex items-center ${triggerClassName ? '' : 'pr-9'} cursor-pointer disabled:cursor-not-allowed ${open ? '!border-teal-600 ring-2 ring-teal-600/20' : ''}`}
      >
        {chipLabel !== undefined ? (
          <>
            <span className="font-medium opacity-80 whitespace-nowrap">{chipLabel}</span>
            <span className="min-w-0 truncate">{chipValue ? chipValue(selected) : label}</span>
            <span aria-hidden="true" className="text-[11px] text-gray-500 flex-none">{'▾'}</span>
          </>
        ) : <span className={`min-w-0 flex-1 truncate ${muted ? 'text-gray-500' : ''}`}>{label || ' '}</span>}
      </button>
      {chipLabel === undefined && <span aria-hidden="true" className={`pointer-events-none absolute ${sm ? 'right-2' : 'right-3.5'} top-1/2 -translate-y-1/2 text-[11px] text-gray-500`}>{'▾'}</span>}
      {name && <input type="hidden" name={name} value={current} />}
      {open && createPortal(
        sheet ? (
          <div className="fixed inset-0 z-[170] flex items-end bg-[#16202A]/45 overscroll-none" data-testid="select-sheet"
               onMouseDown={(e) => { if (e.target === e.currentTarget) close(false) }}>
            <div ref={panel} className="w-full bg-white rounded-t-[20px] pt-2.5 shadow-[0_-10px_30px_rgba(22,32,42,.2)]"
                 style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-gray-300" aria-hidden="true" />
              {ariaLabel && <div className="px-4 pb-1 font-bold text-[16px]">{ariaLabel}</div>}
              {list}
            </div>
          </div>
        ) : (
          <div ref={panel} data-testid="select-popover" style={{ position: 'fixed', top: pos?.top, bottom: pos?.bottom, left: pos?.left ?? -9999, width: pos?.width }}
               className="z-[170] bg-white border border-[#E4E7EB] rounded-xl shadow-[0_12px_32px_rgba(22,32,42,.16)] overflow-hidden">
            {list}
          </div>
        ),
        document.body,
      )}
    </span>
  )
})

export default Select
