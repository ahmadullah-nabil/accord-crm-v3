// ─── TermsModal (step109) ────────────────────────────────────────────────────
// Add terms (client without any) or Edit terms. Same form + calculator as the
// convert dialog. Saving calls save_client_terms: new active version, history row,
// open price-review reminders replaced (completed ones stay).
import React, { useMemo, useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormSection, FormField, FormError, BlockedHint } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { TermsFormFields } from './TermsFormFields.jsx'
import { useSaveClientTerms } from '../../hooks/useCommercialTerms.js'
import { todayLocal } from '../../lib/dates.js'
import { calculate, buildReminders } from '../../lib/commercialTerms.js'

const s = (v) => (v === null || v === undefined ? '' : String(v))

/** Form values from stored terms, or (no terms yet) from what the client row knows. */
export function formFromTerms(terms, client, today) {
  if (terms) {
    return {
      recurringType: terms.recurringType, headcount: s(terms.headcount),
      tiers: terms.tiers.map((t) => ({ up_to: s(t.up_to), price: s(t.price) })),
      otcAmount: s(terms.otcAmount), startDate: terms.startDate, lockMonths: s(terms.lockMonths),
      increasePercent: s(terms.increasePercent), billingFrequencyMonths: terms.billingFrequencyMonths,
      paymentDueDays: s(terms.paymentDueDays), advancePercent: s(terms.advancePercent), paymentNote: terms.paymentNote,
    }
  }
  const fee = Number(client?.fixedFee) || 0
  const hc = Number(client?.headcount) || ''
  return {
    recurringType: 'mmc', headcount: s(hc), tiers: [{ up_to: s(hc || 50), price: s(fee) }],
    otcAmount: s(Number(client?.otc) || 0), startDate: today, lockMonths: '24', increasePercent: '',
    billingFrequencyMonths: 1, paymentDueDays: '7', advancePercent: '', paymentNote: '',
  }
}

export function TermsModal({ open, client, terms, onClose }) {
  const save = useSaveClientTerms()
  const today = todayLocal()
  const [form, setForm] = useState(() => formFromTerms(terms, client, today))
  const [error, setError] = useState('')
  const calc = useMemo(() => calculate(form), [form])
  const blocked = !calc.ok ? (calc.warning || calc.errors[0] || 'Check the terms.') : ''

  const submit = (e) => {
    e?.preventDefault()
    if (blocked || save.isPending) return
    setError('')
    save.mutate({
      clientId: client.id, form,
      reminders: buildReminders({ clientName: client.name || 'Client', increasePercent: form.increasePercent, reviewDate: calc.reviewDate, today }),
    }, {
      onSuccess: () => onClose?.(),
      onError: (err) => setError(err?.message ?? 'Could not save the terms.'),
    })
  }

  return (
    <Modal open={open} onClose={save.isPending ? undefined : onClose} size="lg"
      title={terms ? 'Edit commercial terms' : 'Add commercial terms'} subtitle={client?.name}
      footer={<>
        <button type="button" className="btn-secondary mr-auto" onClick={onClose} disabled={save.isPending}>Cancel</button>
        <BlockedHint reason={blocked} />
        <button type="submit" form="terms-form" className="btn-primary" disabled={Boolean(blocked) || save.isPending} title={blocked || undefined}>
          {save.isPending ? 'Saving…' : 'Save terms'}
        </button>
      </>}>
      <form id="terms-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {error && <div className="mb-3"><FormError>{error}</FormError></div>}
          {terms && (
            <p className="mb-3 text-xs text-gray-500">Saving replaces the current terms (the old version is kept in the history) and recreates the open price-review reminders.</p>
          )}
          <FormSection label="Start" first>
            <FormField label="Start date" required>
              <DateField value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            </FormField>
          </FormSection>
          <TermsFormFields form={form} setForm={setForm} calc={calc} hideStartDate />
        </ModalBody>
      </form>
    </Modal>
  )
}

export default TermsModal
