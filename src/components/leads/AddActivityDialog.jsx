// ─── AddActivityDialog ────────────────────────────────────────────────────────
//
// step079. The ONE dialog for logging anything on a lead: Note, Call, Meeting,
// Email or Visit. Replaces the old Add-note card, the Log-completed / Schedule-
// next card, and the Schedule-meeting / Add-task buttons on the lead pages.
//
// Fields: Type pills · Date · Description · Outcome · Next follow-up (quick
// chips, then a follow-up type) · Attach files.
//
// What Save writes is in hooks/useLeadActivity.js (entry → activities, follow-up
// date → a task, files → attachments).
//
// Keyboard: Ctrl/Cmd+Enter saves; Enter in a single-line field does nothing;
// Esc / X / backdrop ask "Discard?" only if something was typed or attached.
// Focus is trapped in the dialog and restored on close.

import React, { useRef, useState, useEffect } from 'react'
import { Paperclip, X } from 'lucide-react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, BlockedHint } from '../ui/FormKit.jsx'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { todayLocal } from '../../lib/dates.js'
import { todayDhaka } from '../../lib/datePick.js'
import {
  ACTIVITY_KINDS, FOLLOWUP_KINDS, QUICK_DATES, quickDate, canSaveActivity, defaultFollowUpType,
} from '../../lib/leadActivity.js'
import { DateField } from '../ui/DateField.jsx'
import { useConfirm } from '../../hooks/useConfirm.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'

const PLACEHOLDER = {
  Note:    'Write a note…',
  Call:    'What happened or what was discussed on the call…',
  Meeting: 'What was discussed or decided in the meeting…',
  Email:   'What the email was about…',
  Visit:   'What happened during the visit…',
}

const field = 'input-base min-h-10'

export function AddActivityDialog({ onClose, onSave, canFollowUp = true, initialKind = 'Call' }) {
  const today = todayLocal()
  const followToday = todayDhaka()      // follow-up dates count from Dhaka's today, the same as the date picker's Today
  const ask = useConfirm()
  const [kind, setKind]               = useState(initialKind)
  const [date, setDate]               = useState(today)
  const [description, setDescription] = useState('')
  const [result, setResult]           = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [followUpType, setFollowUpType] = useState(defaultFollowUpType(initialKind))
  const [typeTouched, setTypeTouched] = useState(false)
  const [files, setFiles]             = useState([])
  const [uploaded, setUploaded]       = useState([])     // names that already uploaded on a failed attempt
  const [pending, setPending]         = useState(false)
  const [error, setError]             = useState('')
  const descRef = useRef(null)
  const fileRef = useRef(null)

  useFocusTrap(true)
  useEffect(() => { descRef.current?.focus() }, [])

  const dirty = Boolean(description.trim() || result.trim() || followUpDate || files.length)
  const canSave = canSaveActivity({ description, followUpDate, files: [...files, ...uploaded] }) && !pending

  const requestClose = async () => {
    if (pending) return
    if (dirty && !(await ask({ ...UNSAVED_CHANGES, body: 'The activity you started is not saved.' }))) return
    onClose()
  }

  const pickKind = (k) => {
    setKind(k)
    if (!typeTouched) setFollowUpType(defaultFollowUpType(k))
  }

  const submit = async (e) => {
    e?.preventDefault?.()
    if (!canSave) return
    setPending(true); setError('')
    try {
      const res = await onSave({
        kind, date, description, result,
        followUpDate: canFollowUp ? followUpDate : '', followUpType,
        files, alreadyUploaded: uploaded,
      })
      if (res?.ok === false) {
        // Some files failed: keep the dialog, drop the ones that went through.
        setUploaded(res.uploaded)
        setFiles(res.remaining)
        const n = res.remaining.length
        setError(`${n} file${n > 1 ? 's' : ''} could not be uploaded (too large, empty, or a connection problem). Nothing else was saved — try again, or remove the file.`)
        setPending(false)
        return
      }
      onClose(res?.entryId)
    } catch (err) {
      setError(err?.message || 'Could not save. Please try again.')
      setPending(false)
    }
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); submit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  return (
    <Modal
      open
      onClose={requestClose}
      title="Add activity"
      size="md"
      footer={
        <>
          <button type="button" onClick={requestClose} className="btn-secondary min-h-10 mr-auto" disabled={pending}>Cancel</button>
          <BlockedHint reason={!canSave && !pending ? 'Write a note, set a follow-up date, or attach a file' : ''} />
          <button type="submit" form="add-activity-form" className="btn-primary min-h-10 px-5" disabled={!canSave}
                  title={!canSave && !pending ? 'Write a note, set a follow-up date, or attach a file' : undefined}>
            {pending ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id="add-activity-form" noValidate onSubmit={submit} onKeyDown={onKeyDown}
            className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="space-y-3">
            <div>
              <p className="label-base" id="aa-type">Type</p>
              <div role="group" aria-labelledby="aa-type" className="flex flex-wrap gap-2">
                {ACTIVITY_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)}
                    className={`min-h-10 px-3.5 rounded-lg border text-sm font-medium transition-colors duration-120
                      ${kind === k ? 'bg-teal-50 border-teal-500 text-teal-800'
                                   : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label-base" htmlFor="aa-date">Date</label>
              <DateField id="aa-date" className={`${field} w-auto`} value={date}
                     max={today} onChange={(e) => setDate(e.target.value || today)} />
            </div>

            <div>
              <label className="label-base" htmlFor="aa-desc">Description</label>
              <textarea id="aa-desc" ref={descRef} rows={3} className={`${field} resize-none`}
                        placeholder={PLACEHOLDER[kind]} value={description}
                        onChange={(e) => setDescription(e.target.value)} />
            </div>

            <div>
              <label className="label-base" htmlFor="aa-result">Outcome <span className="text-gray-400 font-normal">(optional)</span></label>
              <input id="aa-result" className={field} placeholder="Result or next step"
                     value={result} onChange={(e) => setResult(e.target.value)} />
            </div>

            {canFollowUp && (
              <div>
                <p className="label-base" id="aa-fu">Next follow-up <span className="text-gray-400 font-normal">(optional)</span></p>
                <div role="group" aria-labelledby="aa-fu" className="flex flex-wrap items-center gap-2">
                  {QUICK_DATES.map((q) => {
                    const v = quickDate(q.key, followToday)
                    const on = q.days !== null && followUpDate === v
                    return (
                      <button key={q.key} type="button" aria-pressed={on}
                        onClick={() => {
                          if (q.days === null) document.getElementById('aa-fu-date')?.focus()
                          else setFollowUpDate(on ? '' : v)
                        }}
                        className={`min-h-10 px-3 rounded-lg border text-sm transition-colors duration-120
                          ${on ? 'bg-teal-50 border-teal-500 text-teal-800 font-medium'
                               : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                        {q.label}
                      </button>
                    )
                  })}
                  <DateField id="aa-fu-date" aria-label="Follow-up date" quick className={`${field} w-auto`}
                         min={followToday} value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
                </div>
                {followUpDate && (
                  <div className="mt-2 flex items-center gap-2">
                    <label className="text-sm text-gray-500" htmlFor="aa-futype">Follow-up type</label>
                    <select id="aa-futype" className={`${field} w-auto`} value={followUpType}
                            onChange={(e) => { setFollowUpType(e.target.value); setTypeTouched(true) }}>
                      {FOLLOWUP_KINDS.map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <p className="label-base">Attach files <span className="text-gray-400 font-normal">(optional)</span></p>
              <input ref={fileRef} type="file" multiple className="hidden"
                     onChange={(e) => { setFiles((fs) => [...fs, ...Array.from(e.target.files ?? [])]); e.target.value = '' }} />
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary min-h-10">
                <Paperclip size={14} /> Choose files
              </button>
              {(files.length > 0 || uploaded.length > 0) && (
                <ul className="mt-2 space-y-1">
                  {uploaded.map((n) => (
                    <li key={'u' + n} className="text-sm text-gray-500 truncate">{n} — uploaded</li>
                  ))}
                  {files.map((f, i) => (
                    <li key={f.name + i} className="flex items-center gap-2 text-sm text-gray-700">
                      <span className="truncate">{f.name}</span>
                      <button type="button" aria-label={`Remove ${f.name}`}
                              onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}
                              className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50"><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <FormError>{error}</FormError>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default AddActivityDialog
