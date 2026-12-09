// ─── clientCore (step114) ────────────────────────────────────────────────────
// Pure logic for the client fields shared by the manual "Add client" form, the convert
// dialog and Edit client: required fields, the contract term choice (no default) and the
// auto-calculated contract end date that stops following start/term once edited by hand.
import { contractEndDate } from './commercialTerms.js'
import { managerRpc, managerColumns, hasManager, selectionFromRow } from './managers.js'
import { parseCustomModules } from './modules.js'

export const TERM_CHOICES = ['12', '24', '36', 'custom']

export function emptyCore() {
  return {
    name: '', industry: '', address: '', subdomain: '', manager: { value: '', other: '' },
    signingDate: '', startDate: '', termChoice: '', termCustom: '', endDate: '', endManual: false,
    modules: [], customModules: '', notes: '',
  }
}

/** The chosen term in months, or null (nothing chosen / custom box empty or invalid). */
export function termMonthsOf(core) {
  const raw = core.termChoice === 'custom' ? core.termCustom : core.termChoice
  const n = Number(raw)
  return raw !== '' && Number.isInteger(n) && n >= 1 && n <= 120 ? n : null
}

/** Apply a change; the end date follows start + term until the user edits it by hand. */
export function applyCoreChange(core, patch) {
  const next = { ...core, ...patch }
  if ('endDate' in patch && !('endManual' in patch)) next.endManual = true
  const drives = 'startDate' in patch || 'termChoice' in patch || 'termCustom' in patch
  if (drives && !next.endManual) next.endDate = contractEndDate(next.startDate, termMonthsOf(next)) ?? ''
  return next
}

/** Term choice for a stored month count (12/24/36 are presets; anything else is Custom). */
export function termChoiceFor(months) {
  if (months == null || months === '') return { termChoice: '', termCustom: '' }
  return TERM_CHOICES.includes(String(months)) && String(months) !== 'custom'
    ? { termChoice: String(months), termCustom: '' } : { termChoice: 'custom', termCustom: String(months) }
}

/** Core values from a stored client. A stored end date that differs from start + term counts as hand-edited. */
export function coreFromClient(c, splitModules) {
  const { known, custom } = splitModules ? splitModules(c.modules || []) : { known: c.modules || [], custom: [] }
  const base = {
    ...emptyCore(), name: c.name ?? '', industry: c.industry ?? '', address: c.address ?? '', subdomain: c.subdomain ?? '',
    manager: selectionFromRow(c), signingDate: c.signingDate ?? '', startDate: c.contractStartDate ?? '',
    ...termChoiceFor(c.termMonths), endDate: c.contractEndDate ?? '', modules: known, customModules: custom.join(', '), notes: c.notes ?? '',
  }
  base.endManual = Boolean(base.endDate) && base.endDate !== (contractEndDate(base.startDate, termMonthsOf(base)) ?? '')
  return base
}

/** Convert dialog: company, contact-ish text, industry, address, modules from the lead. No dates, no term. */
export function coreFromLead(lead, splitModules) {
  const { known, custom } = splitModules ? splitModules(lead?.modules || []) : { known: lead?.modules || [], custom: [] }
  return {
    ...emptyCore(), name: lead?.company || lead?.name || '', industry: lead?.industry ?? '', address: lead?.address ?? '',
    manager: selectionFromRow(lead), modules: known, customModules: custom.join(', '),
  }
}

export const modulesOf = (core) => Array.from(new Set([...core.modules, ...parseCustomModules(core.customModules)]))

/** Messages for everything required to save (company, manager, signing, start, term, end, modules). */
export function coreProblems(core) {
  const out = {}
  if (!core.name.trim()) out.name = 'Company name is required'
  if (!hasManager(core.manager)) out.manager = 'Assigned manager is required'
  if (!core.signingDate) out.signingDate = 'Signing date is required'
  if (!core.startDate) out.startDate = 'Contract start date is required'
  if (termMonthsOf(core) === null) out.term = core.termChoice === 'custom' ? 'Enter the term in months (1 to 120)' : 'Choose the contract term'
  if (!core.endDate) out.endDate = 'Contract end date is required'
  else if (core.startDate && core.endDate < core.startDate) out.endDate = 'The end date cannot be before the start date'
  if (!modulesOf(core).length) out.modules = 'Choose at least one module'
  return out
}

/** The client json for the RPCs (the database sets `assignee` from the chosen member itself). */
export function coreRpc(core, extra = {}) {
  return {
    name: core.name.trim(), industry: core.industry.trim() || null, address: core.address.trim() || null,
    subdomain: core.subdomain.trim() || null, signing_date: core.signingDate || null,
    contract_start_date: core.startDate || null, term_months: termMonthsOf(core), contract_end_date: core.endDate || null,
    modules: modulesOf(core), notes: core.notes.trim() || null, ...managerRpc(core.manager), ...extra,
  }
}

/** Edit client: camelCase payload for toDb(); manager columns + legacy assignee come from ONE helper. */
export function coreUpdate(core, members) {
  return {
    name: core.name.trim(), industry: core.industry, address: core.address, subdomain: core.subdomain,
    signingDate: core.signingDate, contractStartDate: core.startDate, termMonths: termMonthsOf(core), contractEndDate: core.endDate,
    modules: modulesOf(core), notes: core.notes, ...managerColumns(core.manager, members),
  }
}
