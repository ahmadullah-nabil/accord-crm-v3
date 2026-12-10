// ─── MoneyInput (follow-up pass) ──────────────────────────────────────────────
// A text input that SHOWS "৳200,000" while the form keeps the plain number ("200000"). `value` is the plain string,
// `onChange` gets { target: { value } } with the plain string again (digits and one dot). Typing, deleting and pasting
// ("৳1,20,000", "120000.50") all work: everything but digits and the first dot is dropped; the caret stays after the same digit.
import React, { useLayoutEffect, useRef } from 'react'

const plain = (s) => {
  const t = String(s ?? '').replace(/[^\d.]/g, '')
  const i = t.indexOf('.')
  return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '')
}
/** "200000" -> "৳200,000"; "1200.5" -> "৳1,200.5"; "" -> "". */
export function showMoney(v) {
  const p = plain(v)
  if (!p) return ''
  const [i, d] = p.split('.')
  const grouped = (i || '0').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `৳${grouped}${d !== undefined ? '.' + d : ''}`
}

export const MoneyInput = React.forwardRef(function MoneyInput({ value, onChange, className = '', ...rest }, ref) {
  const inner = useRef(null)
  const caret = useRef(null)            // digits before the caret after the last edit
  const setRef = (el) => { inner.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el }
  const shown = showMoney(value)

  useLayoutEffect(() => {
    const el = inner.current
    if (!el || caret.current === null || document.activeElement !== el) return
    let n = caret.current, pos = 0
    while (pos < shown.length && n > 0) { if (/[\d.]/.test(shown[pos])) n--; pos++ }
    el.setSelectionRange(pos, pos); caret.current = null
  })

  return (
    <input ref={setRef} type="text" inputMode="decimal" autoComplete="off" className={`${className} tabular-nums`} value={shown}
           onChange={(e) => {
             const el = e.target
             caret.current = plain((el.value || '').slice(0, el.selectionStart ?? el.value.length)).length
             onChange?.({ target: { value: plain(el.value) }, currentTarget: { value: plain(el.value) } })
           }} {...rest} />
  )
})

export default MoneyInput
