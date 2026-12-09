// ─── ConvertToClientDialog (step109, reworked step114, redrawn step115b Batch 4) ──────────────────────────
// Lead → Client with commercial terms, in the two steps of the design:
//   1. design-reference/convert-dialog.html: what carries over (company, industry, address, contact, modules, headcount, offer,
//      assigned manager) and the few things to ask: assigned manager, headcount, signing date, contract start, term, contract end.
//   2. design-reference/terms-dialog.html: the commercial terms with the offer already filled in. Saving there runs ONE database
//      function (convert_lead_to_client): client + terms + lead Onboarded + History entry + reminders, all or nothing.
//      (Contacts and commitments are added on the client page; the design draws no place for them here.)
// Required: company, assigned manager, signing date, contract start, term, end, modules, headcount, pricing. Nothing else changed:
// same guard (conversionGuard), same mutation, same payload, same refresh, then the client page opens.
import React, { useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, FormField } from '../ui/FormKit.jsx'
import { TermsDialogView } from './TermsModal.jsx'
import { Grid } from './FormParts.jsx'
import { ManagerField, SigningField, StartField, TermField, EndField, ModulesField } from './ClientCoreFields.jsx'
import { useConvertWithTerms } from '../../hooks/useCommercialTerms.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { useLeadOffers } from '../../hooks/useLeadOffers.js'
import { leadWithCurrentOffer } from '../../lib/leadOffer.js'
import { todayLocal } from '../../lib/dates.js'
import { computeTerms, buildTermsReminders, conversionGuard, taka } from '../../lib/commercialTerms.js'
import { termsFormFromLead, termsCalcInput, termsFormProblems } from '../../lib/termsForm.js'
import { termsFieldErrors } from '../../lib/termsFieldErrors.js'
import { coreFromLead, coreProblems, coreRpc, termMonthsOf } from '../../lib/clientCore.js'

/**
 * step117a: terms are pre-filled from the CURRENT offer version of the lead (leadWithCurrentOffer), not from the lead's own
 * columns. The versions are read first, so the form below starts from them. If they cannot be read, the columns (which the
 * database keeps in step with the current version) are used.
 */
export function ConvertToClientDialog(props) {
  const { open, lead } = props
  const offers = useLeadOffers(open ? lead?.id : null)
  if (!open) return null
  if (offers.isLoading) return null
  return <ConvertToClientDialogInner {...props} lead={leadWithCurrentOffer(lead, offers.data)} />
}

function ConvertToClientDialogInner({ open, lead, existingClient, onClose }) {
  const navigate = useNavigate()
  const convert = useConvertWithTerms()
  const { splitModules } = useOrgModules()
  const today = todayLocal()

  const [core, setCore] = useState(() => coreFromLead(lead, splitModules))
  const [form, setForm] = useState(() => termsFormFromLead(lead))
  const [step, setStep] = useState(1)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const [lostConfirmed, setLostConfirmed] = useState(false)

  const guard = conversionGuard(lead, existingClient)
  const contract = { startDate: core.startDate, termMonths: termMonthsOf(core), endDate: core.endDate }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, core.startDate, core.termChoice, core.termCustom, today])
  const coreErrors = coreProblems(core)
  const termMessages = [...calc.errors, ...termsFormProblems(form), ...(!calc.ok && calc.warnings[0] ? [calc.warnings[0]] : [])]
  const headcountError = termsFieldErrors(calc.errors).byField.headcount
  const guardBlock = !guard.allowed ? guard.reason
    : guard.needsConfirm && !lostConfirmed ? 'Confirm below to convert a Cancelled / Lost lead.' : ''
  const name = lead?.company || lead?.name || core.name

  const next = (e) => {
    e?.preventDefault()
    if (guardBlock || Object.keys(coreErrors).length || headcountError) { setTried(true); return }
    setError(''); setStep(2)
  }

  const submit = () => {
    if (guardBlock || convert.isPending) return
    setError('')
    const clientName = core.name.trim()
    convert.mutate({
      lead, form, contract,
      client: coreRpc(core, { contacts: [], commitments: [] }),
      reminders: buildTermsReminders({
        clientName, startDate: core.startDate, lockMonths: form.lockMonths, increasePercent: form.increasePercent,
        toBeAgreed: form.priceStepToBeAgreed, contractEnd: core.endDate, today,
      }),
      historyText: `Converted to client. Headcount ${form.headcount}; ${form.pricingMode === 'per_employee' ? `rate ${form.ratePerEmployee} per employee` : `recurring ${taka(calc.selectedPrice)}`} (${form.recurringType.toUpperCase()}); `
        + `contract ${core.startDate} to ${core.endDate} (${termMonthsOf(core)} months); whole term ${calc.term.gross.toLocaleString('en-BD')} With VAT.`,
      force: lostConfirmed,
    }, {
      onSuccess: (res) => {
        const id = res?.client_id
        if (typeof id !== 'string' || !id) { setStep(1); setError('The conversion did not return a client. Check the lead and the Clients list before trying again.'); return }
        onClose?.(); navigate(`/clients/${id}`)
      },
      onError: (err) => setError(err?.message ?? 'Could not convert the lead. Nothing was saved.'),
    })
  }

  if (step === 2) {
    return (
      <TermsDialogView open={open} title={`Commercial terms: ${core.name.trim() || name}`}
        subtitle="Saving writes a history line and refreshes the reminders for this client."
        form={form} setForm={setForm} calc={calc} contract={contract} termMessages={termMessages}
        pending={convert.isPending} error={error} submitLabel="Save terms and convert"
        onCancel={() => { setStep(1) }} onSubmit={submit} />
    )
  }

  return (
    <Modal open={open} onClose={convert.isPending ? undefined : onClose} title="Convert to client" size="lg"
      subtitle="This cannot be undone from the lead. You can delete the client to return the lead."
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" form="convert-form" className="btn-primary px-[18px]">Convert and set terms</button>
      </>}>
      <form id="convert-form" noValidate onSubmit={next} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-[18px]">
            {error && <FormError>{error}</FormError>}
            {!guard.allowed && (
              <p className="text-sm text-chip-amber bg-chip-amber-bg rounded-xl px-3 py-2">
                {guard.reason}{' '}
                {guard.existingClientId && <Link to={`/clients/${guard.existingClientId}`} className="underline" onClick={onClose}>Open the client</Link>}
              </p>
            )}
            {guard.needsConfirm && (
              <label className="flex items-start gap-2 text-sm text-chip-amber bg-chip-amber-bg rounded-xl px-3 py-2">
                <input type="checkbox" className="mt-1" checked={lostConfirmed} onChange={(e) => setLostConfirmed(e.target.checked)} />
                <span>{guard.reason}</span>
              </label>
            )}
            <div className="bg-gray-50 rounded-[10px] p-3.5 text-ds-13.5">
              <b>{name}</b> carries over: company, industry, address, contact, modules, headcount, offer and assigned manager. Nothing is typed twice.
            </div>

            {/* A lead can lack these; then they are asked here, next to the same field-side error. */}
            {coreErrors.name && (
              <FormField label="Company name" required error={coreErrors.name} submitTried={tried}>
                <input className="input-base" value={core.name} onChange={(e) => setCore((c) => ({ ...c, name: e.target.value }))} />
              </FormField>
            )}
            <Grid>
              <ManagerField core={core} setCore={setCore} error={coreErrors.manager} submitTried={tried} id="convert-manager" hint="" />
              <FormField label="Headcount" required error={headcountError} submitTried={tried}>
                <input className="input-base tabular-nums" inputMode="numeric" value={form.headcount}
                       onChange={(e) => setForm((f) => ({ ...f, headcount: e.target.value.replace(/[^\d]/g, '') }))} />
              </FormField>
            </Grid>
            <Grid cols={3}>
              <SigningField core={core} setCore={setCore} error={coreErrors.signingDate} submitTried={tried} />
              <StartField core={core} setCore={setCore} error={coreErrors.startDate} submitTried={tried} />
              <TermField core={core} setCore={setCore} error={coreErrors.term} submitTried={tried} hint={null} />
            </Grid>
            <EndField core={core} setCore={setCore} error={coreErrors.endDate} submitTried={tried} hint="" />
            {coreErrors.modules && <ModulesField core={core} setCore={setCore} error={coreErrors.modules} submitTried={tried} />}
            <div className="text-ds-12.5 text-gray-500">
              The commercial terms dialog opens next, with the offer already filled in. The lead leaves the Leads list and appears under Clients.
            </div>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ConvertToClientDialog
