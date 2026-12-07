// step087. Confirmation for Convert to lead (one row or many). Lists how many
// will convert and how many are skipped (already a lead or client), runs them one
// by one, then reports. Nothing is deleted; the rows become "Lead" with a link.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { useConvertProspects } from '../../hooks/useProspects.js'
import { splitConvertible, convertBlockReason } from '../../lib/prospectsData.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'

export function ConvertDialog({ rows, onClose, onDone }) {
  const open = Array.isArray(rows) && rows.length > 0
  useFocusTrap(open)
  const convert = useConvertProspects()
  const [result, setResult] = useState(null)
  if (!open) return null

  const { ok, skipped } = splitConvertible(rows)
  const close = () => { setResult(null); convert.reset(); onClose() }
  const run = () => convert.mutate(ok.map((r) => r.id), {
    onSuccess: (r) => { setResult(r); if (r.failed.length === 0) onDone?.() },
  })
  const one = rows.length === 1

  return (
    <Modal open onClose={close} size="sm" title={one ? 'Convert to lead' : `Convert ${rows.length} to leads`}
      footer={
        result ? (
          <button type="button" className="btn-primary ml-auto" onClick={close}>Close</button>
        ) : (
          <>
            <button type="button" className="btn-secondary mr-auto" onClick={close} disabled={convert.isPending}>Cancel</button>
            <button type="button" className="btn-primary" onClick={run} disabled={convert.isPending || ok.length === 0}>
              {convert.isPending ? 'Converting…' : ok.length === 1 ? 'Convert 1 prospect' : `Convert ${ok.length} prospects`}
            </button>
          </>
        )
      }>
      <ModalBody>
        <div className="space-y-3 text-sm text-gray-700">
          {result ? (
            <>
              <p><b className="font-medium text-gray-900">{result.converted}</b> converted to leads.</p>
              {result.failed.length > 0 && (
                <FormError>{result.failed.length} could not be converted: {result.failed.slice(0, 3).map((f) => f.message).join(' · ')}</FormError>
              )}
            </>
          ) : (
            <>
              <p><b className="font-medium text-gray-900">{ok.length}</b> will be created as leads (source "Other", the category as detail, priority Medium, you as assignee).</p>
              {skipped.length > 0 && (
                <div>
                  <p><b className="font-medium text-gray-900">{skipped.length}</b> will be skipped:</p>
                  <ul className="mt-1 text-xs text-gray-500 list-disc pl-5 max-h-28 overflow-y-auto">
                    {skipped.slice(0, 20).map((r) => <li key={r.id}>{r.company} — {convertBlockReason(r)}</li>)}
                    {skipped.length > 20 && <li>and {skipped.length - 20} more</li>}
                  </ul>
                </div>
              )}
              <p className="text-xs text-gray-400">Nothing is deleted. The prospect stays in its list and links to the new lead.</p>
            </>
          )}
        </div>
      </ModalBody>
    </Modal>
  )
}

export default ConvertDialog
