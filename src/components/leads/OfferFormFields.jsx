// ─── OfferFormFields (step117a2) ──────────────────────────────────────────────
// The fields of the Revise / Record offer form: one-time cost, recurring fee (monthly or yearly), Flat price / Per employee,
// covers-up-to headcount, Billing, the live "Compared with vN" line, and the optional note. Used by ReviseOfferDialog and by
// the "Offer in this email" part of Add activity, so both follow the same fields and rules (validateReviseForm, EMPTY_OFFER).
// `showSent`: the Sent date field (the email dialog hides it: the activity date becomes the sent date).
import React from 'react'
import { FormField, SelectControl } from '../ui/FormKit.jsx'
import { PillRadio } from '../clients/FormParts.jsx'
import { MoneyInput } from '../ui/MoneyInput.jsx'
import { DateField } from '../ui/DateField.jsx'
import { draftFromForm, compareText, versionName } from '../../lib/leadOffer.js'

const digits = (v) => v.replace(/[^\d]/g, '')
const money = (v) => v.replace(/[^\d.]/g, '')

export function OfferFormFields({ form, setForm, errors, tried, current, showSent = true, variant = 'dialog' }) {
  const per = form.pricingMode === 'per_employee'
  const draft = draftFromForm(form)
  const compare = current ? compareText(draft, current) : ''
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  if (variant === 'email' && !per) {
    // add-activity-offer.html: the compact fields inside "Offer in this email" (flat price; a per-employee version keeps the full form).
    const yearly = form.recurringType === 'amc'
    return (
      <>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="One-time price" error={errors.oneTime} submitTried={tried}>
            <MoneyInput id="ro-onetime" className="input-base tabular-nums" value={form.oneTime}
                   onChange={(e) => setForm((f) => ({ ...f, oneTime: money(e.target.value) }))} />
          </FormField>
          <FormField label={yearly ? 'Yearly price' : 'Monthly price'} error={errors.recurringAmount} submitTried={tried}>
            <MoneyInput id="ro-recurring" className="input-base tabular-nums" value={form.recurringAmount}
                   onChange={(e) => setForm((f) => ({ ...f, recurringAmount: money(e.target.value) }))} />
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Recurring fee">
            <SelectControl value={form.recurringType} onChange={set('recurringType')} aria-label="Recurring fee">
              <option value="mmc">Per month</option>
              <option value="amc">Per year</option>
            </SelectControl>
          </FormField>
          <FormField label={<>Covers up to<span className="font-normal text-gray-500"> employees</span></>} error={errors.coversUpTo} submitTried={tried}>
            <input id="ro-covers" className="input-base tabular-nums" inputMode="numeric" value={form.coversUpTo}
                   onChange={(e) => setForm((f) => ({ ...f, coversUpTo: digits(e.target.value) }))} />
          </FormField>
        </div>
        <FormField label={<>What changed<span className="font-normal text-gray-500"> (optional)</span></>}>
          <textarea id="ro-note" className="input-base min-h-[60px] resize-none" rows={2} value={form.changeNote} onChange={set('changeNote')} />
        </FormField>
      </>
    )
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <FormField label={<>One-time cost<span className="font-normal text-gray-500"> OTC</span></>} error={errors.oneTime} submitTried={tried}>
          <MoneyInput id="ro-onetime" className="input-base tabular-nums" value={form.oneTime}
                 onChange={(e) => setForm((f) => ({ ...f, oneTime: money(e.target.value) }))} />
        </FormField>
        {per ? (
          <FormField label="Rate per employee" error={errors.ratePerEmployee} submitTried={tried}>
            <MoneyInput id="ro-rate" className="input-base tabular-nums" value={form.ratePerEmployee}
                   onChange={(e) => setForm((f) => ({ ...f, ratePerEmployee: money(e.target.value) }))} />
          </FormField>
        ) : (
          <FormField label={form.recurringType === 'amc'
            ? <>Annual maintenance<span className="font-normal text-gray-500"> AMC</span></>
            : <>Monthly maintenance<span className="font-normal text-gray-500"> MMC</span></>} error={errors.recurringAmount} submitTried={tried}>
            <MoneyInput id="ro-recurring" className="input-base tabular-nums" value={form.recurringAmount}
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
        <FormField label={per ? 'Headcount' : 'Covers up to (headcount)'} error={errors.coversUpTo} submitTried={tried}>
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
        <textarea id="ro-note" className="input-base min-h-[70px] resize-none" rows={2} value={form.changeNote} onChange={set('changeNote')}
                  placeholder="e.g. Discount agreed after the negotiation call" />
      </FormField>
    </>
  )
}

export default OfferFormFields
