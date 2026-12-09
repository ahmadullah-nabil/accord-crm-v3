// ─── TermsModal (step109, reworked step114) ──────────────────────────────────
// Add terms (client without any) or Edit terms. Same form + VAT calculator as the
// convert dialog. The contract start, term and end come from the CLIENT (single source)
// and are read-only here, with a link to edit them. Saving calls save_client_terms:
// new active version, history row, open price-review / renewal reminders replaced
// (completed ones stay).
import React, { useMemo, useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, BlockedHint } from '../ui/FormKit.jsx'
import { TermsFormFields } from './TermsFormFields.jsx'
import { useSaveClientTerms } from '../../hooks/useCommercialTerms.js'
import { useClientsStore } from '../../stores/clientsStore.js'
import { todayLocal } from '../../lib/dates.js'
import { computeTerms, buildTermsReminders } from '../../lib/commercialTerms.js'
import { emptyTermsForm, termsFormFromTerms, termsCalcInput, termsFormProblems } from '../../lib/termsForm.js'

const s = (v) => (v === null || v === undefined ? '' : String(v))

/** Form values from stored terms, or (no terms yet) from what the client row knows. */
export function formFromTerms(terms, client) {
  if (terms) return termsFormFromTerms(terms)
  const fee = Number(client?.fixedFee) || 0
  const hc = Number(client?.headcount) || ''
  return { ...emptyTermsForm(), headcount: s(hc), tiers: [{ up_to: s(hc || ''), price: s(fee || '') }], otcAmount: s(Number(client?.otc) || 0) }
}

export function TermsModal({ open, client, terms, onClose }) {
  const save = useSaveClientTerms()
  const openEdit = useClientsStore((x) => x.openEditModal)
  const today = todayLocal()
  const [form, setForm] = useState(() => formFromTerms(terms, client))
  const [error, setError] = useState('')
  // Single source: the client's dates. An older client without them falls back to the terms' own start.
  const contract = {
    startDate: client?.contractStartDate || terms?.startDate || '',
    termMonths: client?.termMonths ?? null,
    endDate: client?.contractEndDate || '',
  }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, contract.startDate, contract.termMonths, today])
  const missingContract = !contract.startDate || !contract.termMonths
  const blocked = missingContract ? 'Set the contract start date and term on the client first (Edit client).'
    : calc.errors[0] || termsFormProblems(form)[0] || (!calc.ok ? calc.warnings[0] : '') || ''

  const submit = (e) => {
    e?.preventDefault()
    if (blocked || save.isPending) return
    setError('')
    save.mutate({
      clientId: client.id, form, contract,
      reminders: buildTermsReminders({
        clientName: client.name || 'Client', startDate: contract.startDate, lockMonths: form.lockMonths,
        increasePercent: form.increasePercent, toBeAgreed: form.priceStepToBeAgreed, contractEnd: contract.endDate, today,
      }),
    }, {
      onSuccess: () => onClose?.(),
      onError: (err) => setError(err?.message ?? 'Could not save the terms.'),
    })
  }

  const note = (
    <button type="button" className="text-xs text-teal-700 hover:underline" onClick={() => { onClose?.(); openEdit(client.id) }}>
      Edit the dates and term on the client
    </button>
  )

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
            <p className="mb-3 text-xs text-gray-500">Saving replaces the current terms (the old version is kept in the history) and recreates the open price-review and renewal reminders.</p>
          )}
          <TermsFormFields form={form} setForm={setForm} calc={calc} contract={contract} contractNote={note} />
        </ModalBody>
      </form>
    </Modal>
  )
}

export default TermsModal
