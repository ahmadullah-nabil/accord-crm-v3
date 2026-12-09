// ─── LeadStatusCard ───────────────────────────────────────────────────────────
// step115b Batch 3. The "Status" card of design-reference/lead-detail.html: the current status with "Change".
// Change opens the status list (Active, Paused, Unlikely, Lost; Onboarded is never selectable, it is set only by
// converting). Unlikely and Lost ask for a short reason first (optional, same fields as the edit form).
import React, { useEffect, useRef, useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { LEAD_STATUSES, leadStatusLabel, LOST_REASONS } from '../../lib/leadStatus.js'

/** The statuses a person may pick: never Onboarded (unless the lead already is). */
export const pickableStatuses = (current) => LEAD_STATUSES.filter((s) => s.key !== 'onboarded' || current === 'onboarded')
export const needsReason = (key) => key === 'unlikely' || key === 'lost'

function ReasonDialog({ status, onSave, onClose }) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  return (
    <Modal open onClose={onClose} title={`Mark as ${leadStatusLabel(status)}`} size="sm"
      footer={(
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => onSave({ lostReason: reason || null, lostReasonNote: note.trim() || null })}>Save</button>
        </>
      )}>
      <ModalBody>
        <div className="flex flex-col gap-3">
          <label className="block">
            <span className="label-base">Reason (optional)</span>
            <select className="input-base" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">—</option>
              {LOST_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label-base">Note (optional)</span>
            <input className="input-base" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
      </ModalBody>
    </Modal>
  )
}

export function LeadStatusCard({ current, canEdit, lostLine, onPick }) {
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(null)
  const root = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (root.current && !root.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const pick = (key) => {
    setOpen(false)
    if (key === current) return
    if (needsReason(key)) setAsking(key)
    else onPick(key, { lostReason: null, lostReasonNote: null })
  }

  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-2.5">
      <div className="text-[15px] font-bold">Status</div>
      <div ref={root} className="relative">
        <button type="button" disabled={!canEdit} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
                className="w-full border border-gray-300 rounded-xl px-3.5 py-[11px] font-semibold flex justify-between text-left bg-white disabled:cursor-default">
          <span>{leadStatusLabel(current)}</span>
          {canEdit && <span className="text-gray-500">Change</span>}
        </button>
        {open && (
          <div role="menu" aria-label="Change status" className="absolute z-30 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg py-1 shadow-card-md">
            {pickableStatuses(current).map((s) => (
              <button key={s.key} type="button" role="menuitemradio" aria-checked={s.key === current} onClick={() => pick(s.key)}
                      className="w-full px-3.5 min-h-10 text-left text-ds-13.5 hover:bg-gray-100 flex justify-between items-center">
                <span className={s.key === current ? 'font-semibold' : ''}>{s.label}</span>
                {s.key === current && <span className="text-gray-500 text-ds-12.5">Current</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {lostLine && <div className="text-ds-13">{lostLine}</div>}
      <div className="text-ds-12.5 text-gray-500">
        Active, Paused, Unlikely or Lost. Choosing Unlikely or Lost asks for a short reason. Onboarded is set only by converting to a client.
      </div>
      {asking && (
        <ReasonDialog status={asking} onClose={() => setAsking(null)}
          onSave={(extra) => { const k = asking; setAsking(null); onPick(k, extra) }} />
      )}
    </div>
  )
}

export default LeadStatusCard
