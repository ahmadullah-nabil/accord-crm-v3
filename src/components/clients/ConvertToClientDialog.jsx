// ─── ConvertToClientDialog (step109) ─────────────────────────────────────────
// Lead → Client with commercial terms. Confirm runs ONE database function
// (convert_lead_to_client): client + terms + lead Onboarded + History entry +
// price-review reminders, all or nothing. Then the shared refresh and open the client.
import React, { useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormSection, FormRow, FormField, FormError, BlockedHint } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { TermsFormFields } from './TermsFormFields.jsx'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useConvertWithTerms } from '../../hooks/useCommercialTerms.js'
import { useAuthStore } from '../../stores/authStore.js'
import { todayLocal } from '../../lib/dates.js'
import {
  calculate, termsFromLead, clientFromLead, buildReminders, historySummary, conversionGuard,
} from '../../lib/commercialTerms.js'

export function ConvertToClientDialog({ open, lead, existingClient, onClose }) {
  const navigate = useNavigate()
  const convert = useConvertWithTerms()
  const { names } = useAssignableMembers()
  const user = useAuthStore((s) => s.user)
  const today = todayLocal()

  const [form, setForm] = useState(() => termsFromLead(lead, today))
  const [owner, setOwner] = useState(lead?.assignee || user?.name || '')
  const [name, setName] = useState(lead?.company || lead?.name || '')
  const [error, setError] = useState('')
  const [lostConfirmed, setLostConfirmed] = useState(false)

  const guard = conversionGuard(lead, existingClient)
  const calc = useMemo(() => calculate(form), [form])
  const owners = names.includes(owner) || !owner ? names : [owner, ...names]
  const blocked = !guard.allowed ? guard.reason
    : !name.trim() ? 'Enter the client name.'
    : guard.needsConfirm && !lostConfirmed ? 'Confirm below to convert a Cancelled / Lost lead.'
    : !calc.ok ? (calc.warning || calc.errors[0] || 'Check the terms.') : ''

  const submit = (e) => {
    e?.preventDefault()
    if (blocked || convert.isPending) return
    setError('')
    const reviewDate = calc.reviewDate
    convert.mutate({
      lead,
      client: { ...clientFromLead(lead, owner), name: name.trim() },
      form,
      reminders: buildReminders({ clientName: name.trim(), increasePercent: form.increasePercent, reviewDate, today }),
      historyText: historySummary({ ...form, tier: calc.tier }),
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
          <FormSection label="Client details" first>
            <FormField label="Client name" required>
              <input className="input-base" value={name} onChange={(e) => setName(e.target.value)} />
            </FormField>
            <FormRow>
              <FormField label="Account owner">
                <select className="input-base" value={owner} onChange={(e) => setOwner(e.target.value)}>
                  <option value="">— Unassigned</option>
                  {owners.map((n) => <option key={n}>{n}</option>)}
                </select>
              </FormField>
              <FormField label="Start date" required>
                <DateField value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
              </FormField>
            </FormRow>
          </FormSection>
          <TermsFormFields form={form} setForm={setForm} calc={calc} hideStartDate />
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ConvertToClientDialog
