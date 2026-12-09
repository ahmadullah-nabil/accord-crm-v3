// ─── ConfirmProvider ──────────────────────────────────────────────────────────
// step116b. ONE in-app confirmation dialog for the whole CRM (design-reference/confirm-dialogs.html), reached through useConfirm().
// It replaces every window.confirm / alert / prompt.
//   · title + plain text, a round "!" mark (red for deletes, amber for a warning, teal for a normal confirm);
//   · the safe choice on the LEFT, the action on the RIGHT; red button for deletes, teal for normal confirms; 44px buttons that wrap on a phone;
//   · Enter confirms, Esc cancels; click outside cancels;
//   · focus starts on the safe button for deletes (on the action for a normal confirm, on the box for a type-DELETE gate or a text box), stays inside the
//     dialog (Tab and Shift+Tab cycle) and returns to the button that opened it;
//   · Esc and Enter are taken in the capture phase, so a form or modal underneath never also reacts to them.
// Several asks at once are shown one after another.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmContext } from '../../hooks/useConfirm.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { TYPED_WORD, normalizeOptions, canConfirm, initialFocus, keyAction, resultFor } from '../../lib/confirmCore.js'

const MARK = {
  danger: 'bg-chip-red-bg text-chip-red',
  warn: 'bg-chip-amber-bg text-chip-amber',
  normal: 'bg-chip-green-bg text-chip-green',
}
const BTN = 'min-h-11 px-4 rounded-lg font-semibold text-ds-14 whitespace-nowrap'

function ConfirmDialog({ item, onDone }) {
  const { opts } = item
  const [typed, setTyped] = useState('')
  const [checked, setChecked] = useState(opts.checkbox ? opts.checkbox.checked : false)
  const cancelRef = useRef(null)
  const confirmRef = useRef(null)
  const typedRef = useRef(null)
  const inputRef = useRef(null)
  const [text, setText] = useState(opts.input ? opts.input.value : '')
  const altRef = useRef(null)
  const state = useRef({})
  state.current = { opts, typed, checked, text }
  const finished = useRef(false)

  useFocusTrap(true)

  const finish = useCallback((action) => {
    if (finished.current) return
    const { opts: o, checked: c, text: t } = state.current
    finished.current = true
    onDone(resultFor(action, o, c, t))
  }, [onDone])

  useEffect(() => {
    const target = { cancel: cancelRef, confirm: confirmRef, typed: typedRef, input: inputRef }[initialFocus(opts)]
    const t = setTimeout(() => target.current?.focus(), 0)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const focus = document.activeElement === altRef.current ? 'alt' : 'other'
      const action = keyAction(e, { opts: state.current.opts, typed: state.current.typed, focus })
      if (!action) return
      e.preventDefault(); e.stopPropagation()
      finish(action)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [finish])

  const ok = canConfirm(opts, typed)
  const danger = opts.tone !== 'normal'
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#16202A]/40"
         onMouseDown={(e) => { if (e.target === e.currentTarget) finish('cancel') }}>
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body"
           className="w-full max-w-[440px] max-h-[calc(100vh-2rem)] overflow-y-auto bg-white rounded-2xl shadow-[0_12px_40px_rgba(22,32,42,.2)] p-6 flex flex-col gap-3.5">
        <div className="flex gap-3.5 items-start">
          <div aria-hidden="true" className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-[18px] flex-none ${MARK[opts.tone]}`}>!</div>
          <div className="min-w-0">
            <div id="confirm-title" className="text-[18px] font-bold text-gray-900 break-words">{opts.title}</div>
            <div id="confirm-body" className="text-gray-600 text-sm mt-1 break-words">{opts.body}</div>
          </div>
        </div>

        {opts.alt && (
          <div className="bg-gray-50 rounded-[10px] px-3.5 py-3 text-[13.5px] text-gray-900">
            {opts.note}{opts.note ? ' ' : ''}
            <button ref={altRef} type="button" onClick={() => finish('alt')} className="font-semibold text-teal-700 hover:underline">{opts.alt.label}</button>
          </div>
        )}

        {opts.checkbox && (
          <label className="flex gap-2.5 items-center text-sm cursor-pointer">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="w-[18px] h-[18px] accent-[#0E7C6B]" />
            {opts.checkbox.label}
          </label>
        )}

        {opts.input && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-input" className="text-[13px] font-semibold">{opts.input.label}</label>
            <input id="confirm-input" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off"
                   placeholder={opts.input.placeholder} className="input-base" />
          </div>
        )}

        {opts.typeToConfirm && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-typed" className="text-[13px] font-semibold">Type {TYPED_WORD} to confirm</label>
            <input id="confirm-typed" ref={typedRef} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters"
                   placeholder={TYPED_WORD} className="input-base" />
          </div>
        )}

        <div className="flex justify-end gap-2.5 flex-wrap">
          {!opts.info && (
            <button ref={cancelRef} type="button" onClick={() => finish('cancel')} className={`${BTN} ${opts.safePrimary ? 'bg-teal-600 hover:bg-teal-700 text-white' : 'border border-gray-300 bg-white text-gray-900'}`}>{opts.cancelLabel}</button>
          )}
          <button ref={confirmRef} type="button" disabled={!ok} onClick={() => finish('confirm')}
                  className={`${BTN} text-white disabled:opacity-50 ${danger ? 'bg-chip-red hover:bg-[#8F1C12]' : 'bg-teal-600 hover:bg-teal-700'}`}>{opts.confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

export function ConfirmProvider({ children }) {
  const [queue, setQueue] = useState([])

  const ask = useCallback((options) => new Promise((resolve) => {
    setQueue((q) => [...q, { opts: normalizeOptions(options), resolve, id: Math.random() }])
  }), [])

  const current = queue[0]
  const currentRef = useRef(null)
  currentRef.current = current
  const done = useCallback((value) => {
    currentRef.current?.resolve(value)
    setQueue((q) => q.slice(1))
  }, [])

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {current && createPortal(<ConfirmDialog key={current.id} item={current} onDone={done} />, document.body)}
    </ConfirmContext.Provider>
  )
}
