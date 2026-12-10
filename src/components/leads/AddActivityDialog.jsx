// ─── AddActivityDialog ────────────────────────────────────────────────────────
//
// step079, redone in step118 (design-reference/add-activity.html). The ONE dialog for logging something on a
// lead or client: Call, Email, Meeting (already happened) or Note.
//
//   Call     What was said (required) · When
//   Email    Subject (required) · What was sent (required) · Offer in this email · When
//   Meeting  What happened (required) · When          (a future meeting is planned with New meeting)
//   Note     Note (required)
//   + "Set a follow-up": switch, quick choices (Tomorrow / In 3 days / Next week / Pick a date), due date, optional task title.
//     It creates a TASK for the record (the same task the old follow-up date made).
// Button: Save to History. What Save writes is in hooks/useLeadActivity.js. The stored activity format is unchanged
// (an Email's subject is kept in the entry's metadata).
//
// followUpOnly (Prospect page, "Set follow-up"): a prospect has no History, so there only the follow-up block is shown.
// Keyboard: Ctrl/Cmd+Enter saves. Esc / X / backdrop ask "Discard?" only if something was typed. On a phone it is a full-height sheet.

import React, { useRef, useState, useEffect } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { todayLocal } from '../../lib/dates.js'
import { todayDhaka } from '../../lib/datePick.js'
import {
  ACTIVITY_KINDS, DESCRIPTION_LABEL, QUICK_DATES, quickDate, validateActivity, defaultFollowUpTitle,
} from '../../lib/leadActivity.js'
import { DateField } from '../ui/DateField.jsx'
import { TimeField } from '../ui/TimeField.jsx'
import { useConfirm } from '../../hooks/useConfirm.js'
import { Select } from '../ui/Select.jsx'
import { PillRadio } from '../clients/FormParts.jsx'
import { OfferFormFields } from './OfferFormFields.jsx'
import {
  reviseFormFrom, validateReviseForm, draftFromForm, revisePayload, offerPriceDiffers, EMPTY_OFFER_TEXT, versionName, offerSummaryText, nextVersionNumber,
} from '../../lib/leadOffer.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'

const field = 'input-base min-h-11'
const PLACEHOLDER = {
  Call:    'What was said on the call…',
  Email:   'What was sent in the email…',
  Meeting: 'What happened in the meeting…',
  Note:    'Write a note…',
}
const nowLocal = () => { const d = new Date(); return { day: todayLocal(), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` } }
const Req = () => <span className="text-[#B42318]"> *</span>

// offerLead / offerVersions (lead page only, step117a2): an Email can carry an offer. offerVersions = the lead's versions, newest first
// (a lead with no offer: an empty list, and then only "Record a new version" is offered).
/** "v1" / "v1 and v2" / "v1, v2 and v3" (the versions a new one keeps). */
const keptText = (vs) => { const n = vs.slice().sort((a, b) => a.version - b.version).map(versionName); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` }

export function AddActivityDialog({
  onClose, onSave, canFollowUp = true, initialKind = 'Call', offerLead = null, offerVersions = [],
  recordType = 'Lead', recordName = '', followUpOnly = false,
}) {
  const ask = useConfirm()
  const followToday = todayDhaka()      // follow-up dates count from Dhaka's today, the same as the date picker's Today
  const start = useRef(nowLocal()).current
  const [kind, setKind]               = useState(ACTIVITY_KINDS.includes(initialKind) ? initialKind : 'Call')
  const [date, setDate]               = useState(start.day)
  const [time, setTime]               = useState(start.time)
  const [subject, setSubject]         = useState('')
  const [description, setDescription] = useState('')
  const [fuOn, setFuOn]               = useState(followUpOnly)
  const [fuDate, setFuDate]           = useState(followUpOnly ? quickDate('tomorrow', followToday) : '')
  const [tried, setTried]             = useState(false)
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
  const followOn = canFollowUp && fuOn
  const defaultTitle = defaultFollowUpTitle(recordName)
  const [fuTitle, setFuTitle]         = useState(defaultTitle)   // shown filled in, as in the design; emptied → the default again

  useFocusTrap(true)
  useEffect(() => { descRef.current?.focus() }, [])

  const errors = followUpOnly
    ? (followOn && !fuDate ? { followUpDate: 'Choose the due date.' } : {})
    : validateActivity({ kind, subject, description, date, time, followUpOn: fuOn, followUpDate: fuDate, canFollowUp }, nowLocal())

  const dirty = Boolean(subject.trim() || description.trim() || (fuOn && !followUpOnly) || (fuTitle.trim() && fuTitle.trim() !== defaultTitle)
    || (withOffer && (offerMode === 'new' ? JSON.stringify(offerForm) !== offerStart.current : true)))

  const requestClose = async () => {
    if (pending) return
    if (dirty && !(await ask({ ...UNSAVED_CHANGES, body: 'The activity you started is not saved.' }))) return
    onClose()
  }

  const submit = async (e) => {
    e?.preventDefault?.()
    if (pending) return
    setTried(true)
    if (Object.keys(errors).length) return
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
        kind, date: kind === 'Note' ? start.day : date, time: kind === 'Note' ? '' : time,
        subject: kind === 'Email' ? subject.trim() : '', description: description.trim(),
        followUpDate: followOn ? fuDate : '', followUpTitle: followOn ? (fuTitle.trim() || defaultTitle) : '',
        offer, followUpOnly,
      })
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
  const err = (k) => (tried && errors[k] ? <FormError>{errors[k]}</FormError> : null)

  return (
    <Modal
      open sheet
      onClose={requestClose}
      title={followUpOnly ? 'Set follow-up' : 'Add activity'}
      size="member"
      footer={
        <>
          <button type="button" onClick={requestClose} className="btn-secondary min-h-11" disabled={pending}>Cancel</button>
          <button type="submit" form="add-activity-form" className="btn-primary min-h-11 px-[18px]" disabled={pending}>
            {pending ? 'Saving…' : followUpOnly ? 'Save follow-up' : 'Save to History'}
          </button>
        </>
      }
    >
      <form id="add-activity-form" noValidate onSubmit={submit} onKeyDown={onKeyDown}
            className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-[18px]">
            {recordName && (
              <div className="flex items-center gap-2 -mt-1">
                <span className="px-2.5 py-[3px] rounded-full text-xs font-semibold bg-[#E3F3F0] text-[#0B6556] whitespace-nowrap">{recordType}</span>
                <span className="text-[13.5px] text-gray-700">{recordName}</span>
              </div>
            )}

            {!followUpOnly && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px] font-semibold" id="aa-type">Type</p>
                <div role="group" aria-labelledby="aa-type" className="flex w-full rounded-lg border border-gray-300 bg-white overflow-hidden text-[13.5px] font-semibold">
                  {ACTIVITY_KINDS.map((k) => (
                    <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setTried(false) }}
                            className={`min-h-11 px-[18px] transition-colors duration-120 ${kind === k ? 'bg-[#E3F3F0] text-[#0B6556]' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>{k}</button>
                  ))}
                </div>
              </div>
            )}

            {!followUpOnly && kind === 'Email' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold" htmlFor="aa-subject">Subject<Req /></label>
                <input id="aa-subject" className={field} value={subject} onChange={(e) => setSubject(e.target.value)}
                       placeholder="Subject of the email" aria-invalid={tried && Boolean(errors.subject)} />
                {err('subject')}
              </div>
            )}

            {!followUpOnly && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-semibold" htmlFor="aa-desc">{DESCRIPTION_LABEL[kind]}<Req /></label>
                <textarea id="aa-desc" ref={descRef} rows={3} className={`${field} min-h-24 resize-none`}
                          placeholder={PLACEHOLDER[kind]} value={description} aria-invalid={tried && Boolean(errors.description)}
                          onChange={(e) => setDescription(e.target.value)} />
                {err('description')}
              </div>
            )}

            {!followUpOnly && offerLead && kind === 'Email' && (
              <div className="rounded-xl border border-gray-200 bg-[#FAFBFC] p-4 flex flex-col gap-3.5" data-testid="email-offer">
                <label className="flex justify-between items-center gap-3 cursor-pointer" htmlFor="aa-offer">
                  <span className="min-w-0">
                    <span className="block font-bold text-[14.5px]">Offer in this email</span>
                    <span className="block text-ds-12.5 text-gray-500">Optional. Link a version or record a new one.</span>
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


            {!followUpOnly && kind !== 'Note' && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px] font-semibold" id="aa-when">When</p>
                <div role="group" aria-labelledby="aa-when" className="flex gap-2.5 flex-wrap">
                  <DateField id="aa-date" aria-label="Date" className={`${field} w-auto min-w-[11rem]`} value={date}
                             max={start.day} onChange={(e) => setDate(e.target.value || start.day)} />
                  <TimeField id="aa-time" hideZone className={`${field} w-auto`} value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                {err('when')}
                {kind === 'Meeting' && <p className="text-ds-12.5 text-gray-500">To plan a future meeting use New meeting on the {recordType.toLowerCase()} page.</p>}
              </div>
            )}

            {canFollowUp && (
              <div className="rounded-xl border border-gray-200 bg-[#FAFBFC] p-4 flex flex-col gap-3.5" data-testid="followup-block">
                {followUpOnly ? (
                  <p className="font-bold text-[14.5px]">Follow up</p>
                ) : (
                  <label className="flex justify-between items-center gap-3 cursor-pointer" htmlFor="aa-fu-switch">
                    <span className="min-w-0">
                      <span className="block font-bold text-[14.5px]">Set a follow-up</span>
                      <span className="block text-ds-12.5 text-gray-500">Creates a task for this {recordType.toLowerCase()}.</span>
                    </span>
                    <span className="relative flex-none w-[42px] h-6">
                      <input id="aa-fu-switch" type="checkbox" role="switch" className="peer absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer m-0"
                             checked={fuOn} onChange={(e) => { setFuOn(e.target.checked); if (e.target.checked && !fuDate) setFuDate(quickDate('tomorrow', followToday)) }} />
                      <span className="absolute inset-0 rounded-xl bg-gray-300 peer-checked:bg-teal-600 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600/40 transition-colors" aria-hidden="true" />
                      <span className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white transition-all ${fuOn ? 'right-[3px]' : 'left-[3px]'}`} aria-hidden="true" />
                    </span>
                  </label>
                )}
                {fuOn && (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[13px] font-semibold" id="aa-fu">Follow up on</p>
                      <div role="group" aria-labelledby="aa-fu" className="flex flex-wrap gap-2">
                        {QUICK_DATES.map((q) => {
                          const v = quickDate(q.key, followToday)
                          const on = q.days !== null ? fuDate === v : Boolean(fuDate) && !QUICK_DATES.some((o) => o.days !== null && quickDate(o.key, followToday) === fuDate)
                          return (
                            <button key={q.key} type="button" aria-pressed={on}
                              onClick={() => { if (q.days === null) document.getElementById('aa-fu-date')?.focus(); else setFuDate(v) }}
                              className={`min-h-9 px-3.5 rounded-full border text-[13px] font-semibold transition-colors duration-120
                                ${on ? 'bg-[#E3F3F0] border-teal-600 text-[#0B6556]' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
                              {q.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold" htmlFor="aa-fu-date">Due date</label>
                      <DateField id="aa-fu-date" className={`${field} w-full`} min={followToday} value={fuDate} onChange={(e) => setFuDate(e.target.value)} />
                      {err('followUpDate')}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[13px] font-semibold" htmlFor="aa-fu-title">Task title<span className="font-normal text-gray-500"> optional</span></label>
                      <input id="aa-fu-title" className={field} value={fuTitle} onChange={(e) => setFuTitle(e.target.value)} />
                    </div>
                  </>
                )}
              </div>
            )}

            <FormError>{error}</FormError>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default AddActivityDialog
