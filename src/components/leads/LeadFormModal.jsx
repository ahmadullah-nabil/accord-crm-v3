// ─── LeadFormModal ────────────────────────────────────────────────────────────
//
// step078. ONE compact page for both Create and Edit (the three-step stepper —
// Contact, Deal, Summary — is gone, along with Continue/Back and the Summary
// review).
//
//   Contact   Full name * | Designation · Company * | Headcount · Email | Phone
//   Deal      Source | Priority · Assignee * | Modules · OTC | MMC/AMC + amount
//             (live Est. value hint, only when above 0)
//   Details   Scope of customization
//
// Not in the form any more: Tags and Notes. They are still columns, and an edit
// keeps whatever the lead already has (the payload spreads the existing lead).
// Stage is hidden behind LEADS_STAGE_ENABLED (new leads get 'New').
//
// Required: Full name, Company, Assignee. Email is optional but format-checked
// when typed. Headcount is optional, whole numbers only. Blank saves null (0 for
// amounts). The value is derived (lib/leadValue.js), as before.
//
// Keyboard: Enter in a single-line input does NOT submit; Ctrl/Cmd+Enter does;
// Esc closes (asking first only if something changed). The first invalid field
// takes focus.
//
// `addLead` / `updateLead` are Zustand actions and return nothing, so there is
// still no pending/error state to render (backlog item 10).

import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { useLeadsStore, STAGES, PRIORITIES, SOURCES } from '../../stores/leadsStore.js'
import { useAuthStore } from '../../stores/authStore.js'
import { LEADS_STAGE_ENABLED } from '../../lib/leadsConfig.js'
import { LEAD_STATUSES, DEFAULT_LEAD_STATUS, LOST_REASONS } from '../../lib/leadStatus.js'
import { SegmentedField } from '../ui/Segmented.jsx'
import { DateField } from '../ui/DateField.jsx'
import { AssignedManagerField } from '../ui/AssignedManagerField.jsx'
import { managerColumns, selectionFromRow, hasManager } from '../../lib/managers.js'
import { mmcFromRate, r2 } from '../../lib/commercialTerms.js'
import { SOURCE_DETAIL_LABELS, sourceHasDetail } from '../../lib/leadSources.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { Modal, ModalBody }     from '../ui/Modal.jsx'
import { FormSection, FormRow, FormField, BlockedHint } from '../ui/FormKit.jsx'
import { blockReason } from '../../lib/formRules.js'
import { parseCustomModules } from '../../lib/modules.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { computeLeadValue, valueForSave, LEAD_VALUE_LABEL, LEAD_VALUE_FORMULA } from '../../lib/leadValue.js'

// step072: email is OPTIONAL. An empty email is always valid; a typed one must
// still look like an address.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const WHOLE_RE = /^\d+$/

const EMPTY = {
  name: '', designation: '', company: '', headcount: '', email: '', phone: '',
  stage: 'New', priority: 'Medium',
  status: DEFAULT_LEAD_STATUS,   // step099
  source: 'Web Search', sourceOther: '', assignee: '',
  // step067 — the form holds modules SPLIT, the database holds them JOINED.
  modules: [], customModules: '',
  otc: '', mmc: '',
  // step074: recurring fee is monthly (mmc) or annual (amc); one box edits the chosen one.
  recurringType: 'mmc', amc: '',
  scopeOfCustomization: '',
  // step114
  industry: '', address: '', pricingMode: 'flat_tier', ratePerEmployee: '', billingStartOffsetMonths: '',
  proposalSentDate: '', proposalVersion: '', lostReason: '', lostReasonNote: '',
  // Not rendered. Kept so a create sends the same shape it always did.
  notes: '', tags: [],
}

// Order focus moves in when validation fails.
const FIELD_ORDER = ['company', 'headcount', 'name', 'email', 'assignee']

/** Multi-select of the module list, as a dropdown (16 checkboxes inline would
 *  make the form three screens tall). A free-text box at the bottom keeps the
 *  "anything else" modules the importer and old leads can carry. */
export function ModulePicker({ options, selected, custom, onToggle, onCustom, listError, id = 'lead-modules' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const count = selected.length + parseCustomModules(custom).length

  return (
    <div className="relative" ref={ref}
         onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}>
      <button type="button" id={id} onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className={`input-base flex items-center justify-between text-left
                          ${count ? 'text-gray-900' : 'text-gray-400'}`}>
        <span className="truncate">{count ? `${count} selected` : 'Select modules'}</span>
        <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-gray-200
                        rounded-lg shadow-card-md p-2 max-h-64 overflow-y-auto">
          {listError && (
            <p role="alert" className="px-1.5 py-1 text-xs text-red-600">
              Could not load your module list — showing the built-in one.
            </p>
          )}
          {options.map((m) => (
            <label key={m.name} className="flex items-center gap-2 px-1.5 py-1 rounded-md text-sm text-gray-700
                                      cursor-pointer hover:bg-gray-50">
              <input type="checkbox" checked={selected.includes(m.name)} onChange={() => onToggle(m.name)} />
              <span className="truncate">{m.name}{m.archived && <span className="text-gray-400"> (archived)</span>}</span>
            </label>
          ))}
          <input className="input-base mt-2" placeholder="Anything else — comma-separated"
                 value={custom} onChange={onCustom} />
        </div>
      )}
    </div>
  )
}

export function LeadFormModal() {
  const {
    addModalOpen, editModalOpen, closeAddModal, closeEditModal,
    addLead, updateLead, getSelectedLead,
  } = useLeadsStore()

  const { members } = useAssignableMembers()
  const { getSelectableModules, splitModules, isError: modulesError } = useOrgModules()
  const me = useAuthStore((s) => s.user)

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen
  const existingLead = isEdit ? getSelectedLead() : null

  const [form, setForm]     = useState(EMPTY)
  const [manager, setManager] = useState({ value: '', other: '' })
  const [, setErrors] = useState({})
  const initial = useRef(JSON.stringify({ f: EMPTY, m: { value: '', other: '' } }))   // for "has anything changed?"

  useEffect(() => {
    if (isOpen) {
      let next = EMPTY
      let nextManager = { value: '', other: '' }
      if (isEdit && existingLead) {
        const { known, custom } = splitModules(existingLead.modules || [])
        next = {
          ...EMPTY,
          ...existingLead,
          modules: known,
          customModules: custom.join(', '),
          otc: String(existingLead.otc ?? ''),
          mmc: String(existingLead.mmc ?? ''),
          amc: String(existingLead.amc ?? ''),
          // null after an optimistic save (the payload carries nulls); the form wants strings.
          email: existingLead.email ?? '',
          designation: existingLead.designation ?? '',
          headcount: existingLead.headcount == null ? '' : String(existingLead.headcount),
          sourceOther: existingLead.sourceOther ?? '',
          scopeOfCustomization: existingLead.scopeOfCustomization ?? '',
          recurringType: existingLead.recurringType === 'amc' ? 'amc' : 'mmc',
          industry: existingLead.industry ?? '',
          address: existingLead.address ?? '',
          pricingMode: existingLead.pricingMode || 'flat_tier',
          ratePerEmployee: existingLead.ratePerEmployee == null ? '' : String(existingLead.ratePerEmployee),
          billingStartOffsetMonths: existingLead.billingStartOffsetMonths == null ? '' : String(existingLead.billingStartOffsetMonths),
          proposalSentDate: existingLead.proposalSentDate ?? '',
          proposalVersion: existingLead.proposalVersion ?? '',
          lostReason: existingLead.lostReason ?? '',
          lostReasonNote: existingLead.lostReasonNote ?? '',
        }
        nextManager = selectionFromRow(existingLead)
        // An older lead has only the legacy assignee name: pick the matching member.
        if (!nextManager.value && existingLead.assignee) {
          const m = members.find((x) => (x.name || '').trim().toLowerCase() === String(existingLead.assignee).trim().toLowerCase())
          if (m) nextManager = { value: m.id, other: '' }
        }
      }
      setForm(next)
      setManager(nextManager)
      initial.current = JSON.stringify({ f: next, m: nextManager })
      setErrors({})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingLead?.id, members.length])

  // Default manager = me, once the member list is known. Only on create, while still blank.
  useEffect(() => {
    if (!isOpen || isEdit || manager.value || !me?.id || !members.some((m) => m.id === me.id)) return
    const sel = { value: me.id, other: '' }
    setManager(sel)
    initial.current = JSON.stringify({ ...JSON.parse(initial.current), m: sel })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, me?.id, members.length])

  const dirty = JSON.stringify({ f: form, m: manager }) !== initial.current

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }
  // Esc, the X and a backdrop click all land here.
  const requestClose = () => {
    if (dirty && !window.confirm('Discard your changes?')) return
    close()
  }

  const perEmployee = form.pricingMode === 'per_employee'
  const isAmc = form.recurringType === 'amc'
  const hc = form.headcount.trim() && WHOLE_RE.test(form.headcount.trim()) ? parseInt(form.headcount.trim(), 10) : null

  const validate = () => {
    const e = {}
    if (!form.name.trim())    e.name     = 'Name is required'
    if (!form.company.trim()) e.company  = 'Company is required'
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address'
    if (form.headcount.trim() && !WHOLE_RE.test(form.headcount.trim())) e.headcount = 'Whole numbers only'
    if (!hasManager(manager)) e.assignee = 'Assigned manager is required'
    if (perEmployee) {
      if (form.ratePerEmployee === '' || !(Number(form.ratePerEmployee) >= 0)) e.ratePerEmployee = 'Enter the rate per employee'
      if (!hc) e.headcount = 'Headcount is needed for per-employee pricing'
    }
    return e
  }

  // step091: live validation drives the primary button; inline errors show once touched.
  const liveErrors = validate()
  const blocked = blockReason(liveErrors)

  const handleSubmit = (e) => {
    e?.preventDefault?.()
    const errs = validate()
    if (Object.keys(errs).length) {
      setErrors(errs)
      const first = FIELD_ORDER.find((k) => errs[k])
      if (first) document.getElementById(`lead-${first}`)?.focus()
      return
    }

    // MMC follows the rate at SAVE time only (rate x headcount); it does not follow later headcount changes.
    const monthly = perEmployee ? mmcFromRate(form.ratePerEmployee, hc) : Number(form.mmc) || 0
    const annual  = perEmployee ? r2(monthly * 12) : Number(form.amc) || 0
    const lostStatus = form.status === 'unlikely' || form.status === 'lost'

    const payload = {
      ...form,
      // step072: derived from OTC/MMC; no value input exists.
      value: valueForSave({ ...form, mmc: monthly, amc: annual }, existingLead),
      email: form.email.trim() || null,
      // Checked boxes first, then anything typed. Deduped.
      modules: Array.from(new Set([
        ...form.modules,
        ...parseCustomModules(form.customModules),
      ])),
      otc: Number(form.otc) || 0,
      // Only the chosen recurring fee is kept; the other is zeroed.
      mmc: isAmc ? 0 : monthly,
      amc: isAmc ? annual : 0,
      scopeOfCustomization: form.scopeOfCustomization.trim() || null,
      sourceOther: sourceHasDetail(form.source) ? form.sourceOther.trim() || null : null,
      designation: form.designation.trim() || null,
      headcount: hc,
      industry: form.industry.trim() || null,
      address: form.address.trim() || null,
      pricingMode: form.pricingMode,
      ratePerEmployee: perEmployee ? Number(form.ratePerEmployee) : null,
      billingStartOffsetMonths: form.billingStartOffsetMonths === '' ? null : Number(form.billingStartOffsetMonths),
      proposalSentDate: form.proposalSentDate || null,
      proposalVersion: form.proposalVersion.trim() || null,
      lostReason: lostStatus ? form.lostReason || null : null,
      lostReasonNote: lostStatus ? form.lostReasonNote.trim() || null : null,
      // The two manager columns and the legacy assignee come from ONE helper.
      ...managerColumns(manager, members),
    }
    delete payload.customModules   // form-only field; there is no such column
    // Onboarded is set only by conversion; the form never writes it.
    if (payload.status === 'onboarded' && !(existingLead && existingLead.status === 'onboarded')) payload.status = DEFAULT_LEAD_STATUS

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

  // Enter in a single-line input must not submit by accident; Ctrl/Cmd+Enter does.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); handleSubmit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  // The live derived value. Same helper the save uses.
  const liveMonthly = perEmployee ? mmcFromRate(form.ratePerEmployee, hc) : Number(form.mmc) || 0
  const annualised = computeLeadValue({ ...form, mmc: liveMonthly, amc: perEmployee ? r2(liveMonthly * 12) : form.amc })
  const statuses = LEAD_STATUSES.filter((s) => s.key !== 'onboarded' || form.status === 'onboarded')
  const showLost = form.status === 'unlikely' || form.status === 'lost'

  return (
    <Modal
      open={isOpen}
      onClose={requestClose}
      title={isEdit ? 'Edit lead' : 'Create new lead'}
      size="lg"
      footer={
        <>
          <button type="button" onClick={requestClose} className="btn-secondary mr-auto">Cancel</button>
          <BlockedHint reason={blocked} />
          <button type="submit" form="lead-form" className="btn-primary" disabled={Boolean(blocked)} title={blocked || undefined}>
            {isEdit ? 'Save changes' : 'Create lead'}
          </button>
        </>
      }
    >
      <form id="lead-form" noValidate onSubmit={handleSubmit} onKeyDown={onKeyDown}
            className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <FormSection label="Company" first>
            <FormRow>
              <FormField label="Company" error={liveErrors.company} required>
                <input id="lead-company" className="input-base" placeholder="Company name"
                       value={form.company} onChange={set('company')} />
              </FormField>
              <FormField label="Industry">
                <input className="input-base" placeholder="e.g. Garments" value={form.industry} onChange={set('industry')} />
              </FormField>
            </FormRow>
            <FormRow>
              <FormField label="Address">
                <input className="input-base" placeholder="Office address" value={form.address} onChange={set('address')} />
              </FormField>
              <FormField label="Headcount" error={liveErrors.headcount}>
                <input id="lead-headcount" type="number" min="0" step="1" inputMode="numeric"
                       className="input-base tabular-nums" placeholder="Employees"
                       value={form.headcount} onChange={set('headcount')} />
              </FormField>
            </FormRow>
          </FormSection>

          <FormSection label="Contact">
            <FormRow>
              <FormField label="Full name" error={liveErrors.name} required>
                <input id="lead-name" className="input-base" placeholder="Contact person"
                       value={form.name} onChange={set('name')} />
              </FormField>
              <FormField label="Designation">
                <input className="input-base" placeholder="e.g. Head of HR"
                       value={form.designation} onChange={set('designation')} />
              </FormField>
            </FormRow>
            <FormRow>
              <FormField label="Phone">
                <input type="tel" className="input-base" placeholder="Phone number"
                       value={form.phone} onChange={set('phone')} />
              </FormField>
              <FormField label="Email" error={liveErrors.email}>
                <input id="lead-email" type="email" className="input-base" placeholder="name@example.com"
                       value={form.email} onChange={set('email')} />
              </FormField>
            </FormRow>
          </FormSection>

          <FormSection label="Source and owner">
            <FormRow>
              <FormField label="Source">
                <select className="input-base" value={form.source} onChange={set('source')}>
                  {/* A source from before the list changed still shows, so an
                      edit does not silently swap it for the first option. */}
                  {(SOURCES.includes(form.source) || !form.source ? SOURCES : [...SOURCES, form.source])
                    .map((s) => <option key={s}>{s}</option>)}
                </select>
              </FormField>
              <FormField label="Priority">
                <select className="input-base" value={form.priority} onChange={set('priority')}>
                  {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </FormField>
            </FormRow>
            {sourceHasDetail(form.source) && (
              <FormField label={SOURCE_DETAIL_LABELS[form.source]} hint="Optional">
                <input className="input-base" value={form.sourceOther} onChange={set('sourceOther')} />
              </FormField>
            )}
            <AssignedManagerField id="lead-assignee" value={manager} onChange={setManager} error={liveErrors.assignee} />
          </FormSection>

          <FormSection label="Interest">
            <FormField label="Modules">
              {/* className is explicit: FormField would otherwise give this wrapper `input-base`. */}
              <div className="w-full">
                <ModulePicker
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
            <FormField label="Scope of customization">
              <textarea className="input-base resize-none" rows={2}
                        placeholder="Custom work the client has asked for…"
                        value={form.scopeOfCustomization} onChange={set('scopeOfCustomization')} />
            </FormField>
          </FormSection>

          <FormSection label="Offer">
            <SegmentedField label="Pricing mode" value={form.pricingMode}
              onChange={(v) => setForm((f) => ({ ...f, pricingMode: v || f.pricingMode }))}
              options={[['flat_tier', 'Flat price (tier)'], ['per_employee', 'Per employee']]} />
            <FormRow>
              <FormField label="One-time cost — OTC (BDT)">
                <input type="number" min="0" className="input-base tabular-nums"
                       placeholder="0" value={form.otc} onChange={set('otc')} />
              </FormField>
              <FormField label="Recurring type">
                <div className="w-full">
                  <SegmentedField label="Recurring type" value={form.recurringType}
                    onChange={(v) => setForm((f) => ({ ...f, recurringType: v || f.recurringType }))}
                    options={[['mmc', 'Monthly'], ['amc', 'Annual']]} />
                </div>
              </FormField>
            </FormRow>
            {perEmployee ? (
              <FormField label="Rate per employee per month (BDT)" error={liveErrors.ratePerEmployee}
                         hint="MMC = rate × headcount, worked out when you save. It does not follow later headcount changes.">
                <input type="number" min="0" className="input-base tabular-nums" placeholder="0"
                       value={form.ratePerEmployee} onChange={set('ratePerEmployee')} />
              </FormField>
            ) : (
              <FormField label={isAmc ? 'AMC — annual (BDT/yr)' : 'MMC — monthly (BDT/mo)'}>
                <input type="number" min="0" className="input-base tabular-nums" placeholder="0"
                       value={isAmc ? form.amc : form.mmc} onChange={set(isAmc ? 'amc' : 'mmc')} />
              </FormField>
            )}
            <FormRow>
              <FormField label="Billing starts after (months)" hint="0 = from the contract start.">
                <input type="number" min="0" step="1" className="input-base tabular-nums" placeholder="0"
                       value={form.billingStartOffsetMonths} onChange={set('billingStartOffsetMonths')} />
              </FormField>
              <FormField label={LEAD_VALUE_LABEL} hint={LEAD_VALUE_FORMULA}>
                <input readOnly tabIndex={-1} className="input-base tabular-nums bg-gray-50 text-gray-700"
                       value={annualised > 0 ? `৳${annualised.toLocaleString('en-BD')}` : '—'} aria-label={LEAD_VALUE_LABEL} />
              </FormField>
            </FormRow>
          </FormSection>

          <FormSection label="Proposal">
            <FormRow>
              <FormField label="Proposal sent on">
                <DateField className="input-base" value={form.proposalSentDate} onChange={set('proposalSentDate')} />
              </FormField>
              <FormField label="Proposal version">
                <input className="input-base" placeholder="e.g. v2" value={form.proposalVersion} onChange={set('proposalVersion')} />
              </FormField>
            </FormRow>
          </FormSection>

          <FormSection label="Pipeline">
            {/* step099: Lead Status. New leads start Active. Onboarded is set only by converting the lead. */}
            <FormField label="Status" hint="Onboarded is set automatically when the lead is converted to a client.">
              <select className="input-base" value={form.status} onChange={set('status')}>
                {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </FormField>
            {showLost && (
              <FormRow>
                <FormField label="Reason (optional)">
                  <select className="input-base" value={form.lostReason} onChange={set('lostReason')}>
                    <option value="">—</option>
                    {LOST_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </FormField>
                <FormField label="Note (optional)">
                  <input className="input-base" value={form.lostReasonNote} onChange={set('lostReasonNote')} />
                </FormField>
              </FormRow>
            )}
            {/* Stage: hidden while LEADS_STAGE_ENABLED is false. */}
            {LEADS_STAGE_ENABLED && (
              <FormField label="Stage">
                <select className="input-base" value={form.stage} onChange={set('stage')}>
                  {STAGES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </FormField>
            )}
            <p className="text-xs text-gray-500">Next follow-up: set it from “Add activity” on the lead page, as before.</p>
          </FormSection>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default LeadFormModal
