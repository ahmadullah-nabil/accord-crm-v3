// ─── LeadFormPage ─────────────────────────────────────────────────────────────
// step115b Batch 4. /leads/new and /leads/:id/edit as the FULL PAGE drawn in design-reference/lead-form.html
// (it replaces the old lead form modal, now deleted; the fields, rules and save payload are the same, see lib/leadForm.js).
//
//   breadcrumb · title + Cancel / Save lead · cards: Company, Contact person, Source and owner, Interest, Offer,
//   Proposal (optional), Pipeline status · Cancel / Save lead again at the bottom.
//
// Required-field errors sit under the field (red text, red border) once the field was left or Save was pressed.
// The Save button is no longer greyed out while something is missing: pressing it shows what is missing.
// Save keeps the old optimistic store actions (addLead / updateLead). They return nothing, so a failed save is read
// from the store flag they set (the modal used to re-open); here the page stays and says so.
// Cancel / a finished save go back to where the person came from (router history), else to the list / the lead.
import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { useLeadsStore, STAGES, PRIORITIES, SOURCES } from '../stores/leadsStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadPermissions } from '../hooks/usePermissions.js'
import { useAssignableMembers } from '../hooks/useTeam.js'
import { useOrgModules } from '../hooks/useOrgModules.js'
import { getLeadById } from '../services/leadsService.js'
import { isConvertedLead } from '../lib/leadScope.js'
import { LEADS_STAGE_ENABLED } from '../lib/leadsConfig.js'
import { LEAD_STATUSES, LOST_REASONS } from '../lib/leadStatus.js'
import { SOURCE_DETAIL_LABELS, sourceHasDetail } from '../lib/leadSources.js'
import { mmcFromRate, r2 } from '../lib/commercialTerms.js'
import { computeLeadValue } from '../lib/leadValue.js'
import {
  EMPTY_LEAD_FORM, formFromLead, validateLead, buildLeadPayload, headcountOf, billingStartOptions,
} from '../lib/leadForm.js'
import { FormField, SelectControl } from '../components/ui/FormKit.jsx'
import { AssignedManagerField } from '../components/ui/AssignedManagerField.jsx'
import { DateField } from '../components/ui/DateField.jsx'
import { ErrorCard, LoadingCard, NotFoundCard } from '../components/ui/StateCards.jsx'
import { useConfirm } from '../hooks/useConfirm.js'
import { UNSAVED_CHANGES } from '../lib/confirmCore.js'
import { toast } from '../stores/toastStore.js'
import { getOfferVersions, reviseLeadOffer } from '../services/leadOffersService.js'
import { currentVersion, offerOfPayload, offerDiffers, payloadFromOffer } from '../lib/leadOffer.js'

const FIELD_ORDER = ['company', 'headcount', 'name', 'email', 'assignee', 'ratePerEmployee']
const CARD = 'bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4'
const GRID2 = 'grid grid-cols-1 sm:grid-cols-2 gap-4'
const GRID3 = 'grid grid-cols-1 sm:grid-cols-3 gap-4'
const NOTE = 'text-ds-12.5 text-gray-500'

function Card({ title, aside, children }) {
  return (
    <section className={CARD}>
      <div className="text-base font-bold">{title}{aside && <span className="font-medium text-gray-500 text-[13px]"> {aside}</span>}</div>
      {children}
    </section>
  )
}

/** Radio choices drawn as pills (pricing mode, status). */
function RadioPills({ label, value, onChange, options, hint }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0" role="radiogroup" aria-label={label}>
      <span className="text-ds-13 font-semibold text-gray-900">{label}</span>
      <div className="flex gap-2.5 flex-wrap">
        {options.map(([v, text]) => {
          const on = value === v
          return (
            <button key={v} type="button" role="radio" aria-checked={on} onClick={() => onChange(v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-ds-13.5 ${on
                ? 'border-[#0E7C6B] bg-[#E3F3F0] font-semibold text-[#0B6556]'
                : 'border-gray-300 bg-white font-medium text-gray-600 hover:bg-gray-50'}`}>
              <span aria-hidden="true"
                className={`w-4 h-4 rounded-full border-2 box-border ${on
                  ? 'border-[#0E7C6B] bg-[radial-gradient(#0E7C6B_45%,#fff_50%)]'
                  : 'border-faint bg-white'}`} />
              {text}
            </button>
          )
        })}
      </div>
      {hint && <p className={NOTE}>{hint}</p>}
    </div>
  )
}

function ModuleChips({ options, selected, onToggle }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span className="text-ds-13 font-semibold text-gray-900">Modules</span>
      <div className="flex gap-2 flex-wrap">
        {options.map((m) => {
          const on = selected.includes(m.name)
          return (
            <button key={m.name} type="button" aria-pressed={on} onClick={() => onToggle(m.name)}
              className={`px-3.5 py-2 rounded-full border text-ds-13.5 ${on
                ? 'bg-[#E3F3F0] text-[#0B6556] font-semibold border-[#0E7C6B]'
                : 'bg-white text-gray-600 font-medium border-gray-300 hover:bg-gray-50'}`}>
              {m.name}{m.archived ? ' (archived)' : ''}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function LeadFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const ask = useConfirm()
  const { leads, isLoading, initialize, addLead, updateLead } = useLeadsStore()
  const { members } = useAssignableMembers()
  const { getSelectableModules, splitModules } = useOrgModules()
  const me = useAuthStore((s) => s.user)

  // Cold arrival (pasted link, refresh): the store may be empty.
  useEffect(() => { if (useLeadsStore.getState().leads.length === 0) initialize() }, [initialize])

  // A converted lead is not in the store but can be opened by id (read-only: it cannot be edited).
  const storeLead = isEdit ? leads.find((l) => l.id === id) ?? null : null
  const [direct, setDirect] = useState({ id: null, lead: null, done: false })
  useEffect(() => {
    if (!isEdit || storeLead || isLoading) return undefined
    let alive = true
    getLeadById(id)
      .then((row) => { if (alive) setDirect({ id, lead: row, done: true }) })
      .catch(() => { if (alive) setDirect({ id, lead: null, done: true }) })
    return () => { alive = false }
  }, [isEdit, id, storeLead, isLoading])
  const lead = storeLead ?? (direct.id === id ? direct.lead : null)
  const lookedUp = direct.id === id && direct.done
  const perms = useLeadPermissions(lead)

  const [form, setForm] = useState(EMPTY_LEAD_FORM)
  const [manager, setManager] = useState({ value: '', other: '' })
  const [submitTried, setSubmitTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const initial = useRef(JSON.stringify({ f: EMPTY_LEAD_FORM, m: { value: '', other: '' } }))
  const loadedFor = useRef(null)

  // Edit: load the lead into the form once (per lead id).
  useEffect(() => {
    if (!isEdit || !lead || loadedFor.current === lead.id) return
    loadedFor.current = lead.id
    const { form: f, manager: m } = formFromLead(lead, { splitModules, members })
    setForm(f); setManager(m)
    initial.current = JSON.stringify({ f, m })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, lead?.id])
  // A lead with only the legacy assignee name: pick the matching member once the member list arrives.
  useEffect(() => {
    if (!isEdit || !lead || manager.value || manager.other || !lead.assignee || members.length === 0) return
    const m = members.find((x) => (x.name || '').trim().toLowerCase() === String(lead.assignee).trim().toLowerCase())
    if (m) { const sel = { value: m.id, other: '' }; setManager(sel); initial.current = JSON.stringify({ ...JSON.parse(initial.current), m: sel }) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, lead?.id, members.length])
  // Create: the default manager is me, once the member list is known.
  useEffect(() => {
    if (isEdit || manager.value || !me?.id || !members.some((m) => m.id === me.id)) return
    const sel = { value: me.id, other: '' }
    setManager(sel)
    initial.current = JSON.stringify({ ...JSON.parse(initial.current), m: sel })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, me?.id, members.length])

  const dirty = JSON.stringify({ f: form, m: manager }) !== initial.current
  const errors = validateLead(form, manager)
  const perEmployee = form.pricingMode === 'per_employee'
  const isAmc = form.recurringType === 'amc'
  const hc = headcountOf(form)

  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(isEdit ? `/leads/${id}` : '/leads')
  }
  const cancel = async () => {
    if (dirty && !(await ask(UNSAVED_CHANGES))) return
    goBack()
  }

  const submit = async (e) => {
    e?.preventDefault?.()
    if (saving) return
    const errs = validateLead(form, manager)
    if (Object.keys(errs).length) {
      setSubmitTried(true)
      const first = FIELD_ORDER.find((k) => errs[k])
      if (first) document.getElementById(`lead-${first}`)?.focus()
      return
    }
    setSaving(true); setSaveFailed(false)
    const payload = buildLeadPayload(form, manager, members, lead)
    // step117a: an edited offer or proposal is a NEW version (the old one stays as it was). The revision runs BEFORE the lead is
    // saved, so a lead that only has its old columns gets its real v1 from the values they held before this edit.
    if (isEdit) {
      try {
        const before = currentVersion(await getOfferVersions(lead.id), lead)
        const after = offerOfPayload(payload)
        if (before && offerDiffers(before, after)) await reviseLeadOffer(lead.id, payloadFromOffer(after))
      } catch (err) {
        toast.error(err?.message ?? 'Could not record the new offer version.')
        setSaving(false); setSaveFailed(true)
        return
      }
    }
    if (isEdit) await updateLead(lead.id, payload)
    else await addLead(payload)
    // The store actions re-open the old modal flag when the save fails.
    const st = useLeadsStore.getState()
    const failed = isEdit ? st.editModalOpen : st.addModalOpen
    if (failed) {
      if (isEdit) st.closeEditModal(); else st.closeAddModal()
      setSaving(false); setSaveFailed(true)
      return
    }
    goBack()
  }

  // Enter in a single-line input must not submit by accident; Ctrl/Cmd+Enter does.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); submit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  const fe = (field) => ({ error: errors[field], submitTried })

  const crumb = (name) => (
    <div className="text-[13px] text-gray-500">
      <Link to="/leads" className="font-semibold text-teal-600 hover:text-teal-700">Leads</Link>{name ? ` / ${name}` : ''}
    </div>
  )
  const frame = (children) => <div className="flex flex-col gap-4 max-w-[1600px]">{children}</div>

  // ── States (states.html) ──
  if (isEdit && !lead) {
    if (isLoading || !lookedUp) return frame(<>{crumb()}<LoadingCard className="max-w-[420px]" /></>)
    return frame(<>{crumb()}<NotFoundCard className="max-w-[420px]" title="This lead was not found" actionLabel="Back to leads" onAction={() => navigate('/leads')} /></>)
  }
  if (isEdit && (isConvertedLead(lead) || !perms.canEdit)) {
    return frame(<>{crumb(lead.company || lead.name)}<NotFoundCard className="max-w-[420px]" title="This lead cannot be edited"
      description={isConvertedLead(lead) ? 'It has been converted to a client.' : 'You do not have access to edit it.'}
      actionLabel="Back to the lead" onAction={() => navigate(`/leads/${lead.id}`)} /></>)
  }

  // The live derived value. Same helper the save uses.
  const liveMonthly = perEmployee ? mmcFromRate(form.ratePerEmployee, hc) : Number(form.mmc) || 0
  const annualised = computeLeadValue({ ...form, mmc: liveMonthly, amc: perEmployee ? r2(liveMonthly * 12) : form.amc })
  const statuses = LEAD_STATUSES.filter((s) => s.key !== 'onboarded' || form.status === 'onboarded').map((s) => [s.key, s.key === 'lost' ? 'Lost' : s.label])
  const showLost = form.status === 'unlikely' || form.status === 'lost'
  const moduleOptions = getSelectableModules(form.modules)
  const toggleModule = (m) => setForm((f) => ({ ...f, modules: f.modules.includes(m) ? f.modules.filter((x) => x !== m) : [...f.modules, m] }))
  const title = isEdit ? 'Edit lead' : 'New lead'

  const actionButtons = (
    <div className="flex gap-2.5">
      <button type="button" className="btn-secondary" onClick={cancel}>Cancel</button>
      <button type="submit" form="lead-form" className="btn-primary" disabled={saving}>Save lead</button>
    </div>
  )

  return frame(
    <>
      {crumb(title)}
      <div className="flex items-center justify-between">
        <h1 className="m-0 text-[24px] font-bold">{title}</h1>
        {actionButtons}
      </div>
      {saveFailed && (
        <ErrorCard title="We could not save this lead" description="Check your connection and try again. Nothing was changed." />
      )}
      <form id="lead-form" noValidate onSubmit={submit} onKeyDown={onKeyDown} className="flex flex-col gap-4">
        <Card title="Company">
          <div className={GRID2}>
            <FormField label="Company name" required {...fe('company')}>
              <input id="lead-company" className="input-base" placeholder="Company name" value={form.company} onChange={set('company')} />
            </FormField>
            <FormField label="Industry">
              <input className="input-base" placeholder="e.g. Telecom" value={form.industry} onChange={set('industry')} />
            </FormField>
          </div>
          <FormField label="Address">
            <input className="input-base" placeholder="Office address" value={form.address} onChange={set('address')} />
          </FormField>
        </Card>

        <Card title="Contact person">
          <div className={GRID2}>
            <FormField label="Name" required {...fe('name')}>
              <input id="lead-name" className="input-base" placeholder="Full name" value={form.name} onChange={set('name')} />
            </FormField>
            <FormField label="Designation">
              <input className="input-base" placeholder="e.g. Head of HR" value={form.designation} onChange={set('designation')} />
            </FormField>
          </div>
          <div className={GRID2}>
            <FormField label="Phone">
              <input type="tel" className="input-base" placeholder="+880" value={form.phone} onChange={set('phone')} />
            </FormField>
            <FormField label="Email" {...fe('email')}>
              <input id="lead-email" type="email" className="input-base" placeholder="name@company.com" value={form.email} onChange={set('email')} />
            </FormField>
          </div>
        </Card>

        <Card title="Source and owner">
          <div className={GRID3}>
            <FormField label="Source">
              <SelectControl className="input-base" value={form.source} onChange={set('source')}>
                {/* A source from before the list changed still shows, so an edit does not silently swap it. */}
                {(SOURCES.includes(form.source) || !form.source ? SOURCES : [...SOURCES, form.source]).map((s) => <option key={s}>{s}</option>)}
              </SelectControl>
            </FormField>
            <AssignedManagerField id="lead-assignee" value={manager} onChange={setManager}
              hint="Pick a CRM user, or Other to type a name." {...fe('assignee')} />
            <FormField label="Priority">
              <SelectControl className="input-base" value={form.priority} onChange={set('priority')}>
                {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </SelectControl>
            </FormField>
          </div>
          {sourceHasDetail(form.source) && (
            <FormField label={SOURCE_DETAIL_LABELS[form.source]}>
              <input className="input-base" value={form.sourceOther} onChange={set('sourceOther')} />
            </FormField>
          )}
        </Card>

        <Card title="Interest">
          <div className="flex flex-col gap-2.5">
            <ModuleChips options={moduleOptions} selected={form.modules} onToggle={toggleModule} />
            <input className="input-base" placeholder="Anything else — comma-separated" aria-label="Other modules"
                   value={form.customModules} onChange={set('customModules')} />
          </div>
          <div className={GRID2}>
            <FormField label="Headcount" {...fe('headcount')}>
              <input id="lead-headcount" type="number" min="0" step="1" inputMode="numeric" className="input-base tabular-nums"
                     placeholder="e.g. 250" value={form.headcount} onChange={set('headcount')} />
            </FormField>
            <FormField label="Scope of customization">
              <textarea className="input-base resize-none" rows={2} placeholder="Anything custom they asked for"
                        value={form.scopeOfCustomization} onChange={set('scopeOfCustomization')} />
            </FormField>
          </div>
        </Card>

        <Card title="Offer">
          <RadioPills label="Pricing mode" value={form.pricingMode}
            onChange={(v) => setForm((f) => ({ ...f, pricingMode: v }))}
            options={[['flat_tier', 'Flat tier'], ['per_employee', 'Per employee']]} />
          <div className={GRID3}>
            <FormField label="One-time cost (BDT)">
              <input type="number" min="0" className="input-base tabular-nums" placeholder="0" value={form.otc} onChange={set('otc')} />
            </FormField>
            {perEmployee ? (
              <FormField label="Rate per employee per month (BDT)" {...fe('ratePerEmployee')}>
                <input id="lead-ratePerEmployee" type="number" min="0" className="input-base tabular-nums" placeholder="0"
                       value={form.ratePerEmployee} onChange={set('ratePerEmployee')} />
              </FormField>
            ) : (
              <FormField label="Monthly (MMC) or Annual (AMC)">
                <input type="number" min="0" className="input-base tabular-nums" placeholder="0"
                       value={isAmc ? form.amc : form.mmc} onChange={set(isAmc ? 'amc' : 'mmc')} />
              </FormField>
            )}
            <FormField label="Recurring type">
              <SelectControl className="input-base" value={form.recurringType} onChange={set('recurringType')}>
                <option value="mmc">Monthly</option>
                <option value="amc">Annual</option>
              </SelectControl>
            </FormField>
          </div>
          <div className="w-full sm:w-1/3">
            <FormField label="Billing starts">
              <SelectControl className="input-base" value={form.billingStartOffsetMonths} onChange={set('billingStartOffsetMonths')}>
                {billingStartOptions(form.billingStartOffsetMonths).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
              </SelectControl>
            </FormField>
          </div>
          <p className={NOTE}>With Per employee: a rate per employee box replaces the monthly amount. Monthly = rate x headcount, saved when you save.</p>
          <div className="bg-gray-50 rounded-xl px-3.5 py-3 text-ds-13.5" aria-live="polite">
            Total value, derived: <b>BDT {annualised.toLocaleString('en-US')}</b> ({isAmc ? 'one-time + annual' : 'one-time + 12 x monthly'})
          </div>
        </Card>

        <Card title="Proposal" aside="(optional)">
          <div className={GRID2}>
            <FormField label="Date sent">
              <DateField className="input-base" value={form.proposalSentDate} onChange={set('proposalSentDate')} />
            </FormField>
            <FormField label="Version">
              <input className="input-base" placeholder="e.g. V2" value={form.proposalVersion} onChange={set('proposalVersion')} />
            </FormField>
          </div>
          <p className={NOTE}>No expiry date. Record a new version when you send a revised proposal.</p>
        </Card>

        <Card title="Pipeline status">
          <RadioPills label="Status" value={form.status}
            onChange={(v) => setForm((f) => ({ ...f, status: v }))}
            options={statuses}
            hint="Onboarded is set only by converting the lead to a client." />
          {showLost && (
            <div className="bg-chip-red-bg rounded-xl p-3.5 flex flex-col gap-2.5">
              <div className={GRID2}>
                <FormField label="Reason">
                  <SelectControl className="input-base" value={form.lostReason} onChange={set('lostReason')}>
                    <option value="">Select a reason</option>
                    {LOST_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </SelectControl>
                </FormField>
                <FormField label="Note">
                  <input className="input-base" placeholder="One line on what happened" value={form.lostReasonNote} onChange={set('lostReasonNote')} />
                </FormField>
              </div>
            </div>
          )}
          {/* Stage: hidden while LEADS_STAGE_ENABLED is false. */}
          {LEADS_STAGE_ENABLED && (
            <FormField label="Stage">
              <SelectControl className="input-base" value={form.stage} onChange={set('stage')}>
                {STAGES.map((s) => <option key={s}>{s}</option>)}
              </SelectControl>
            </FormField>
          )}
        </Card>

        <div className="flex justify-end items-center gap-2.5 pt-3.5 pb-1.5">
          <button type="button" className="btn-secondary" onClick={cancel}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>Save lead</button>
        </div>
      </form>
    </>,
  )
}

export default LeadFormPage
