// ─── lib/leadForm.js ──────────────────────────────────────────────────────────
// step115b Batch 4. The lead form's pure parts, lifted unchanged out of the old lead form modal (deleted) so the full-page form
// (pages/LeadFormPage.jsx) and the tests share ONE copy: the empty form, loading an existing lead into form state,
// the validation rules, and the save payload. Nothing here is new behaviour.
import { DEFAULT_LEAD_STATUS } from './leadStatus.js'
import { hasManager, managerColumns, selectionFromRow } from './managers.js'
import { sourceHasDetail } from './leadSources.js'
import { parseCustomModules } from './modules.js'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const WHOLE_RE = /^\d+$/

export const EMPTY_LEAD_FORM = {
  name: '', designation: '', company: '', headcount: '', email: '', phone: '',
  stage: 'New', priority: 'Medium',
  status: DEFAULT_LEAD_STATUS,
  source: 'Web Search', sourceOther: '', assignee: '',
  // the form holds modules SPLIT, the database holds them JOINED
  modules: [], customModules: '',
  scopeOfCustomization: '',
  industry: '', address: '', lostReason: '', lostReasonNote: '',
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
    email: existingLead.email ?? '',
    designation: existingLead.designation ?? '',
    headcount: existingLead.headcount == null ? '' : String(existingLead.headcount),
    sourceOther: existingLead.sourceOther ?? '',
    scopeOfCustomization: existingLead.scopeOfCustomization ?? '',
    industry: existingLead.industry ?? '',
    address: existingLead.address ?? '',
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
  if (!form.name.trim())    e.name     = 'Name is required'
  if (!form.company.trim()) e.company  = 'Company is required'
  if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address'
  if (form.headcount.trim() && !WHOLE_RE.test(form.headcount.trim())) e.headcount = 'Whole numbers only'
  if (!hasManager(manager)) e.assignee = 'Assigned manager is required'
  return e
}

/**
 * The object handed to addLead / updateLead. step117b: the form has NO offer section, so the payload never carries an offer
 * column (otc, mmc, amc, recurringType, value, pricingMode, ratePerEmployee, billingStartOffsetMonths, proposalSentDate,
 * proposalVersion). leadsService.toDb writes only the keys that are present, so saving the form cannot change a lead's offer,
 * and nothing here creates an offer version: offers are recorded from the lead page (Record offer / Revise offer).
 */
export const OFFER_KEYS = ['otc', 'mmc', 'amc', 'recurringType', 'value', 'pricingMode', 'ratePerEmployee', 'billingStartOffsetMonths', 'proposalSentDate', 'proposalVersion']

export function buildLeadPayload(form, manager, members, existingLead) {
  const hc = headcountOf(form)
  const lostStatus = form.status === 'unlikely' || form.status === 'lost'
  const rest = { ...form }
  for (const k of OFFER_KEYS) delete rest[k]   // an edited lead's own columns are spread into the form: they must not travel back

  const payload = {
    ...rest,
    email: form.email.trim() || null,
    modules: Array.from(new Set([...form.modules, ...parseCustomModules(form.customModules)])),
    scopeOfCustomization: form.scopeOfCustomization.trim() || null,
    sourceOther: sourceHasDetail(form.source) ? form.sourceOther.trim() || null : null,
    designation: form.designation.trim() || null,
    headcount: hc,
    industry: form.industry.trim() || null,
    address: form.address.trim() || null,
    lostReason: lostStatus ? form.lostReason || null : null,
    lostReasonNote: lostStatus ? form.lostReasonNote.trim() || null : null,
    ...managerColumns(manager, members),
  }
  delete payload.customModules   // form-only field; there is no such column
  // Onboarded is set only by conversion; the form never writes it.
  if (payload.status === 'onboarded' && !(existingLead && existingLead.status === 'onboarded')) payload.status = DEFAULT_LEAD_STATUS
  return payload
}
