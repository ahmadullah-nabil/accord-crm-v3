// ─── ReviseOfferDialog (step117a) ─────────────────────────────────────────────
// design-reference/lead-offer.html, right side: "Revise offer". It creates the NEXT version (it never edits one). One-time cost,
// the recurring fee (monthly or yearly: the Billing box), Flat price / Per employee, "Covers up to (headcount)", the sent date and
// an optional note. The billing start offset is not shown: the database carries it forward from the previous version.
// "Compared with vN" updates as you type. Saving calls revise_lead_offer (version + lead columns + History line, one transaction).
import React, { useMemo, useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { OfferFormFields } from './OfferFormFields.jsx'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useReviseLeadOffer } from '../../hooks/useLeadOffers.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'
import {
  reviseFormFrom, validateReviseForm, draftFromForm, revisePayload, nextVersionNumber, currentVersion,
  EMPTY_OFFER_TEXT, offerPriceDiffers,
} from '../../lib/leadOffer.js'

export function ReviseOfferDialog({ open, lead, versions, onClose }) {
  const ask = useConfirm()
  const revise = useReviseLeadOffer()
  const current = currentVersion(versions, lead)
  const n = nextVersionNumber(versions, lead)
  const start = useMemo(() => reviseFormFrom(current, lead), [current, lead])
  const [form, setForm] = useState(start)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')

  const errors = validateReviseForm(form)
  const draft = draftFromForm(form)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  // Nothing that prices the offer changed (billing start is carried forward, so it never differs here).
  const priceSame = current && !offerPriceDiffers({ ...draft, billingStartOffsetMonths: current.billingStartOffsetMonths },
    { ...current, billingStartOffsetMonths: current.billingStartOffsetMonths })
  // Only the sent date and / or the note: the database updates the current version, it does NOT make a new one.
  const metaOnly = priceSame && Boolean(form.sentDate || form.changeNote.trim())
  const unchanged = priceSame && !metaOnly
  const first = !current

  const close = async () => {
    if (revise.isPending) return
    if (dirty && !(await ask({ ...UNSAVED_CHANGES, body: 'The new version you started is not saved.' }))) return
    onClose()
  }

  const submit = (e) => {
    e?.preventDefault()
    if (revise.isPending) return
    setTried(true); setError('')
    if (Object.keys(errors).length) return
    if (unchanged) { setError('Nothing differs from the current version. Change a price, the headcount or the billing, or set the sent date.'); return }
    revise.mutate({ leadId: lead.id, offer: revisePayload(form) }, {
      onSuccess: () => onClose(),
      onError: (err) => setError(err?.code === 'EMPTY_OFFER' ? EMPTY_OFFER_TEXT : err?.code === 'NO_CHANGE' ? 'Nothing differs from the current version. Change a price, the headcount or the sent date.' : (err?.message ?? 'Could not save the version.')),
    })
  }

  return (
    <Modal open={open} onClose={close} size="form" title={first ? 'Record offer' : 'Revise offer'}
      footer={<>
        <button type="button" className="btn-secondary" onClick={close} disabled={revise.isPending}>Cancel</button>
        <button type="submit" form="revise-offer-form" className="btn-primary px-[18px]" disabled={revise.isPending}>
          {revise.isPending ? 'Saving…' : metaOnly ? `Update version ${current.version}` : `Save version ${n}`}
        </button>
      </>}>
      <form id="revise-offer-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-[18px]">
            {error && <FormError>{error}</FormError>}
            {tried && errors._empty && <FormError>{errors._empty}</FormError>}
            <div className="bg-gray-50 rounded-[10px] px-3.5 py-3 text-ds-13.5">
              {metaOnly
                ? <>Only the sent date or the note changed: this updates <b>version {current.version}</b>. No new version is made.</>
                : <>This creates <b>version {n}</b>.{current ? <> Version {current.version} stays in the history.</> : null}</>}
            </div>

            <OfferFormFields form={form} setForm={setForm} errors={errors} tried={tried} current={current} />
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ReviseOfferDialog
