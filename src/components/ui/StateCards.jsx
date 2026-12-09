// ─── State cards ──────────────────────────────────────────────────────────────
// step115b: the shared empty / loading / error / not-found / confirm-delete / toast looks, ported from
// design-reference/states.html. Used by every list and detail page.
//   EmptyCard     "No leads here yet" + one action
//   LoadingCard   four skeleton rows
//   ErrorCard     red title, fixed calm text (never a raw error message), "Try again"
//   NotFoundCard  "This client was not found" + a way back
//   CentredState  the old record-page helper, now on top of the cards above
//   ConfirmDialog "Delete Petromax LPG?" (16px radius, red confirm button)
import React from 'react'
import { createPortal } from 'react-dom'

export const ERROR_TEXT = 'Check your connection and try again. Nothing was changed.'

function CardText({ title, description, tone = 'ink', children }) {
  return (
    <>
      <div className={`text-base font-bold ${tone === 'error' ? 'text-chip-red' : 'text-gray-900'}`}>{title}</div>
      {description && <div className="text-gray-500 text-ds-13.5 mt-1.5 mb-4">{description}</div>}
      {children}
    </>
  )
}

export function EmptyCard({ title, description, action, className = '' }) {
  return (
    <div className={`bg-white border border-gray-200 rounded-3xl px-6 py-10 text-center ${className}`}>
      <CardText title={title} description={description}>{action}</CardText>
    </div>
  )
}

export function ErrorCard({ title, description = ERROR_TEXT, onRetry, retryLabel = 'Try again', className = '' }) {
  return (
    <div role="alert" className={`bg-white border border-[#F4C7C3] rounded-3xl px-6 py-7 text-center ${className}`}>
      <CardText title={title} description={description} tone="error">
        {onRetry && <button type="button" className="btn-secondary" onClick={onRetry}>{retryLabel}</button>}
      </CardText>
    </div>
  )
}

export function NotFoundCard({ title, description = 'It may have been deleted, or the link is wrong.', actionLabel, onAction, className = '' }) {
  return (
    <div className={`bg-white border border-gray-200 rounded-3xl px-6 py-10 text-center ${className}`}>
      <CardText title={title} description={description}>
        {actionLabel && <button type="button" className="btn-secondary" onClick={onAction}>{actionLabel}</button>}
      </CardText>
    </div>
  )
}

export function LoadingCard({ rows = 4, className = '' }) {
  return (
    <div aria-busy="true" aria-label="Loading" className={`bg-white border border-gray-200 rounded-3xl p-4 flex flex-col gap-3.5 ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3 items-center">
          <div className="w-8 h-8 rounded-full bg-gray-100 flex-shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="h-3 w-3/5 bg-gray-100 rounded-md" />
            <div className="h-2.5 w-[35%] bg-gray-50 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Record-page state. A failure-looking title gets the red card and the fixed text; anything else is "not found". */
export function CentredState({ title, detail, actionLabel, onAction }) {
  const failed = /fail|could not/i.test(title || '')
  return (
    <div className="max-w-[420px] mx-auto pt-16">
      {failed
        ? <ErrorCard title={title} onRetry={onAction} retryLabel={actionLabel || 'Try again'} />
        : <NotFoundCard title={title} description={detail || undefined} actionLabel={actionLabel} onAction={onAction} />}
    </div>
  )
}

export function ConfirmDialog({ open, title, body, confirmLabel = 'Delete', cancelLabel = 'Cancel', danger = true, busy = false, onConfirm, onCancel, inline = false }) {
  if (!open) return null
  const panel = (
    <div role="alertdialog" aria-modal="true" aria-label={title}
         className="w-full max-w-[420px] bg-white rounded-2xl shadow-dialog p-6 flex flex-col gap-3.5">
      <div className="text-lg font-bold text-gray-900">{title}</div>
      <div className="text-gray-600 text-sm">{body}</div>
      <div className="flex justify-end gap-2.5">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
        <button type="button" onClick={onConfirm} disabled={busy}
                className={`inline-flex items-center justify-center px-4 min-h-11 rounded-xl text-white font-semibold text-sm disabled:opacity-50 ${danger ? 'bg-chip-red hover:bg-[#8F1C12]' : 'bg-teal-600 hover:bg-teal-700'}`}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
  if (inline) return panel
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#16202A]/40" onMouseDown={onCancel}>
      <div onMouseDown={(e) => e.stopPropagation()} className="w-full flex justify-center">{panel}</div>
    </div>,
    document.body,
  )
}

export function ToastView({ kind = 'success', children }) {
  return (
    <div role={kind === 'error' ? 'alert' : 'status'}
         className="flex gap-3 items-center bg-gray-900 text-white rounded-[10px] px-4 py-3 text-sm w-max max-w-[min(90vw,420px)]">
      <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${kind === 'error' ? 'bg-[#F2776B]' : 'bg-[#4CC38A]'}`} />
      <span>{children}</span>
    </div>
  )
}
