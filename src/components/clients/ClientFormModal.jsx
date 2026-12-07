// ─── ClientFormModal ──────────────────────────────────────────────────────────
//
// step071. Four steps — Basics → Modules & size → Pricing → Links & notes — on
// the shared Stepper, built like the Lead / Contact forms.
//
// NOTHING IS REQUIRED. There is no validate() at all: every field is optional in
// the UI exactly as it is in the schema (032), and an untouched form saves.
// Blank inputs become null in clientsService.toDb(), never '' — so an empty
// date, number or link can never reach a typed column.
//
// A failed save shows the reason in a FormError banner and keeps the dialog
// open (the step038 lesson: a write with nowhere to show its error is a dead
// button).
//
// ── WHY THE PRIMARY BUTTON IS ALWAYS type="submit" (step061) ────────────────
// Never swap that element's type between steps. React reuses the DOM node, the
// click handler advances the step, and by the time the browser performs the
// click's default action the same button is now a submit button for the form —
// which saves the record from step 1. Only the LABEL changes. Every submit
// (button or Enter) goes through onFormSubmit, which advances unless this is
// the last step.

import React, { useState, useEffect, useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useClients, useCreateClient, useUpdateClient } from '../../hooks/useClients.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useContacts }      from '../../hooks/useContacts.js'
import { useOpportunities } from '../../hooks/useOpportunities.js'
import { Modal, ModalBody }     from '../ui/Modal.jsx'
import { Stepper, StepHeading } from '../ui/Stepper.jsx'
import { FormSection, FormRow, FormField, FormError } from '../ui/FormKit.jsx'
import { parseCustomModules } from '../../lib/modules.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { monthlyAmount, pricingLabel, fmtMoney, PRICING_MODELS } from '../../lib/clientPricing.js'
import {
  CLIENT_GROUPS, CLIENT_STATUSES, PAYMENT_STATUSES, CLIENT_CURRENCIES,
  DEFAULT_CURRENCY, optionsFrom,
} from '../../lib/clientsData.js'

const EMPTY = {
  name: '', clientGroup: '', status: 'Active', paymentStatus: '', assignee: '',
  visit: '', signingCeremony: '', signingDate: '',
  registeredPf: '', registeredGf: '', usesFundMgmt: '',
  modules: [], customModules: '', headcount: '',
  pricingModel: '', ratePerEmployee: '', fixedFee: '', employeesCovered: '',
  monthlyOverride: '', otc: '', currency: DEFAULT_CURRENCY,
  contactId: '', opportunityId: '', notes: '',
}

const STEPS = [
  { id: 'basics',  label: 'Basics' },
  { id: 'modules', label: 'Modules & size' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'links',   label: 'Links & notes' },
]

const s    = (v) => (v === null || v === undefined ? '' : String(v))
const tri  = (v) => (v === true ? 'true' : v === false ? 'false' : '')

function fromClient(c, splitModules) {
  const { known, custom } = splitModules(c.modules || [])
  return {
    name: s(c.name), clientGroup: s(c.clientGroup), status: s(c.status),
    paymentStatus: s(c.paymentStatus), assignee: s(c.assignee),
    visit: s(c.visit), signingCeremony: s(c.signingCeremony), signingDate: s(c.signingDate),
    registeredPf: tri(c.registeredPf), registeredGf: tri(c.registeredGf), usesFundMgmt: tri(c.usesFundMgmt),
    modules: known, customModules: custom.join(', '), headcount: s(c.headcount),
    pricingModel: s(c.pricingModel), ratePerEmployee: s(c.ratePerEmployee), fixedFee: s(c.fixedFee),
    employeesCovered: s(c.employeesCovered), monthlyOverride: s(c.monthlyOverride),
    otc: s(c.otc), currency: s(c.currency),
    contactId: s(c.contactId), opportunityId: s(c.opportunityId), notes: s(c.notes),
  }
}

function TriSelect({ value, onChange }) {
  return (
    <select className="input-base" value={value} onChange={onChange}>
      <option value="">— Unknown</option>
      <option value="true">Yes</option>
      <option value="false">No</option>
    </select>
  )
}

export function ClientFormModal() {
  const {
    addModalOpen, editModalOpen, closeAddModal, closeEditModal, selectedClientId,
  } = useClientsStore()
  const { data: all = [] }   = useClients()
  const createM = useCreateClient()
  const updateM = useUpdateClient()
  const { names: memberNames } = useAssignableMembers()
  const { getSelectableModules, splitModules, isError: modulesError } = useOrgModules()
  const { data: contacts = [] }      = useContacts()
  const { data: opportunities = [] } = useOpportunities()

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen
  const existing = isEdit ? all.find((c) => c.id === selectedClientId) ?? null : null

  const [form, setForm] = useState(EMPTY)
  const [step, setStep] = useState(0)
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setForm(isEdit && existing ? fromClient(existing, splitModules) : EMPTY)
    setStep(0)
    setSubmitError('')
    createM.reset(); updateM.reset()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existing?.id])

  const groups   = useMemo(() => optionsFrom(CLIENT_GROUPS,    all, 'clientGroup'),   [all])
  const statuses = useMemo(() => optionsFrom(CLIENT_STATUSES,  all, 'status'),        [all])
  const payments = useMemo(() => optionsFrom(PAYMENT_STATUSES, all, 'paymentStatus'), [all])
  const withCurrent = (opts, v) => (v && !opts.includes(v) ? [...opts, v] : opts)

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const isPending = createM.isPending || updateM.isPending
  const isLast    = step === STEPS.length - 1

  // Live preview from the SAME helper the list and record use.
  const previewClient = {
    pricingModel: form.pricingModel || null,
    ratePerEmployee: form.ratePerEmployee === '' ? null : Number(form.ratePerEmployee),
    fixedFee: form.fixedFee === '' ? null : Number(form.fixedFee),
    employeesCovered: form.employeesCovered === '' ? null : Number(form.employeesCovered),
    monthlyOverride: form.monthlyOverride === '' ? null : Number(form.monthlyOverride),
    headcount: form.headcount === '' ? null : Number(form.headcount),
    currency: form.currency || DEFAULT_CURRENCY,
  }
  const preview = monthlyAmount(previewClient)

  const buildPayload = () => ({
    ...form,
    modules: Array.from(new Set([...form.modules, ...parseCustomModules(form.customModules)])),
    customModules: undefined,        // form-only; there is no such column
  })

  const handleSubmit = () => {
    setSubmitError('')
    const payload = buildPayload()
    const opts = {
      onSuccess: close,
      onError:   (err) => setSubmitError(err?.message ?? 'Could not save the client.'),
    }
    if (isEdit && existing) updateM.mutate({ id: existing.id, ...payload }, opts)
    else                    createM.mutate(payload, opts)
  }

  const onFormSubmit = (e) => {
    e.preventDefault()
    if (!isLast) { setStep((n) => Math.min(n + 1, STEPS.length - 1)); return }
    handleSubmit()
  }

  const toggleModule = (m) => setForm((f) => ({
    ...f,
    modules: f.modules.includes(m) ? f.modules.filter((x) => x !== m) : [...f.modules, m],
  }))

  return (
    <Modal
      open={isOpen}
      onClose={close}
      title={isEdit ? 'Edit client' : 'New client'}
      size="md"
      toolbar={<Stepper steps={STEPS} current={step} onStepClick={setStep} allowForward />}
      footer={
        <>
          {step > 0 && (
            <button type="button" onClick={() => setStep((n) => Math.max(n - 1, 0))}
                    className="btn-secondary mr-auto" disabled={isPending}>Back</button>
          )}
          <button type="button" onClick={close} disabled={isPending}
                  className={`btn-secondary ${step === 0 ? 'mr-auto' : ''}`}>Cancel</button>
          <button type="submit" form="client-form" className="btn-primary" disabled={isPending}>
            {isLast ? (isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create client') : 'Continue'}
          </button>
        </>
      }
    >
      <form id="client-form" onSubmit={onFormSubmit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {submitError && <FormError>{submitError}</FormError>}

          {step === 0 && (
            <FormSection first>
              <StepHeading title="Basics" description="Everything here is optional." />
              <FormRow>
                <FormField label="Client name">
                  <input className="input-base" placeholder="Fiftytwo Digital Ltd"
                         value={form.name} onChange={set('name')} />
                </FormField>
                <FormField label="Client group">
                  <input className="input-base" list="client-groups" placeholder="Accord Direct, ACE…"
                         value={form.clientGroup} onChange={set('clientGroup')} />
                </FormField>
              </FormRow>
              <datalist id="client-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>

              <FormRow cols={3}>
                <FormField label="Status">
                  <select className="input-base" value={form.status} onChange={set('status')}>
                    <option value="">—</option>
                    {withCurrent(statuses, form.status).map((x) => <option key={x}>{x}</option>)}
                  </select>
                </FormField>
                <FormField label="Payment status">
                  <select className="input-base" value={form.paymentStatus} onChange={set('paymentStatus')}>
                    <option value="">—</option>
                    {withCurrent(payments, form.paymentStatus).map((x) => <option key={x}>{x}</option>)}
                  </select>
                </FormField>
                <FormField label="Team lead">
                  <select className="input-base" value={form.assignee} onChange={set('assignee')}>
                    <option value="">— None</option>
                    {withCurrent(memberNames, form.assignee).map((x) => <option key={x}>{x}</option>)}
                  </select>
                </FormField>
              </FormRow>

              <FormRow cols={3}>
                <FormField label="Visit">
                  <input className="input-base" placeholder="Done" value={form.visit} onChange={set('visit')} />
                </FormField>
                <FormField label="Signing ceremony">
                  <input className="input-base" placeholder="Done" value={form.signingCeremony}
                         onChange={set('signingCeremony')} />
                </FormField>
                <FormField label="Signing date">
                  <input type="date" className="input-base" value={form.signingDate} onChange={set('signingDate')} />
                </FormField>
              </FormRow>

              <FormRow cols={3}>
                <FormField label="Registered PF"><TriSelect value={form.registeredPf} onChange={set('registeredPf')} /></FormField>
                <FormField label="Registered GF"><TriSelect value={form.registeredGf} onChange={set('registeredGf')} /></FormField>
                <FormField label="Fund Management"><TriSelect value={form.usesFundMgmt} onChange={set('usesFundMgmt')} /></FormField>
              </FormRow>
            </FormSection>
          )}

          {step === 1 && (
            <FormSection first>
              <StepHeading title="Modules & size" description="Which AccordHRM modules they use, and how many people." />
              <div>
                <label className="label-base">Modules used</label>
                {modulesError && (
                  <p role="alert" className="text-xs text-red-600 mb-1">
                    Could not load your module list — showing the built-in one.
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 border border-gray-200 rounded-md p-2.5">
                  {getSelectableModules(form.modules).map((m) => (
                    <label key={m.name} className="flex items-center gap-1.5 cursor-pointer min-w-0">
                      <input type="checkbox" className="shrink-0"
                             checked={form.modules.includes(m.name)} onChange={() => toggleModule(m.name)} />
                      <span className="text-sm text-gray-700 truncate" title={m.archived ? `${m.name} (archived)` : m.name}>
                        {m.name}{m.archived && <span className="text-gray-400"> (archived)</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <input className="input-base mt-2" placeholder="Anything else — comma-separated"
                       value={form.customModules} onChange={set('customModules')} />
                <p className="text-xs text-gray-500 mt-1">
                  {form.modules.length + parseCustomModules(form.customModules).length} selected
                </p>
              </div>
              <FormRow>
                <FormField label="Headcount" hint="Employees using the system">
                  <input type="number" min="0" className="input-base tabular-nums" placeholder="120"
                         value={form.headcount} onChange={set('headcount')} />
                </FormField>
                <div />
              </FormRow>
            </FormSection>
          )}

          {step === 2 && (
            <FormSection first>
              <StepHeading title="Pricing" description="Inputs only. The monthly amount is calculated, never typed." />
              <FormRow>
                <FormField label="Pricing model">
                  <select className="input-base" value={form.pricingModel} onChange={set('pricingModel')}>
                    <option value="">— Not set</option>
                    {PRICING_MODELS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </FormField>
                <FormField label="Currency">
                  <input className="input-base" list="client-currencies" placeholder="BDT"
                         value={form.currency} onChange={set('currency')} />
                </FormField>
              </FormRow>
              <datalist id="client-currencies">{CLIENT_CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>

              {form.pricingModel === 'per_employee' && (
                <FormRow>
                  <FormField label="Rate per employee" hint="Monthly, e.g. 300">
                    <input type="number" min="0" className="input-base tabular-nums"
                           value={form.ratePerEmployee} onChange={set('ratePerEmployee')} />
                  </FormField>
                  <div />
                </FormRow>
              )}
              {form.pricingModel === 'fixed' && (
                <FormRow>
                  <FormField label="Fixed monthly fee" hint="e.g. 40000">
                    <input type="number" min="0" className="input-base tabular-nums"
                           value={form.fixedFee} onChange={set('fixedFee')} />
                  </FormField>
                  <FormField label="Employees covered" hint="e.g. 50">
                    <input type="number" min="0" className="input-base tabular-nums"
                           value={form.employeesCovered} onChange={set('employeesCovered')} />
                  </FormField>
                </FormRow>
              )}
              {!form.pricingModel && (
                <p className="text-xs text-gray-500">Pick a model to enter a rate or a fixed fee.</p>
              )}

              <FormRow>
                <FormField label="Monthly override" hint="Wins over the calculated amount">
                  <input type="number" min="0" className="input-base tabular-nums"
                         value={form.monthlyOverride} onChange={set('monthlyOverride')} />
                </FormField>
                <FormField label="One-time charge (OTC)">
                  <input type="number" min="0" className="input-base tabular-nums"
                         value={form.otc} onChange={set('otc')} />
                </FormField>
              </FormRow>

              <div className="rounded-md border border-gray-200 px-3 py-2">
                <p className="text-xs text-gray-500">Monthly amount (MMC)</p>
                <p className="font-display font-semibold text-gray-900 text-h3 tnum">
                  {preview.amount === null ? '—' : fmtMoney(preview.amount, previewClient.currency)}
                </p>
                <p className="text-xs text-gray-500">
                  {pricingLabel(previewClient) || 'No pricing model'}
                  {preview.source === 'override' && ' · manual override'}
                </p>
                {preview.overCovered && (
                  <p className="text-xs text-amber-700 mt-1 inline-flex items-center gap-1">
                    <AlertTriangle size={12} /> Headcount is above the employees this fixed fee covers.
                    You can still save.
                  </p>
                )}
              </div>
            </FormSection>
          )}

          {step === 3 && (
            <FormSection first>
              <StepHeading title="Links & notes" description="Optional links to existing records." />
              <FormRow>
                <FormField label="Contact">
                  <select className="input-base" value={form.contactId} onChange={set('contactId')}>
                    <option value="">— None</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>{c.name || 'Unnamed'}{c.company ? ` — ${c.company}` : ''}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Opportunity">
                  <select className="input-base" value={form.opportunityId} onChange={set('opportunityId')}>
                    <option value="">— None</option>
                    {opportunities.map((o) => (
                      <option key={o.id} value={o.id}>{o.title || 'Untitled'}{o.company ? ` — ${o.company}` : ''}</option>
                    ))}
                  </select>
                </FormField>
              </FormRow>
              <FormField label="Notes">
                <textarea className="input-base resize-none" rows={5}
                          placeholder="Anything worth knowing about this client…"
                          value={form.notes} onChange={set('notes')} />
              </FormField>
            </FormSection>
          )}
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ClientFormModal
