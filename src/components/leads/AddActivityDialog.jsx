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
import { Select } from '../ui/Select.jsx'
import { PillRadio } from '../clients/FormParts.jsx'
import { OfferFormFields } from './OfferFormFields.jsx'
import {
  reviseFormFrom, validateReviseForm, draftFromForm, revisePayload, offerPriceDiffers, EMPTY_OFFER_TEXT, versionPriceText, versionName, offerSummaryText, nextVersionNumber,
} from '../../lib/leadOffer.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'

const PLACEHOLDER = {
  Note:    'Write a note…',
  Call:    'What happened or what was discussed on the call…',
  Meeting: 'What was discussed or decided in the meeting…',
  Email:   'What the email was about…',
  Visit:   'What happened during the visit…',
}

const field = 'input-base min-h-10'

// offerLead / offerVersions (lead page only, step117a2): an Email can carry an offer. offerVersions = the lead's versions, newest first
// (a lead with no offer: an empty list, and then only "Record a new version" is offered).
/** "v1" / "v1 and v2" / "v1, v2 and v3" (the versions a new one keeps). */
const keptText = (vs) => { const n = vs.slice().sort((a, b) => a.version - b.version).map(versionName); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` }

export function AddActivityDialog({ onClose, onSave, canFollowUp = true, initialKind = 'Call', offerLead = null, offerVersions = [] }) {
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
  const currentOffer = offerVersions[0] ?? null
  const [offerOn, setOfferOn]       = useState(false)
  const [offerMode, setOfferMode]   = useState(offerVersions.length ? 'existing' : 'new')
  const [offerPick, setOfferPick]   = useState(currentOffer ? String(currentOffer.version) : '')
  const [offerForm, setOfferForm]   = useState(() => reviseFormFrom(currentOffer, offerLead))
  const [offerTried, setOfferTried] = useState(false)
  const offerStart = useRef(JSON.stringify(offerForm))
  const withOffer = Boolean(offerLead) && kind === 'Email' && offerOn
  const offerErrors = withOffer && offerMode === 'new' ? validateReviseForm({ ...offerForm, sentDate: '' }) : {}
  const descRef = useRef(null)
  const fileRef = useRef(null)

  useFocusTrap(true)
  useEffect(() => { descRef.current?.focus() }, [])

  const dirty = Boolean(description.trim() || result.trim() || followUpDate || files.length || (withOffer && (offerMode === 'new' ? JSON.stringify(offerForm) !== offerStart.current : true)))
  const canSave = (canSaveActivity({ description, followUpDate, files: [...files, ...uploaded] }) || withOffer) && !pending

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
    // The offer part follows the Revise offer rules: refused when empty or identical to the current version.
    let offer = null
    if (withOffer) {
      setOfferTried(true)
      if (offerMode === 'existing') {
        const v = offerVersions.find((x) => String(x.version) === offerPick)
        if (!v) { setError('Choose which version this email carries.'); return }
        offer = { mode: 'existing', version: v, currentNumber: currentOffer?.version ?? null }
      } else {
        if (Object.keys(offerErrors).length) return
        const draft = draftFromForm(offerForm)
        if (currentOffer && !offerPriceDiffers({ ...draft, billingStartOffsetMonths: currentOffer.billingStartOffsetMonths }, currentOffer)) {
          setError('This offer is the same as the current version. Use an existing version, or change a price, the headcount or the billing.')
          return
        }
        offer = { mode: 'new', payload: revisePayload({ ...offerForm, sentDate: '' }) }
      }
    }
    setPending(true); setError('')
    try {
      const res = await onSave({
        kind, date, description, result,
        followUpDate: canFollowUp ? followUpDate : '', followUpType,
        files, alreadyUploaded: uploaded, offer,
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
      setError(err?.code === 'EMPTY_OFFER' ? EMPTY_OFFER_TEXT : err?.code === 'NO_CHANGE' ? 'This offer is the same as the current version. Use an existing version instead.' : (err?.message || 'Could not save. Please try again.'))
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

            {offerLead && kind === 'Email' && (
              <div className="rounded-xl border border-gray-200 bg-[#FAFBFC] p-4 flex flex-col gap-3.5" data-testid="email-offer">
                <label className="flex justify-between items-center gap-3 cursor-pointer" htmlFor="aa-offer">
                  <span className="min-w-0">
                    <span className="block font-bold text-[14.5px]">Offer in this email</span>
                    <span className="block text-ds-12.5 text-gray-500">Optional. Use it when you sent prices or a proposal.</span>
                  </span>
                  <span className="relative flex-none w-[42px] h-6">
                    <input id="aa-offer" type="checkbox" role="switch" className="peer absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer m-0" checked={offerOn} onChange={(e) => setOfferOn(e.target.checked)} />
                    <span className="absolute inset-0 rounded-xl bg-gray-300 peer-checked:bg-teal-600 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600/40 transition-colors" aria-hidden="true" />
                    <span className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white transition-all ${offerOn ? 'right-[3px]' : 'left-[3px]'}`} aria-hidden="true" />
                  </span>
                </label>
                {offerOn && (
                  <>
                    {offerVersions.length > 0 && (
                      <PillRadio label="Offer version" value={offerMode} onChange={(v) => setOfferMode(v || offerMode)}
                        options={[['existing', 'Use an existing version'], ['new', 'Record a new version']]} />
                    )}
                    {offerMode === 'existing' && offerVersions.length > 0 ? (
                      <div className="flex flex-col gap-3.5" data-testid="offer-pick">
                        <div>
                          <label className="label-base" htmlFor="aa-offer-pick">Version</label>
                          <Select id="aa-offer-pick" className={field} value={String(offerPick)} onChange={(e) => setOfferPick(e.target.value)}>
                            {offerVersions.map((v) => (
                              <option key={v.version} value={String(v.version)}>{`${versionName(v)}${v === currentOffer ? ' (current)' : ''}${offerSummaryText(v) ? ' · ' + offerSummaryText(v).replace(/ · covers up to \d+$/, '') : ''}`}</option>
                            ))}
                          </Select>
                        </div>
                        <div className="text-ds-12.5 text-gray-500">Nothing changes in the offer. The email is linked to this version in History.</div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3.5" data-testid="offer-new">
                        {offerTried && offerErrors._empty && <FormError>{offerErrors._empty}</FormError>}
                        <OfferFormFields variant="email" form={offerForm} setForm={setOfferForm} errors={offerErrors} tried={offerTried} current={currentOffer} showSent={false} />
                        <div className="text-ds-12.5 text-[#0B6556] bg-[#E3F3F0] rounded-lg px-3 py-2.5">
                          This creates <b>v{nextVersionNumber(offerVersions, offerLead)}</b>{offerVersions.length > 0 ? <> and keeps {keptText(offerVersions)} with {offerVersions.length === 1 ? 'its' : 'their'} old prices.</> : '.'}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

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
                    <Select id="aa-futype" className={`${field} w-auto`} value={followUpType}
                            onChange={(e) => { setFollowUpType(e.target.value); setTypeTouched(true) }}>
                      {FOLLOWUP_KINDS.map((t) => <option key={t}>{t}</option>)}
                    </Select>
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
