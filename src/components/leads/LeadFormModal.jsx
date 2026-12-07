// ─── LeadFormModal ────────────────────────────────────────────────────────────
//
// step060. Three steps — Contact → Deal → Summary — on the shared `Stepper`.
// The store actions, the validation rules and the payload shape are UNCHANGED.
//
// Per-step validation via `STEP_FIELDS`, and a failed final submit jumps back
// to the step that owns the offending field. See OppFormModal's header for the
// full reasoning; it is the same machinery in all four dialogs.
//
// `addLead` / `updateLead` are Zustand actions and return nothing, so there is
// still no pending or error state to render — Leads is the last module on a
// Zustand array (backlog item 10). When it moves to React Query, add the
// `FormError` banner and a disabled submit the way Contact and Opportunity
// have them.

import React, { useState, useEffect } from 'react'
import { useLeadsStore, STAGES, PRIORITIES, SOURCES } from '../../stores/leadsStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { Modal, ModalBody }     from '../ui/Modal.jsx'
import { Stepper, StepHeading } from '../ui/Stepper.jsx'
import { FormSection, FormRow, FormField, ReviewRow } from '../ui/FormKit.jsx'
import { HRM_MODULES, splitModules, parseCustomModules } from '../../lib/modules.js'
import { computeLeadValue, valueForSave, LEAD_VALUE_LABEL, LEAD_VALUE_FORMULA } from '../../lib/leadValue.js'

// step072: email is OPTIONAL. An empty email is always valid; a typed one must
// still look like an address.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const EMPTY = {
  name: '', company: '', email: '', phone: '',
  stage: 'New', priority: 'Medium',
  source: 'Website', assignee: '', notes: '', tags: '',
  // step067 — the form holds these SPLIT, the database holds them JOINED.
  // `modules` is the checkbox set; `customModules` is the free-text box. They
  // are concatenated into one TEXT[] on submit and split apart again on load,
  // because a checkbox cannot represent "whatever the user typed" and a text
  // box cannot represent "one of sixteen known values" without reinventing
  // both. See lib/modules.js.
  modules: [], customModules: '',
  otc: '', mmc: '',
  // step074: recurring fee is monthly (mmc) or annual (amc); one box edits the chosen one.
  recurringType: 'mmc', amc: '',
  scopeOfCustomization: '', sourceOther: '',
}

const STEPS = [
  { id: 'contact', label: 'Contact' },
  { id: 'deal',    label: 'Deal'    },
  { id: 'summary', label: 'Summary' },
]

const STEP_FIELDS = [
  ['name', 'company', 'email'],
  ['assignee'],
  [],
]

export function LeadFormModal() {
  const {
    addModalOpen, editModalOpen, closeAddModal, closeEditModal,
    addLead, updateLead, getSelectedLead,
  } = useLeadsStore()

  const { names: assigneeNames } = useAssignableMembers()

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen
  const existingLead = isEdit ? getSelectedLead() : null

  const [form, setForm]     = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [step, setStep]     = useState(0)

  useEffect(() => {
    if (isOpen) {
      if (isEdit && existingLead) {
        const { known, custom } = splitModules(existingLead.modules || [])
        setForm({
          ...existingLead,
          tags: (existingLead.tags || []).join(', '),
          modules: known,
          customModules: custom.join(', '),
          otc: String(existingLead.otc ?? ''),
          mmc: String(existingLead.mmc ?? ''),
          amc: String(existingLead.amc ?? ''),
          recurringType: existingLead.recurringType === 'amc' ? 'amc' : 'mmc',
        })
      } else {
        setForm(EMPTY)
      }
      setErrors({})
      setStep(0)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingLead?.id])

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }

  const validate = () => {
    const e = {}
    if (!form.name.trim())    e.name     = 'Name is required'
    if (!form.company.trim()) e.company  = 'Company is required'
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address'
    if (!form.assignee)       e.assignee = 'Assignee is required'
    return e
  }

  const errorsForStep = (i) => {
    const all = validate()
    return Object.fromEntries(
      Object.entries(all).filter(([k]) => STEP_FIELDS[i].includes(k))
    )
  }

  const next = () => {
    const errs = errorsForStep(step)
    if (Object.keys(errs).length) { setErrors(errs); return }
    setErrors({})
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  const back = () => setStep((s) => Math.max(s - 1, 0))

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) {
      setErrors(errs)
      const bad = STEP_FIELDS.findIndex((fields) => fields.some((f) => errs[f]))
      if (bad >= 0) setStep(bad)
      return
    }

    const payload = {
      ...form,
      // step072: derived from OTC/MMC; no value input exists any more.
      value: valueForSave(form, existingLead),
      email: form.email.trim() || null,
      tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      // Checked boxes first, then anything typed. Deduped, because a user who
      // types "Payroll" into the custom box after ticking it should not create
      // two entries the reporting query then counts twice.
      modules: Array.from(new Set([
        ...form.modules,
        ...parseCustomModules(form.customModules),
      ])),
      otc: Number(form.otc) || 0,
      // Only the chosen recurring fee is kept; the other is zeroed.
      mmc: form.recurringType === 'amc' ? 0 : Number(form.mmc) || 0,
      amc: form.recurringType === 'amc' ? Number(form.amc) || 0 : 0,
      scopeOfCustomization: form.scopeOfCustomization.trim() || null,
      sourceOther: form.source === 'Other' ? form.sourceOther.trim() || null : null,
    }
    delete payload.customModules   // form-only field; there is no such column

    if (isEdit) {
      updateLead(existingLead.id, payload)
    } else {
      addLead(payload)
    }
  }

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setErrors((err) => { const next = { ...err }; delete next[field]; return next })
  }

  // The live Est. value shown under the pricing inputs. Same helper the save uses.
  const annualised = computeLeadValue(form)
  const isAmc = form.recurringType === 'amc'

  const isLast = step === STEPS.length - 1

  // ── WHY THE PRIMARY BUTTON IS ALWAYS type="submit" ────────────────────────
  //
  // step061 fixes a bug that skipped the Summary step entirely: clicking
  // Continue on step 2 saved the record instead of advancing to step 3.
  //
  // The cause was DOM NODE REUSE. The footer rendered
  //   {isLast ? <button type="submit" form="..."> : <button type="button">}
  // and React reconciles those two as the SAME <button> element — same tag,
  // same position — so it patches the attributes rather than replacing the
  // node. The click handler ran, `next()` set step to the last one, React
  // flushed that update synchronously (a click is a discrete event), and by
  // the time the browser got round to performing the click's DEFAULT ACTION
  // the very button that had just been clicked was now `type="submit"`
  // pointing at the form. The browser submitted it. One physical button,
  // mutated mid-click.
  //
  // A second, independent path to the same symptom: pressing Enter in ANY
  // field fired the form's onSubmit from ANY step, which ran the full
  // validate() and saved.
  //
  // BOTH ARE CLOSED BY THE SAME CHANGE. The button never changes type — only
  // its label — so there is nothing to mutate mid-click, and every submit
  // (button or Enter) is routed through `onFormSubmit`, which advances the
  // step unless this is the last one. Enter now means Continue, which is what
  // a person expects it to mean.
  //
  // Do not "tidy" this back into a ternary that swaps the element type.
  const onFormSubmit = (e) => {
    e.preventDefault()
    if (!isLast) { next(); return }
    handleSubmit(e)
  }

  return (
    <Modal
      open={isOpen}
      onClose={close}
      title={isEdit ? 'Edit lead' : 'Create new lead'}
      size="md"
      toolbar={
        <Stepper steps={STEPS} current={step} onStepClick={setStep} allowForward={isEdit} />
      }
      footer={
        <>
          {step > 0 && (
            <button type="button" onClick={back} className="btn-secondary mr-auto">Back</button>
          )}
          <button
            type="button"
            onClick={close}
            className={`btn-secondary ${step === 0 ? 'mr-auto' : ''}`}
          >
            Cancel
          </button>
          <button type="submit" form="lead-form" className="btn-primary">
            {isLast ? (isEdit ? 'Save changes' : 'Create lead') : 'Continue'}
          </button>
        </>
      }
    >
      <form id="lead-form" onSubmit={onFormSubmit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {step === 0 && (
            <FormSection first>
              <StepHeading
                title="Contact"
                description="Who the lead is and how to reach them."
              />

              <FormRow>
                <FormField label="Full name" error={errors.name} required>
                  <input className="input-base" placeholder="Farhan Hossain"
                         value={form.name} onChange={set('name')} />
                </FormField>
                <FormField label="Company" error={errors.company} required>
                  <input className="input-base" placeholder="GreenTech BD"
                         value={form.company} onChange={set('company')} />
                </FormField>
              </FormRow>

              <FormRow>
                <FormField label="Email" error={errors.email}>
                  <input type="email" className="input-base" placeholder="name@company.com"
                         value={form.email} onChange={set('email')} />
                </FormField>
                <FormField label="Phone">
                  <input type="tel" className="input-base" placeholder="+880 17XX-XXXXXX"
                         value={form.phone} onChange={set('phone')} />
                </FormField>
              </FormRow>
            </FormSection>
          )}

          {step === 1 && (
            <FormSection first>
              <StepHeading
                title="Deal"
                description="Where this sits in the pipeline, and who owns it."
              />

              <FormRow cols={3}>
                <FormField label="Stage">
                  <select className="input-base" value={form.stage} onChange={set('stage')}>
                    {STAGES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </FormField>
                <FormField label="Priority">
                  <select className="input-base" value={form.priority} onChange={set('priority')}>
                    {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </FormField>
                <FormField label="Source">
                  <select className="input-base" value={form.source} onChange={set('source')}>
                    {SOURCES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </FormField>
              </FormRow>

              <FormField label="Assignee" error={errors.assignee} required>
                <select className="input-base" value={form.assignee} onChange={set('assignee')}>
                  <option value="">Select assignee…</option>
                  {assigneeNames.map((a) => <option key={a}>{a}</option>)}
                </select>
              </FormField>

              {/* ── Pricing ──────────────────────────────────────────────────
                  Two parts, because an AccordHRM deal is priced in two parts:
                  what it costs to stand up once, and what it costs every month
                  after. Both are optional; blank counts as 0.

                  There is NO deal-value input (step072). The lead's value is
                  derived — OTC + 12 × MMC, lib/leadValue.js — and the hint
                  under the pair shows it live. */}
              {form.source === 'Other' && (
                <FormField label="Specify source">
                  <input className="input-base" placeholder="Where did this lead come from?"
                         value={form.sourceOther} onChange={set('sourceOther')} />
                </FormField>
              )}

              <FormRow>
                <FormField label="One-time cost — OTC (BDT)" hint="Setup / implementation">
                  <input type="number" min="0" className="input-base tabular-nums"
                         placeholder="0" value={form.otc} onChange={set('otc')} />
                </FormField>
                <FormField
                  label={isAmc ? 'Annual maintenance — AMC (BDT/yr)' : 'Monthly maintenance — MMC (BDT/mo)'}
                  hint={
                    <span className="inline-flex gap-1">
                      {[['mmc', 'MMC (monthly)'], ['amc', 'AMC (annual)']].map(([v, l]) => (
                        <button
                          key={v} type="button"
                          onClick={() => setForm((f) => ({ ...f, recurringType: v }))}
                          className={`px-1.5 rounded border text-xs ${form.recurringType === v
                            ? 'bg-teal-50 border-teal-300 text-teal-700 font-medium'
                            : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                        >{l}</button>
                      ))}
                    </span>
                  }
                >
                  <input type="number" min="0" className="input-base tabular-nums"
                         placeholder="0"
                         value={isAmc ? form.amc : form.mmc}
                         onChange={set(isAmc ? 'amc' : 'mmc')} />
                </FormField>
              </FormRow>
              <p className="text-xs text-gray-500 -mt-2">
                {LEAD_VALUE_LABEL} ({LEAD_VALUE_FORMULA}):{' '}
                <span className="tnum font-medium text-gray-700">
                  {annualised ? `৳${annualised.toLocaleString('en-BD')}` : '—'}
                </span>
              </p>

              <FormField label="Scope of customization" hint="Optional">
                <textarea className="input-base resize-none" rows={3}
                          placeholder="Custom work the client has asked for…"
                          value={form.scopeOfCustomization} onChange={set('scopeOfCustomization')} />
              </FormField>

              <FormField label="Tags" hint="Comma-separated">
                <input className="input-base" placeholder="Enterprise, Q2, Healthcare"
                       value={form.tags} onChange={set('tags')} />
              </FormField>

              {/* ── Modules ──────────────────────────────────────────────────
                  Which parts of AccordHRM this lead is actually asking about.
                  Checkboxes, not a multi-select: at sixteen options a native
                  multi-select needs ctrl-click to add a second one and shows
                  three rows at a time, and this is a field where picking five
                  is normal. Every option is visible and one click each.

                  Deliberately NOT required. A lead that comes in before anyone
                  knows what they want is still a lead, and a required field
                  here would push people to tick something to get past it. */}
              <div>
                <label className="label-base">Modules of interest</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5
                                border border-gray-200 rounded-md p-2.5">
                  {HRM_MODULES.map((m) => {
                    const checked = form.modules.includes(m)
                    return (
                      <label key={m} className="flex items-center gap-1.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setForm((f) => ({
                            ...f,
                            modules: checked
                              ? f.modules.filter((x) => x !== m)
                              : [...f.modules, m],
                          }))}
                          className="shrink-0"
                        />
                        <span className="text-xs text-gray-700 truncate" title={m}>{m}</span>
                      </label>
                    )
                  })}
                </div>

                <input
                  className="input-base mt-2"
                  placeholder="Anything else — comma-separated"
                  value={form.customModules}
                  onChange={set('customModules')}
                />
                <p className="text-xs text-gray-400 mt-1">
                  {form.modules.length + parseCustomModules(form.customModules).length} selected
                </p>
              </div>
            </FormSection>
          )}

          {step === 2 && (
            <FormSection first>
              <StepHeading
                title="Summary"
                description="Check this over, then create the lead."
              />

              <div className="rounded-md border border-gray-200 px-3 py-1">
                <ReviewRow label="Full name"  value={form.name} />
                <ReviewRow label="Company"    value={form.company} />
                <ReviewRow label="Email"      value={form.email} />
                <ReviewRow label="Phone"      value={form.phone} />
                <ReviewRow label="Stage"      value={form.stage} />
                <ReviewRow label="Priority"   value={form.priority} />
                <ReviewRow label="Source"     value={form.source === 'Other' && form.sourceOther.trim() ? `Other: ${form.sourceOther.trim()}` : form.source} />
                <ReviewRow label={LEAD_VALUE_LABEL} value={annualised ? `৳${annualised.toLocaleString('en-BD')}` : ''} />
                <ReviewRow label="OTC"        value={form.otc ? `৳${form.otc}` : ''} />
                <ReviewRow label={isAmc ? 'AMC' : 'MMC'}
                           value={isAmc ? (form.amc ? `৳${form.amc}/yr` : '') : (form.mmc ? `৳${form.mmc}/mo` : '')} />
                <ReviewRow label="Assignee"   value={form.assignee} />
                <ReviewRow label="Tags"       value={form.tags} />
                <ReviewRow
                  label="Modules"
                  value={[...form.modules, ...parseCustomModules(form.customModules)].join(', ')}
                />
              </div>

              <FormField label="Notes">
                <textarea
                  className="input-base resize-none"
                  rows={4}
                  placeholder="Any relevant context about this lead…"
                  value={form.notes}
                  onChange={set('notes')}
                />
              </FormField>
            </FormSection>
          )}
        </ModalBody>
      </form>
    </Modal>
  )
}

export default LeadFormModal
