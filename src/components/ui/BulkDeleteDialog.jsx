// ─── BulkDeleteDialog ─────────────────────────────────────────────────────────
// step097. The ONE confirmation + progress + result dialog for bulk delete, used by
// every list with row selection. Phases: confirm → running → result.
//  • names the module and the exact number ("Delete 12 leads?"), says it cannot be
//    undone, lists the first 5 names, says what else goes with them;
//  • "Export these first" downloads the selected records as CSV (the page's exportFn);
//  • more than 10, i.e. 11 and up (or "all matching") → the Delete button stays disabled until DELETE is typed;
//  • red primary button, focus starts on Cancel, Escape cancels, Tab is trapped, focus
//    returns to where it was;
//  • while it runs it cannot be closed (Escape, backdrop and X are ignored).
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Download } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { Spinner } from './Spinner.jsx'
import { canConfirm, needsTyped, previewNames, summarize } from '../../lib/bulkDelete.js'

export function BulkDeleteDialog({
  open, plural, count, names = [], alsoRemoved, filterText, allMatching = false,
  blockedCount = 0, exportFn, onRun, onClose, onFinished,
}) {
  const [phase, setPhase] = useState('confirm')     // confirm | running | result
  const [typed, setTyped] = useState('')
  const [progress, setProgress] = useState({ done: 0, failed: 0, total: count })
  const [result, setResult] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const cancelRef = useRef(null)
  const titleId = 'bulk-delete-title'

  useFocusTrap(open)
  useEffect(() => {
    if (!open) return
    setPhase('confirm'); setTyped(''); setResult(null); setExportError('')
    setProgress({ done: 0, failed: 0, total: count })
    const t = setTimeout(() => cancelRef.current?.focus(), 0)      // focus starts on Cancel
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const running = phase === 'running'
  const close = () => { if (!running) onClose?.() }
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !running) { e.stopPropagation(); onClose?.() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, running, onClose])

  if (!open) return null

  const typedNeeded = needsTyped(count, allMatching)
  const { shown, more } = previewNames(names)

  const run = async () => {
    setPhase('running')
    let res
    try { res = await onRun({ onProgress: setProgress }) }
    catch (e) { res = { deleted: [], failed: [], stopped: e?.message || 'Delete failed', notAttempted: count } }
    setResult(res); setPhase('result')
    onFinished?.(res)
  }

  const doExport = async () => {
    setExporting(true); setExportError('')
    try { await exportFn() } catch (e) { setExportError(e?.message || 'Export failed') }
    finally { setExporting(false) }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40" onClick={close} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
           className="relative bg-white rounded-lg border border-gray-200 shadow-lg w-full max-w-[560px] max-h-[calc(100vh-2rem)] flex flex-col animate-fade-in">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 shrink-0">
          <AlertTriangle size={16} className="text-red-600 shrink-0" aria-hidden="true" />
          <h2 id={titleId} className="font-display font-semibold text-gray-900 text-sm">
            {phase === 'result' ? 'Delete finished' : `Delete ${count.toLocaleString('en-US')} ${count === 1 ? plural.replace(/s$/, '') : plural}?`}
          </h2>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 text-sm text-gray-700">
          {phase === 'confirm' && (
            <>
              <p><strong className="text-gray-900">This cannot be undone.</strong></p>
              {allMatching && filterText && (
                <p>Everything matching: <span className="font-medium text-gray-900">{filterText}</span> — {count.toLocaleString('en-US')} in total.</p>
              )}
              {shown.length > 0 && (
                <p>{shown.join(', ')}{more > 0 ? ` and ${more.toLocaleString('en-US')} more` : ''}</p>
              )}
              {alsoRemoved && <p className="text-gray-500">{alsoRemoved}</p>}
              {blockedCount > 0 && (
                <p className="text-amber-700">{blockedCount} of the selected records are not yours to delete. They are left out and stay selected.</p>
              )}
              <div>
                <button type="button" onClick={doExport} disabled={exporting || !exportFn}
                        className="inline-flex items-center gap-1.5 text-teal-700 hover:underline disabled:opacity-60">
                  <Download size={13} aria-hidden="true" /> {exporting ? 'Exporting…' : 'Export these first'}
                </button>
                {exportError && <p role="alert" className="text-xs text-red-600 mt-1">{exportError}</p>}
              </div>
              {typedNeeded && (
                <div>
                  <label htmlFor="bulk-delete-typed" className="block text-xs font-medium text-gray-700 mb-1">
                    Type DELETE to confirm
                  </label>
                  <input id="bulk-delete-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off"
                         className="w-full max-w-[14rem] border border-gray-200 rounded-lg px-2 min-h-9 text-sm outline-none focus:border-red-400" />
                </div>
              )}
            </>
          )}

          {phase === 'running' && (
            <div role="status" aria-live="polite" className="flex items-center gap-2">
              <Spinner size="sm" />
              <span>Deleting {progress.done + progress.failed} of {progress.total}…</span>
            </div>
          )}

          {phase === 'result' && result && (
            <>
              <p role="status" className={result.failed.length || result.stopped ? 'text-red-700 font-medium' : 'text-gray-900 font-medium'}>
                {summarize(result, plural)}
              </p>
              {result.failed.length > 0 && (
                <ul className="max-h-40 overflow-y-auto border border-gray-100 rounded-lg divide-y divide-gray-100">
                  {result.failed.slice(0, 50).map((f) => (
                    <li key={f.id} className="px-2 py-1 text-xs"><span className="font-medium text-gray-900">{f.name || f.id}</span> — {f.reason}</li>
                  ))}
                  {result.failed.length > 50 && <li className="px-2 py-1 text-xs text-gray-500">and {result.failed.length - 50} more</li>}
                </ul>
              )}
              {result.failed.length > 0 && <p className="text-xs text-gray-500">The records that were not deleted stay selected.</p>}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-100 shrink-0">
          {phase === 'confirm' && (
            <>
              <button ref={cancelRef} type="button" onClick={close} className="btn-secondary">Cancel</button>
              <button type="button" onClick={run} disabled={!canConfirm({ count, allMatching, typed })}
                      className="inline-flex items-center gap-1.5 px-3 min-h-9 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed">
                Delete {count.toLocaleString('en-US')}
              </button>
            </>
          )}
          {phase === 'running' && <button type="button" disabled className="btn-secondary opacity-60">Deleting…</button>}
          {phase === 'result' && <button type="button" onClick={onClose} className="btn-primary" autoFocus>Close</button>}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default BulkDeleteDialog
