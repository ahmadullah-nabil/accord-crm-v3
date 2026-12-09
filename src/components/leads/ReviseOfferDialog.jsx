// ─── ReviseOfferDialog (step117a) ─────────────────────────────────────────────
// design-reference/lead-offer.html, right side: "Revise offer". It creates the NEXT version (it never edits one). One-time cost,
// the recurring fee (monthly or yearly: the Billing box), Flat price / Per employee, "Covers up to (headcount)", the sent date and
// an optional note. The billing start offset is not shown: the database carries it forward from the previous version.
// "Compared with vN" updates as you type. Saving calls revise_lead_offer (version + lead columns + History line, one transaction).
import React, { useMemo, useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SelectControl } from '../ui/FormKit.jsx'
import { PillRadio } from '../clients/FormParts.jsx'
import { DateField } from '../ui/DateField.jsx'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useReviseLeadOffer } from '../../hooks/useLeadOffers.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'
import {
  reviseFormFrom, validateReviseForm, draftFromForm, revisePayload, compareText, nextVersionNumber, currentVersion,
  perEmployeeAmount, EMPTY_OFFER_TEXT, versionName, taka, offerPriceDiffers,
} from '../../lib/leadOffer.js'

const digits = (v) => v.replace(/[^\d]/g, '')
const money = (v) => v.replace(/[^\d.]/g, '')

export function ReviseOfferDialog({ open, lead, versions, onClose }) {
  const ask = useConfirm()
  const revise = useReviseLeadOffer()
  const current = currentVersion(versions, lead)
  const n = nextVersionNumber(versions, lead)
  const start = useMemo(() => reviseFormFrom(current, lead), [current, lead])
  const [form, setForm] = useState(start)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')

  const per = form.pricingMode === 'per_employee'
  const errors = validateReviseForm(form)
  const draft = draftFromForm(form)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  const compare = current ? compareText(draft, current) : ''
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const perAmount = perEmployeeAmount(form)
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

            <div className="grid grid-cols-2 gap-4">
              <FormField label={<>One-time cost<span className="font-normal text-gray-500"> OTC</span></>} error={errors.oneTime} submitTried={tried}>
                <input id="ro-onetime" className="input-base tabular-nums" inputMode="decimal" value={form.oneTime}
                       onChange={(e) => setForm((f) => ({ ...f, oneTime: money(e.target.value) }))} />
              </FormField>
              {per ? (
                <FormField label="Rate per employee" error={errors.ratePerEmployee} submitTried={tried}
                           hint={perAmount !== null ? `${form.recurringType === 'amc' ? 'Yearly' : 'Monthly'} = rate × headcount = ${taka(perAmount)}` : undefined}>
                  <input id="ro-rate" className="input-base tabular-nums" inputMode="decimal" value={form.ratePerEmployee}
                         onChange={(e) => setForm((f) => ({ ...f, ratePerEmployee: money(e.target.value) }))} />
                </FormField>
              ) : (
                <FormField label={form.recurringType === 'amc'
                  ? <>Annual maintenance<span className="font-normal text-gray-500"> AMC</span></>
                  : <>Monthly maintenance<span className="font-normal text-gray-500"> MMC</span></>} error={errors.recurringAmount} submitTried={tried}>
                  <input id="ro-recurring" className="input-base tabular-nums" inputMode="decimal" value={form.recurringAmount}
                         onChange={(e) => setForm((f) => ({ ...f, recurringAmount: money(e.target.value) }))} />
                </FormField>
              )}
            </div>

            <div>
              <label className="label-base">Pricing</label>
              <PillRadio label="Pricing" value={form.pricingMode} onChange={(v) => setForm((f) => ({ ...f, pricingMode: v || f.pricingMode }))}
                         options={[['flat_tier', 'Flat price'], ['per_employee', 'Per employee']]} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label={per ? 'Headcount' : 'Covers up to (headcount)'} error={errors.coversUpTo} submitTried={tried}
                         hint={!per && draft.recurringAmount > 0 && Number(form.coversUpTo) > 0
                           ? `Per employee: ${taka((form.recurringType === 'amc' ? draft.recurringAmount / 12 : draft.recurringAmount) / Number(form.coversUpTo))}` : undefined}>
                <input id="ro-covers" className="input-base tabular-nums" inputMode="numeric" value={form.coversUpTo}
                       onChange={(e) => setForm((f) => ({ ...f, coversUpTo: digits(e.target.value) }))} />
              </FormField>
              <FormField label="Billing">
                <SelectControl value={form.recurringType} onChange={set('recurringType')} aria-label="Billing">
                  <option value="mmc">Monthly</option>
                  <option value="amc">Yearly</option>
                </SelectControl>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label="Sent date">
                <DateField id="ro-sent" className="input-base" value={form.sentDate} onChange={set('sentDate')} />
              </FormField>
              <div>
                <div className="label-base">{current ? `Compared with ${versionName(current)}` : ' '}</div>
                <div className="min-h-[44px] flex items-center font-semibold text-[#1B6E3C]" data-testid="compare">{compare || (current ? 'No price change yet' : '')}</div>
              </div>
            </div>

            <FormField label={<>What changed<span className="font-normal text-gray-500"> optional</span></>}>
              <textarea id="ro-note" className="input-base min-h-[70px]" rows={3} value={form.changeNote} onChange={set('changeNote')}
                        placeholder="e.g. Discount agreed after the negotiation call" />
            </FormField>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ReviseOfferDialog
