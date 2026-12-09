// ─── ConvertToClientDialog (step109, reworked step114) ───────────────────────
// Lead → Client with commercial terms. Confirm runs ONE database function
// (convert_lead_to_client): client + terms + contacts + commitments + lead Onboarded +
// History entry + reminders, all or nothing. Prefilled from the lead; required fields
// are enforced here (company, assigned manager, signing date, contract start, term, end,
// modules, headcount, pricing). Then the shared refresh and open the client.
import React, { useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, BlockedHint } from '../ui/FormKit.jsx'
import { TermsFormFields } from './TermsFormFields.jsx'
import { ClientCoreFields } from './ClientCoreFields.jsx'
import { ClientDraftLists } from './ClientDraftLists.jsx'
import { useConvertWithTerms } from '../../hooks/useCommercialTerms.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { todayLocal } from '../../lib/dates.js'
import { computeTerms, buildTermsReminders, conversionGuard, taka } from '../../lib/commercialTerms.js'
import { termsFormFromLead, termsCalcInput, termsFormProblems } from '../../lib/termsForm.js'
import { coreFromLead, coreProblems, coreRpc, termMonthsOf } from '../../lib/clientCore.js'

export function ConvertToClientDialog({ open, lead, existingClient, onClose }) {
  const navigate = useNavigate()
  const convert = useConvertWithTerms()
  const { splitModules } = useOrgModules()
  const today = todayLocal()

  const [core, setCore] = useState(() => coreFromLead(lead, splitModules))
  const [form, setForm] = useState(() => termsFormFromLead(lead))
  const [contacts, setContacts] = useState([])
  const [commitments, setCommitments] = useState([])
  const [error, setError] = useState('')
  const [lostConfirmed, setLostConfirmed] = useState(false)

  const guard = conversionGuard(lead, existingClient)
  const contract = { startDate: core.startDate, termMonths: termMonthsOf(core), endDate: core.endDate }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, core.startDate, core.termChoice, core.termCustom, today])
  const coreErrors = coreProblems(core)
  const blocked = !guard.allowed ? guard.reason
    : guard.needsConfirm && !lostConfirmed ? 'Confirm below to convert a Cancelled / Lost lead.'
    : Object.values(coreErrors)[0]
    || (calc.errors[0] || termsFormProblems(form)[0] || (!calc.ok ? calc.warnings[0] : '')) || ''

  const submit = (e) => {
    e?.preventDefault()
    if (blocked || convert.isPending) return
    setError('')
    const name = core.name.trim()
    convert.mutate({
      lead, form, contract,
      client: coreRpc(core, {
        contacts: contacts.filter((c) => c.name.trim()),
        commitments: commitments.filter((c) => c.text.trim()).map((c) => ({ text: c.text, due_date: c.due_date || null })),
      }),
      reminders: buildTermsReminders({
        clientName: name, startDate: core.startDate, lockMonths: form.lockMonths, increasePercent: form.increasePercent,
        toBeAgreed: form.priceStepToBeAgreed, contractEnd: core.endDate, today,
      }),
      historyText: `Converted to client. Headcount ${form.headcount}; ${form.pricingMode === 'per_employee' ? `rate ${form.ratePerEmployee} per employee` : `recurring ${taka(calc.selectedPrice)}`} (${form.recurringType.toUpperCase()}); `
        + `contract ${core.startDate} to ${core.endDate} (${termMonthsOf(core)} months); whole term ${calc.term.gross.toLocaleString('en-BD')} With VAT.`,
      force: lostConfirmed,
    }, {
      onSuccess: (res) => {
        const id = res?.client_id
        if (typeof id !== 'string' || !id) { setError('The conversion did not return a client. Check the lead and the Clients list before trying again.'); return }
        onClose?.(); navigate(`/clients/${id}`)
      },
      onError: (err) => setError(err?.message ?? 'Could not convert the lead. Nothing was saved.'),
    })
  }

  return (
    <Modal open={open} onClose={convert.isPending ? undefined : onClose} title="Convert to client" size="lg"
      subtitle={lead?.company || lead?.name}
      footer={<>
        <button type="button" className="btn-secondary mr-auto" onClick={onClose} disabled={convert.isPending}>Cancel</button>
        <BlockedHint reason={blocked} />
        <button type="submit" form="convert-form" className="btn-primary" disabled={Boolean(blocked) || convert.isPending}
                title={blocked || undefined}>
          {convert.isPending ? 'Converting…' : 'Confirm and convert'}
        </button>
      </>}>
      <form id="convert-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {error && <div className="mb-3"><FormError>{error}</FormError></div>}
          {!guard.allowed && (
            <p className="mb-3 text-sm text-amber-700 bg-amber-50 rounded-md px-3 py-2">
              {guard.reason}{' '}
              {guard.existingClientId && <Link to={`/clients/${guard.existingClientId}`} className="underline" onClick={onClose}>Open the client</Link>}
            </p>
          )}
          {guard.needsConfirm && (
            <label className="mb-3 flex items-start gap-2 text-sm text-amber-800 bg-amber-50 rounded-md px-3 py-2">
              <input type="checkbox" className="mt-1" checked={lostConfirmed} onChange={(e) => setLostConfirmed(e.target.checked)} />
              <span>{guard.reason}</span>
            </label>
          )}
          <ClientCoreFields core={core} setCore={setCore} errors={coreErrors} />
          <TermsFormFields form={form} setForm={setForm} calc={calc} contract={contract} />
          <ClientDraftLists contacts={contacts} setContacts={setContacts} commitments={commitments} setCommitments={setCommitments} />
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ConvertToClientDialog
