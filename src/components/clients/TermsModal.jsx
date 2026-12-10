// ─── TermsModal (step109, reworked step114, redrawn step115b Batch 4) ──────────────────────────────────
// Add terms (client without any) or Edit terms: the 1180px dialog of design-reference/terms-dialog.html, the cards on the
// left and "Totals (BDT)" on the right. Same form + VAT calculator as the New client page. The contract start, term and end
// come from the CLIENT (single source) and are not edited here ("Edit client" changes them). Saving calls save_client_terms:
// new active version, history line, open price-review / renewal reminders replaced (completed ones stay). Unchanged.
//
// TermsDialogView is the dialog itself, also used by the convert flow (ConvertToClientDialog), where saving converts.
import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { TermsCards, TotalsCard } from './TermsFormFields.jsx'
import { useSaveClientTerms } from '../../hooks/useCommercialTerms.js'
import { todayLocal } from '../../lib/dates.js'
import { computeTerms, buildTermsReminders, contractEndDate, formatDate } from '../../lib/commercialTerms.js'
import { useUpdateClient } from '../../hooks/useClients.js'
import { emptyTermsForm, termsFormFromTerms, termsCalcInput, termsFormProblems } from '../../lib/termsForm.js'
import { termsFieldErrors } from '../../lib/termsFieldErrors.js'

const s = (v) => (v === null || v === undefined ? '' : String(v))

/** Form values from stored terms, or (no terms yet) from what the client row knows. */
export function formFromTerms(terms, client) {
  if (terms) return termsFormFromTerms(terms)
  const fee = Number(client?.fixedFee) || 0
  const hc = Number(client?.headcount) || ''
  return { ...emptyTermsForm(), headcount: s(hc), tiers: [{ up_to: s(hc || ''), price: s(fee || '') }], otcAmount: s(Number(client?.otc) || 0) }
}

export function TermsDialogView({
  open, title, subtitle, form, setForm, calc, contract, termMessages = [], preBlock = '',
  pending = false, error = '', submitLabel = 'Save terms', onCancel, onSubmit, children,
}) {
  const [tried, setTried] = useState(false)
  const { byField, general } = termsFieldErrors(termMessages)
  const blocked = preBlock || termMessages[0] || ''
  const submit = (e) => {
    e?.preventDefault()
    if (pending) return
    if (blocked) { setTried(true); return }
    onSubmit()
  }
  return (
    <Modal open={open} onClose={pending ? undefined : onCancel} size="xl" title={title} subtitle={subtitle}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={pending}>Cancel</button>
        <button type="submit" form="terms-form" className="btn-primary px-[18px]" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </>}>
      <form id="terms-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {error && <div className="mb-3"><FormError>{error}</FormError></div>}
          {preBlock && tried && <div className="mb-3"><FormError>{preBlock}</FormError></div>}
          {children}
          <div className="grid grid-cols-[1.5fr_1fr] gap-5 items-start">
            <div className="flex flex-col gap-4"><TermsCards form={form} setForm={setForm} errors={byField} submitTried={tried} /></div>
            <div className="flex flex-col gap-4">
              <TotalsCard calc={calc} contract={contract} form={form} />
              {tried && general.length > 0 && <FormError>{general[0]}</FormError>}
            </div>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

/**
 * `renewal` (step117b, "Record renewal"): { start } the new period's first day (the day after the contract ended). The same terms flow,
 * prefilled from the last terms; the contract dates are the NEW period (start, the term, start + term - 1 day). On save the client's own
 * contract dates move to the new period as well, so the list, the header and the reminders all read the same dates.
 */
export function TermsModal({ open, client, terms, onClose, renewal = null }) {
  const save = useSaveClientTerms()
  const updateClient = useUpdateClient()
  const navigate = useNavigate()
  const today = todayLocal()
  // A renewal does not repeat the one-time charge of the first contract.
  const [form, setForm] = useState(() => (renewal ? { ...formFromTerms(terms, client), otcAmount: '0', otcWaived: false, otcPlanOn: false } : formFromTerms(terms, client)))
  const [error, setError] = useState('')
  // Single source: the client's dates. An older client without them falls back to the terms' own start.
  const renewMonths = renewal ? (Number(form.lockMonths) || terms?.lockMonths || client?.termMonths || null) : null
  const contract = renewal
    ? { startDate: renewal.start, termMonths: renewMonths, endDate: renewMonths ? (contractEndDate(renewal.start, renewMonths) || '') : '' }
    : {
      startDate: client?.contractStartDate || terms?.startDate || '',
      termMonths: client?.termMonths ?? null,
      endDate: client?.contractEndDate || '',
    }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, contract.startDate, contract.termMonths, today])
  const missingContract = !contract.startDate || !contract.termMonths
  const termMessages = [...calc.errors, ...termsFormProblems(form), ...(!calc.ok && calc.warnings[0] ? [calc.warnings[0]] : [])]

  const submit = () => {
    setError('')
    save.mutate({
      clientId: client.id, form, contract,
      reminders: buildTermsReminders({
        clientName: client.name || 'Client', startDate: contract.startDate, lockMonths: form.lockMonths,
        increasePercent: form.increasePercent, toBeAgreed: form.priceStepToBeAgreed, contractEnd: contract.endDate, today,
      }),
    }, {
      onSuccess: () => {
        if (renewal && contract.endDate) {
          // Best effort: the terms are saved either way, and the app reads the later of the two contract ends.
          updateClient.mutate({ id: client.id, contractStartDate: contract.startDate, contractEndDate: contract.endDate, termMonths: contract.termMonths })
        }
        onClose?.()
      },
      onError: (err) => setError(err?.message ?? 'Could not save the terms.'),
    })
  }

  return (
    <TermsDialogView open={open} title={renewal ? `Record renewal: ${client?.name ?? ''}` : `Commercial terms: ${client?.name ?? ''}`}
      subtitle={renewal ? `New period starts ${formatDate(renewal.start)}. Check the price and terms, then save to record the renewal.` : undefined}
      submitLabel={renewal ? 'Record renewal' : 'Save terms'}
      form={form} setForm={setForm} calc={calc} contract={contract} termMessages={termMessages}
      preBlock={missingContract ? 'Set the contract start date and term on the client first (Edit client).' : ''}
      pending={save.isPending} error={error} onCancel={onClose} onSubmit={submit}>
      {missingContract && (
        <button type="button" className="mb-3 text-[13px] font-semibold text-teal-700 underline"
                onClick={() => { onClose?.(); navigate(`/clients/${client.id}/edit`) }}>
          Edit the dates and term on the client
        </button>
      )}
    </TermsDialogView>
  )
}

export default TermsModal
