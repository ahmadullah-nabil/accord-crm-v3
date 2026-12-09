// ─── ClientFormModal ──────────────────────────────────────────────────────────
//
// step086. ONE compact page for both Create and Edit (the four-step stepper —
// Basics, Modules & size, Pricing, Links & notes — is gone, with Continue/Back).
//
//   Name
//   Status · Signing ceremony (Yes / No)
//   Modules · Headcount
//   Pricing   Model (Per employee / Fixed) → rate | fixed fee + employees covered,
//             live "Monthly amount" line, "Override monthly amount" link, OTC
//   More details (optional, closed)   everything else the old wizard had
//
// NOTHING IS REQUIRED. A blank name only shows a gentle hint; the save still goes
// ahead. Blanks save as null (never 0); numbers take digits and commas only.
//
// Keyboard: Enter in a single-line input does NOT submit; Ctrl/Cmd+Enter does;
// Esc / X / backdrop ask before discarding only if something changed.
//
// A failed save shows the reason in a FormError banner and keeps the dialog open.
// Double submit is blocked by a ref (the mutation's isPending lags one render).

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useClients, useCreateClient, useUpdateClient } from '../../hooks/useClients.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useContacts }      from '../../hooks/useContacts.js'
import { useOpportunities } from '../../hooks/useOpportunities.js'
import { Modal, ModalBody }   from '../ui/Modal.jsx'
import { SegmentedField } from '../ui/Segmented.jsx'
import { FormSection, FormRow, FormField, FormError, BlockedHint } from '../ui/FormKit.jsx'
import { blockReason } from '../../lib/formRules.js'
import { ModulePicker } from '../leads/LeadFormModal.jsx'
import { parseCustomModules } from '../../lib/modules.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { monthlyAmount, pricingLabel, fmtMoney, PRICING_MODELS } from '../../lib/clientPricing.js'
import { ceremonyChoice, nextCeremony, sanitizeNumberInput, parseAmount, parseWhole } from '../../lib/clientForm.js'
import {
  CLIENT_GROUPS, CLIENT_STATUSES, PAYMENT_STATUSES, DEFAULT_CURRENCY, optionsFrom,
} from '../../lib/clientsData.js'
import { DateField } from '../ui/DateField.jsx'
import { isModuleEnabled } from '../../config/modules.js'

const EMPTY = {
  name: '', status: 'Active', signingCeremony: '',
  modules: [], customModules: '', headcount: '',
  pricingModel: '', ratePerEmployee: '', fixedFee: '', employeesCovered: '',
  monthlyOverride: '', otc: '', currency: DEFAULT_CURRENCY,
  clientGroup: '', paymentStatus: '', assignee: '', visit: '', signingDate: '',
  registeredPf: '', registeredGf: '', usesFundMgmt: '',
  contactId: '', opportunityId: '', notes: '',
}

const s   = (v) => (v === null || v === undefined ? '' : String(v))
const tri = (v) => (v === true ? 'true' : v === false ? 'false' : '')

function fromClient(c, splitModules) {
  const { known, custom } = splitModules(c.modules || [])
  return {
    name: s(c.name), status: s(c.status), signingCeremony: s(c.signingCeremony),
    modules: known, customModules: custom.join(', '), headcount: s(c.headcount),
    pricingModel: s(c.pricingModel), ratePerEmployee: s(c.ratePerEmployee), fixedFee: s(c.fixedFee),
    employeesCovered: s(c.employeesCovered), monthlyOverride: s(c.monthlyOverride),
    otc: s(c.otc), currency: s(c.currency),
    clientGroup: s(c.clientGroup), paymentStatus: s(c.paymentStatus), assignee: s(c.assignee),
    visit: s(c.visit), signingDate: s(c.signingDate),
    registeredPf: tri(c.registeredPf), registeredGf: tri(c.registeredGf), usesFundMgmt: tri(c.usesFundMgmt),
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
  const { data: contacts = [] }      = useContacts({ enabled: isModuleEnabled('contacts') })
  const { data: opportunities = [] } = useOpportunities({ enabled: isModuleEnabled('opportunities') })

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen
  const existing = isEdit ? all.find((c) => c.id === selectedClientId) ?? null : null

  const [form, setForm] = useState(EMPTY)
  const [submitError, setSubmitError] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const initial  = useRef(JSON.stringify(EMPTY))   // for "has anything changed?"
  const inFlight = useRef(false)

  useEffect(() => {
    if (!isOpen) return
    const next = isEdit && existing ? fromClient(existing, splitModules) : EMPTY
    setForm(next)
    initial.current = JSON.stringify(next)
    inFlight.current = false
    setSubmitError(''); setMoreOpen(false)
    setOverrideOpen(next.monthlyOverride !== '')
    createM.reset(); updateM.reset()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existing?.id])

  const groups   = useMemo(() => optionsFrom(CLIENT_GROUPS,    all, 'clientGroup'),   [all])
  const statuses = useMemo(() => optionsFrom(CLIENT_STATUSES,  all, 'status'),        [all])
  const payments = useMemo(() => optionsFrom(PAYMENT_STATUSES, all, 'paymentStatus'), [all])
  const withCurrent = (opts, v) => (v && !opts.includes(v) ? [...opts, v] : opts)

  const dirty = JSON.stringify(form) !== initial.current
  const close = () => { isEdit ? closeEditModal() : closeAddModal() }
  const requestClose = () => {
    if (dirty && !window.confirm('Discard your changes?')) return
    close()
  }

  const isPending = createM.isPending || updateM.isPending

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  const setNum = (field, decimal) => (e) =>
    setForm((f) => ({ ...f, [field]: sanitizeNumberInput(e.target.value, { decimal }) }))

  // Live preview from the SAME helper the list and record use.
  const previewClient = {
    pricingModel: form.pricingModel || null,
    ratePerEmployee: parseAmount(form.ratePerEmployee),
    fixedFee: parseAmount(form.fixedFee),
    employeesCovered: parseWhole(form.employeesCovered),
    monthlyOverride: parseAmount(form.monthlyOverride),
    headcount: parseWhole(form.headcount),
    currency: form.currency || DEFAULT_CURRENCY,
  }
  const preview = monthlyAmount(previewClient)
  const showCurrency = !!form.currency && form.currency.toUpperCase() !== DEFAULT_CURRENCY

  // step091: client name is REQUIRED (same rule as every form).
  const liveErrors = form.name.trim() ? {} : { name: 'Client name is required' }
  const blocked = blockReason(liveErrors)

  const handleSubmit = (e) => {
    e?.preventDefault?.()
    if (inFlight.current || isPending) return
    setSubmitError('')
    if (blocked) { document.getElementById('client-name')?.focus(); return }

    const payload = {
      ...form,
      name: form.name.trim(),
      modules: Array.from(new Set([...form.modules, ...parseCustomModules(form.customModules)])),
      customModules: undefined,             // form-only; there is no such column
      headcount: parseWhole(form.headcount),
      ratePerEmployee: parseAmount(form.ratePerEmployee),
      fixedFee: parseAmount(form.fixedFee),
      employeesCovered: parseWhole(form.employeesCovered),
      monthlyOverride: parseAmount(form.monthlyOverride),
      otc: parseAmount(form.otc),
    }
    inFlight.current = true
    const opts = {
      onSuccess: close,
      onError: (err) => {
        inFlight.current = false
        setSubmitError(err?.message ?? 'Could not save the client.')
      },
    }
    if (isEdit && existing) updateM.mutate({ id: existing.id, ...payload }, opts)
    else                    createM.mutate(payload, opts)
  }

  // Enter in a single-line input must not submit by accident; Ctrl/Cmd+Enter does.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); handleSubmit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  const ceremony = ceremonyChoice(form.signingCeremony)
  const money = (label, field, props = {}) => (
    <FormField label={label} hint={props.hint}>
      <input type="text" inputMode="decimal" className="input-base tabular-nums" placeholder={props.placeholder}
             value={form[field]} onChange={setNum(field, true)} />
    </FormField>
  )

  return (
    <Modal
      open={isOpen}
      onClose={requestClose}
      title={isEdit ? 'Edit client' : 'New client'}
      size="lg"
      footer={
        <>
          <button type="button" onClick={requestClose} disabled={isPending} className="btn-secondary mr-auto">Cancel</button>
          <BlockedHint reason={blocked} />
          <button type="submit" form="client-form" className="btn-primary" disabled={isPending || Boolean(blocked)} title={blocked || undefined}>
            {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create client'}
          </button>
        </>
      }
    >
      <form id="client-form" noValidate onSubmit={handleSubmit} onKeyDown={onKeyDown}
            className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {submitError && <div className="mb-3"><FormError>{submitError}</FormError></div>}

          <div className="space-y-3">
            <FormField label="Client name" error={liveErrors.name} required>
              <input id="client-name" autoFocus className="input-base" placeholder="Company name"
                     value={form.name} onChange={set('name')} />
            </FormField>

            <FormRow>
              <FormField label="Status">
                <select className="input-base" value={form.status} onChange={set('status')}>
                  <option value="">—</option>
                  {withCurrent(statuses, form.status).map((x) => <option key={x}>{x}</option>)}
                </select>
              </FormField>
              <FormField label="Signing ceremony done">
                {ceremony === 'other' ? (
                  <div className="input-base flex items-center justify-between gap-2">
                    <span className="truncate text-gray-700" title={form.signingCeremony}>{form.signingCeremony}</span>
                    <button type="button" className="text-xs text-teal-700 hover:underline shrink-0"
                            onClick={() => setForm((f) => ({ ...f, signingCeremony: '' }))}>Clear</button>
                  </div>
                ) : (
                  <div className="w-full">
                    <SegmentedField clearable label="Signing ceremony done" value={ceremony}
                               options={[['yes', 'Yes'], ['no', 'No']]}
                               onChange={(v) => setForm((f) => ({ ...f, signingCeremony: nextCeremony(f.signingCeremony, v || ceremony) }))} />
                  </div>
                )}
              </FormField>
            </FormRow>

            <FormRow>
              <FormField label="Modules">
                <div className="w-full">
                  <ModulePicker
                    id="client-modules"
                    options={getSelectableModules(form.modules)}
                    listError={modulesError}
                    selected={form.modules}
                    custom={form.customModules}
                    onCustom={set('customModules')}
                    onToggle={(m) => setForm((f) => ({
                      ...f,
                      modules: f.modules.includes(m) ? f.modules.filter((x) => x !== m) : [...f.modules, m],
                    }))}
                  />
                </div>
              </FormField>
              <FormField label="Headcount" hint="Drives per-employee pricing">
                <input type="text" inputMode="numeric" className="input-base tabular-nums" placeholder="Employees"
                       value={form.headcount} onChange={setNum('headcount', false)} />
              </FormField>
            </FormRow>
          </div>

          <FormSection label="Pricing">
            <FormRow>
              <FormField label="Model">
                <div className="w-full">
                  <SegmentedField clearable label="Pricing model" value={form.pricingModel}
                             options={PRICING_MODELS.map((m) => [m.value, m.label])}
                             onChange={(v) => setForm((f) => ({ ...f, pricingModel: v }))} />
                </div>
              </FormField>
              {showCurrency
                ? (
                  <FormField label="Currency">
                    <input className="input-base" value={form.currency} onChange={set('currency')} />
                  </FormField>
                )
                : <div />}
            </FormRow>

            {form.pricingModel === 'per_employee' && (
              <FormRow>
                {money('Rate per employee (BDT)', 'ratePerEmployee', { placeholder: '300' })}
                <div />
              </FormRow>
            )}
            {form.pricingModel === 'fixed' && (
              <FormRow>
                {money('Fixed fee (BDT)', 'fixedFee', { placeholder: '40,000' })}
                <FormField label="Employees covered">
                  <input type="text" inputMode="numeric" className="input-base tabular-nums" placeholder="50"
                         value={form.employeesCovered} onChange={setNum('employeesCovered', false)} />
                </FormField>
              </FormRow>
            )}

            {preview.amount !== null && (
              <div>
                <p className="text-xs text-gray-500">
                  Monthly amount:{' '}
                  <span className="font-medium text-gray-900 tnum">{fmtMoney(preview.amount, previewClient.currency)}</span>
                  {preview.source === 'override'
                    ? ' · manual override'
                    : pricingLabel(previewClient) ? ` · ${pricingLabel(previewClient)}` : ''}
                </p>
                {preview.overCovered && (
                  <p className="text-xs text-amber-700 mt-1 inline-flex items-center gap-1">
                    <AlertTriangle size={12} /> Headcount is above the employees this fixed fee covers.
                    You can still save.
                  </p>
                )}
              </div>
            )}

            {overrideOpen
              ? money('Override monthly amount (BDT)', 'monthlyOverride', { hint: 'Wins over the calculated amount' })
              : (
                <button type="button" onClick={() => setOverrideOpen(true)}
                        className="text-xs text-teal-700 hover:underline">
                  Override monthly amount
                </button>
              )}
            {money('One-time cost — OTC (BDT)', 'otc', { placeholder: '0' })}
          </FormSection>

          <div className="pt-4 mt-4 border-t border-gray-100">
            <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen}
                    className="flex items-center gap-1 text-xs uppercase tracking-wide text-gray-500 hover:text-gray-900">
              <ChevronDown size={13} className={`transition-transform duration-120 ${moreOpen ? '' : '-rotate-90'}`} />
              More details (optional)
            </button>

            {moreOpen && (
              <div className="space-y-3 mt-3">
                <FormRow>
                  <FormField label="Client group">
                    <input className="input-base" list="client-groups" placeholder="Accord Direct, ACE…"
                           value={form.clientGroup} onChange={set('clientGroup')} />
                  </FormField>
                  <FormField label="Payment status">
                    <select className="input-base" value={form.paymentStatus} onChange={set('paymentStatus')}>
                      <option value="">—</option>
                      {withCurrent(payments, form.paymentStatus).map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </FormField>
                </FormRow>
                <datalist id="client-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>

                <FormRow>
                  <FormField label="Team lead">
                    <select className="input-base" value={form.assignee} onChange={set('assignee')}>
                      <option value="">— None</option>
                      {withCurrent(memberNames, form.assignee).map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Visit">
                    <input className="input-base" placeholder="Done" value={form.visit} onChange={set('visit')} />
                  </FormField>
                </FormRow>

                <FormRow>
                  <FormField label="Signing date">
                    <DateField  className="input-base" value={form.signingDate} onChange={set('signingDate')} />
                  </FormField>
                  <FormField label="Fund management">
                    <TriSelect value={form.usesFundMgmt} onChange={set('usesFundMgmt')} />
                  </FormField>
                </FormRow>

                <FormRow>
                  <FormField label="Registered PF"><TriSelect value={form.registeredPf} onChange={set('registeredPf')} /></FormField>
                  <FormField label="Registered GF"><TriSelect value={form.registeredGf} onChange={set('registeredGf')} /></FormField>
                </FormRow>

                <FormRow>
                  {isModuleEnabled('contacts') && (
                  <FormField label="Contact">
                    <select className="input-base" value={form.contactId} onChange={set('contactId')}>
                      <option value="">— None</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>{c.name || 'Unnamed'}{c.company ? ` — ${c.company}` : ''}</option>
                      ))}
                    </select>
                  </FormField>
                  )}
                  {/* step113: Opportunities is off. A client that is already linked keeps showing it as plain text. */}
                  {isModuleEnabled('opportunities') ? (
                  <FormField label="Opportunity">
                    <select className="input-base" value={form.opportunityId} onChange={set('opportunityId')}>
                      <option value="">— None</option>
                      {opportunities.map((o) => (
                        <option key={o.id} value={o.id}>{o.title || 'Untitled'}{o.company ? ` — ${o.company}` : ''}</option>
                      ))}
                    </select>
                  </FormField>
                  ) : null}
                </FormRow>

                <FormField label="Notes">
                  <textarea className="input-base resize-none" rows={3}
                            placeholder="Anything worth knowing about this client…"
                            value={form.notes} onChange={set('notes')} />
                </FormField>
              </div>
            )}
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ClientFormModal
