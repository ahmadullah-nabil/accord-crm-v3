// ─── lib/leadForm.js ──────────────────────────────────────────────────────────
// step115b Batch 4. The lead form's pure parts, lifted unchanged out of the old lead form modal (deleted) so the full-page form
// (pages/LeadFormPage.jsx) and the tests share ONE copy: the empty form, loading an existing lead into form state,
// the validation rules, and the save payload. Nothing here is new behaviour.
import { DEFAULT_LEAD_STATUS } from './leadStatus.js'
import { hasManager, managerColumns, selectionFromRow } from './managers.js'
import { mmcFromRate, r2 } from './commercialTerms.js'
import { sourceHasDetail } from './leadSources.js'
import { parseCustomModules } from './modules.js'
import { valueForSave } from './leadValue.js'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const WHOLE_RE = /^\d+$/

export const EMPTY_LEAD_FORM = {
  name: '', designation: '', company: '', headcount: '', email: '', phone: '',
  stage: 'New', priority: 'Medium',
  status: DEFAULT_LEAD_STATUS,
  source: 'Web Search', sourceOther: '', assignee: '',
  // the form holds modules SPLIT, the database holds them JOINED
  modules: [], customModules: '',
  otc: '', mmc: '',
  recurringType: 'mmc', amc: '',
  scopeOfCustomization: '',
  industry: '', address: '', pricingMode: 'flat_tier', ratePerEmployee: '', billingStartOffsetMonths: '',
  proposalSentDate: '', proposalVersion: '', lostReason: '', lostReasonNote: '',
  notes: '', tags: [],
}

/** Existing lead -> form state + the manager selection (same as the modal's load effect). */
export function formFromLead(existingLead, { splitModules, members = [] }) {
  const { known, custom } = splitModules(existingLead.modules || [])
  const form = {
    ...EMPTY_LEAD_FORM,
    ...existingLead,
    modules: known,
    customModules: custom.join(', '),
    otc: String(existingLead.otc ?? ''),
    mmc: String(existingLead.mmc ?? ''),
    amc: String(existingLead.amc ?? ''),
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
  let manager = selectionFromRow(existingLead)
  // An older lead has only the legacy assignee name: pick the matching member.
  if (!manager.value && existingLead.assignee) {
    const m = members.find((x) => (x.name || '').trim().toLowerCase() === String(existingLead.assignee).trim().toLowerCase())
    if (m) manager = { value: m.id, other: '' }
  }
  return { form, manager }
}

export const headcountOf = (form) => (form.headcount.trim() && WHOLE_RE.test(form.headcount.trim()) ? parseInt(form.headcount.trim(), 10) : null)

/** The rules, unchanged. Returns { field: message }. */
export function validateLead(form, manager) {
  const e = {}
  const perEmployee = form.pricingMode === 'per_employee'
  const hc = headcountOf(form)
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

/** The object handed to addLead / updateLead, exactly as the modal built it. */
export function buildLeadPayload(form, manager, members, existingLead) {
  const perEmployee = form.pricingMode === 'per_employee'
  const isAmc = form.recurringType === 'amc'
  const hc = headcountOf(form)
  // MMC follows the rate at SAVE time only (rate x headcount); it does not follow later headcount changes.
  const monthly = perEmployee ? mmcFromRate(form.ratePerEmployee, hc) : Number(form.mmc) || 0
  const annual  = perEmployee ? r2(monthly * 12) : Number(form.amc) || 0
  const lostStatus = form.status === 'unlikely' || form.status === 'lost'

  const payload = {
    ...form,
    value: valueForSave({ ...form, mmc: monthly, amc: annual }, existingLead),
    email: form.email.trim() || null,
    modules: Array.from(new Set([...form.modules, ...parseCustomModules(form.customModules)])),
    otc: Number(form.otc) || 0,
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
    ...managerColumns(manager, members),
  }
  delete payload.customModules   // form-only field; there is no such column
  // Onboarded is set only by conversion; the form never writes it.
  if (payload.status === 'onboarded' && !(existingLead && existingLead.status === 'onboarded')) payload.status = DEFAULT_LEAD_STATUS
  return payload
}

/** Billing-starts choices (a whole number of months; '' = not set). Keeps an out-of-range stored value selectable. */
export function billingStartOptions(current) {
  const opts = [['', 'Not set'], ['0', 'From the contract start']]
  for (let m = 1; m <= 12; m++) opts.push([String(m), `${m} month${m === 1 ? '' : 's'} after go-live`])
  if (current !== '' && current != null && !opts.some(([v]) => v === String(current))) opts.push([String(current), `${current} months after go-live`])
  return opts
}
