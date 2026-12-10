// ─── Clients Service ──────────────────────────────────────────────────────────
//
// step071. All Supabase CRUD for public.clients (migration 032).
//
// EVERY FIELD IS OPTIONAL, AND A BLANK IS NULL.
// ─────────────────────────────────────────────
// toDb() converts every blank to null by TYPE, and never lets an empty string
// reach a UUID, DATE, NUMERIC or INTEGER column — Postgres rejects '' for all
// four ("invalid input syntax"), which is exactly the related_id bug this app
// has already been through once. Text blanks become null too, so "no value" has
// one representation in the database.
//
// toApp() keeps nulls as nulls for numeric, date and boolean fields. It does
// NOT coerce them to 0 / '' / false the way leadsService does, because here the
// difference matters: a missing rate must not read as a free client, and an
// unknown "Registered PF" must not read as "No".
//
// The monthly amount is NOT stored or mapped; see lib/clientPricing.js.
//
// RLS: tenant isolation is the RESTRICTIVE clients_tenant_isolation policy;
// writes are role-scoped by the 032 policies. org_id is never sent from here —
// the column DEFAULT (current_org_id()) fills it from the JWT.

import { defaultCurrency } from '../lib/companyDefaults.js'
import { supabase }        from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { getAllActiveTerms } from './commercialTermsService.js'
import { getAllHeadcountMonths } from './headcountService.js'
import { groupByClient, headcountForMonth, termsMonthlyForMonth, currentMonth } from '../lib/headcount.js'
import { pickTier } from '../lib/commercialTerms.js'
import { getOffboardings } from './clientOffboardingService.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// ── Blank-safe coercions (shared with the importer) ───────────────────────────
export const toText = (v) => {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}
export const toNumberOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(String(v).replace(/,/g, '').trim())
  return Number.isFinite(n) && n >= 0 ? n : null
}
export const toIntOrNull = (v) => {
  const n = toNumberOrNull(v)
  return n === null ? null : Math.round(n)
}
export const toUuidOrNull = (v) => (typeof v === 'string' && UUID_RE.test(v.trim()) ? v.trim() : null)
export const toDateOrNull = (v) => {
  if (typeof v !== 'string') return null
  const s = v.trim().slice(0, 10)
  if (!DATE_RE.test(s)) return null
  const d = new Date(`${s}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s
}
export const toBoolOrNull = (v) => {
  if (v === true || v === 'true' || v === 'yes')  return true
  if (v === false || v === 'false' || v === 'no') return false
  return null
}

// ── Field mappers ─────────────────────────────────────────────────────────────

export function toApp(row) {
  if (!row) return null
  return {
    id:               row.id,
    orgId:            row.org_id ?? null,
    createdAt:        row.created_at ?? null,
    updatedAt:        row.updated_at ?? null,

    name:             row.name ?? null,
    clientGroup:      row.client_group ?? null,
    status:           row.status ?? null,
    paymentStatus:    row.payment_status ?? null,
    assignee:         row.assignee ?? null,

    // [] rather than null so every consumer can .length / .map without a guard.
    modules:          Array.isArray(row.modules) ? row.modules : [],
    headcount:        row.headcount === null || row.headcount === undefined ? null : Number(row.headcount),

    visit:            row.visit ?? null,
    signingCeremony:  row.signing_ceremony ?? null,
    signingDate:      row.signing_date ?? null,
    registeredPf:     row.registered_pf ?? null,
    registeredGf:     row.registered_gf ?? null,
    usesFundMgmt:     row.uses_fund_mgmt ?? null,

    pricingModel:     row.pricing_model ?? null,
    ratePerEmployee:  row.rate_per_employee === null || row.rate_per_employee === undefined ? null : Number(row.rate_per_employee),
    fixedFee:         row.fixed_fee === null || row.fixed_fee === undefined ? null : Number(row.fixed_fee),
    monthlyOverride:  row.monthly_override === null || row.monthly_override === undefined ? null : Number(row.monthly_override),
    otc:              row.otc === null || row.otc === undefined ? null : Number(row.otc),
    currency:         row.currency ?? null,

    contactId:        row.contact_id ?? null,
    opportunityId:    row.opportunity_id ?? null,
    leadId:           row.lead_id ?? null,

    // step114
    industry:         row.industry ?? null,
    address:          row.address ?? null,
    assignedManagerUserId: row.assigned_manager_user_id ?? null,
    assignedManagerName:   row.assigned_manager_name ?? null,
    // The name to show: a typed ("Other") manager, else the legacy assignee text a member choice also writes.
    managerName:      row.assigned_manager_name || row.assignee || null,
    subdomain:        row.subdomain ?? null,
    contractStartDate: row.contract_start_date ?? null,
    contractEndDate:  row.contract_end_date ?? null,
    termMonths:       row.term_months === null || row.term_months === undefined ? null : Number(row.term_months),

    notes:            row.notes ?? null,
    createdBy:        row.created_by ?? null,
    ownerId:          row.owner_id ?? null,
  }
}

/** App payload → DB columns. Only keys that are PRESENT are written. */
export function toDb(p) {
  const row = {}
  const has = (k) => p[k] !== undefined

  if (has('name'))             row.name              = toText(p.name)
  if (has('clientGroup'))      row.client_group      = toText(p.clientGroup)
  if (has('status'))           row.status            = toText(p.status)
  if (has('paymentStatus'))    row.payment_status    = toText(p.paymentStatus)
  if (has('assignee'))         row.assignee          = toText(p.assignee)

  if (has('modules')) {
    const list = Array.isArray(p.modules) ? p.modules.map(toText).filter(Boolean) : []
    row.modules = list.length ? Array.from(new Set(list)) : null
  }
  if (has('headcount'))        row.headcount         = toIntOrNull(p.headcount)

  if (has('visit'))            row.visit             = toText(p.visit)
  if (has('signingCeremony'))  row.signing_ceremony  = toText(p.signingCeremony)
  if (has('signingDate'))      row.signing_date      = toDateOrNull(p.signingDate)
  if (has('registeredPf'))     row.registered_pf     = toBoolOrNull(p.registeredPf)
  if (has('registeredGf'))     row.registered_gf     = toBoolOrNull(p.registeredGf)
  if (has('usesFundMgmt'))     row.uses_fund_mgmt    = toBoolOrNull(p.usesFundMgmt)

  if (has('pricingModel')) {
    row.pricing_model = p.pricingModel === 'per_employee' || p.pricingModel === 'fixed'
      ? p.pricingModel : null
  }
  if (has('ratePerEmployee'))  row.rate_per_employee = toNumberOrNull(p.ratePerEmployee)
  if (has('fixedFee'))         row.fixed_fee         = toNumberOrNull(p.fixedFee)
  if (has('monthlyOverride'))  row.monthly_override  = toNumberOrNull(p.monthlyOverride)
  if (has('otc'))              row.otc               = toNumberOrNull(p.otc)
  if (has('currency')) {
    const c = toText(p.currency)
    row.currency = c ? c.toUpperCase() : null
  }

  if (has('contactId'))        row.contact_id        = toUuidOrNull(p.contactId)
  if (has('opportunityId'))    row.opportunity_id    = toUuidOrNull(p.opportunityId)
  if (has('leadId'))           row.lead_id           = toUuidOrNull(p.leadId)

  if (has('notes'))            row.notes             = toText(p.notes)

  // step114
  if (has('industry'))         row.industry          = toText(p.industry)
  if (has('address'))          row.address           = toText(p.address)
  if (has('assignedManagerUserId')) row.assigned_manager_user_id = toUuidOrNull(p.assignedManagerUserId)
  if (has('assignedManagerName'))   row.assigned_manager_name   = toText(p.assignedManagerName)
  if (has('subdomain'))        row.subdomain         = toText(p.subdomain)
  if (has('contractStartDate')) row.contract_start_date = toDateOrNull(p.contractStartDate)
  if (has('contractEndDate'))  row.contract_end_date  = toDateOrNull(p.contractEndDate)
  if (has('termMonths')) {
    const n = toIntOrNull(p.termMonths)
    row.term_months = n !== null && n >= 1 && n <= 120 ? n : null
  }

  // Ownership — written on insert only (patchClient strips these).
  if (has('createdBy'))        row.created_by        = toText(p.createdBy)
  if (has('ownerId'))          row.owner_id          = toText(p.ownerId)
  return row
}

// ── Queries ───────────────────────────────────────────────────────────────────

export async function getClients() {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throwClassified(error)
  const rows = (data ?? []).map(toApp)

  // step117b: the open offboarding of each client (reason, date, who). Best effort: without migration 058 there are none.
  let offBy = new Map()
  try { offBy = new Map((await getOffboardings()).filter((o) => !o.reactivatedAt).map((o) => [o.clientId, o])) } catch { /* none yet */ }

  // step109: attach each client's price review date (Clients list column + filter).
  // Best effort: before migration 050 is run, or if this read fails, the list still loads.
  try {
    const terms = await getAllActiveTerms()
    const byClient = new Map(terms.map((t) => [t.clientId, t]))
    // step117a: the headcount of THIS month (the last known entry, or the client's own Headcount) drives per-employee billing.
    // Best effort: without migration 057 there is no history and every client simply uses its own Headcount.
    let monthsBy = new Map()
    try { monthsBy = groupByClient(await getAllHeadcountMonths()) } catch { /* no history yet */ }
    const month = currentMonth()
    return rows.map((c0) => {
      const t = byClient.get(c0.id)
      const entries = monthsBy.get(c0.id) ?? []
      const c = { ...c0, headcount: headcountForMonth(entries, month, c0.headcount) ?? c0.headcount }
      const tier = t && t.pricingMode !== 'per_employee' ? pickTier(t.tiers, t.headcount) : null
      const perEmp = t?.pricingMode === 'per_employee'
      return {
        ...c, hasTerms: Boolean(t), priceReviewDate: t?.priceReviewDate ?? null,
        termsStartDate: t?.startDate ?? null, termsLockMonths: t?.lockMonths ?? null, offboarding: offBy.get(c.id) ?? null,
        billingFrequencyMonths: t?.billingFrequencyMonths ?? null, billingTiming: t?.billingTiming ?? null,
        termsMonthly: termsMonthlyForMonth(t, { entries, clientHeadcount: c.headcount, month }),
        coveredUpTo: tier ? Number(tier.up_to) : null,
        // A per-employee terms client bills rate x headcount, whatever the old pricing_model column says.
        pricingModel: perEmp ? 'per_employee' : c.pricingModel,
        ratePerEmployee: perEmp ? t.ratePerEmployee : c.ratePerEmployee,
      }
    })
  } catch {
    return rows.map((c) => ({ ...c, offboarding: offBy.get(c.id) ?? null }))
  }
}

export async function getClientById(id) {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('id', id)
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

export async function insertClient(payload = {}) {
  const { data, error } = await supabase
    .from('clients')
    .insert(toDb(payload))      // an EMPTY payload is valid: every column is optional
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

export async function patchClient(id, payload) {
  const row = toDb(payload)
  delete row.created_by
  delete row.owner_id

  const { data, error } = await supabase
    .from('clients')
    .update(row)
    .eq('id', id)
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

export async function removeClient(id) {
  const { error } = await supabase
    .from('clients')
    .delete()
    .eq('id', id)

  if (error) throwClassified(error)
  return { id }
}

// ── Lead → Client ─────────────────────────────────────────────────────────────

/**
 * Create a client from a lead and link them (clients.lead_id).
 *
 * Copies: company (falling back to the contact name) → name, modules,
 * assignee, contact_id, otc, and leads.mmc → fixed_fee with the 'fixed' model.
 * leads.mmc is a single monthly figure, which IS the fixed model. step078: the
 * lead's headcount is copied; employees-covered is unknown, so it stays blank. Everything stays
 * editable and nothing is required.
 *
 * Refuses to create a second client for the same lead.
 *
 * @param {object} lead  leadsService.toApp() shape
 * @param {object} user  authStore.user (ownership stamp — the 032 INSERT policy
 *                       lets any member create a client they own)
 */
export async function convertLeadToClient(lead, user) {
  if (!lead?.id) throw new Error('No lead to convert.')

  const { data: existing, error: lookupErr } = await supabase
    .from('clients')
    .select('id')
    .eq('lead_id', lead.id)
    .limit(1)
  if (lookupErr) throwClassified(lookupErr)
  if (existing?.length) throw new Error('This lead has already been converted to a client.')

  const mmc = Number(lead.mmc) || 0
  const otc = Number(lead.otc) || 0

  return insertClient({
    name:         lead.company || lead.name,
    modules:      lead.modules ?? [],
    assignee:     lead.assignee,
    contactId:    lead.contactId,
    leadId:       lead.id,
    status:       'Active',
    currency:     defaultCurrency(),   // step118: the company's default currency (Settings, Company)
    headcount:    lead.headcount ?? null,   // step078
    pricingModel: mmc > 0 ? 'fixed' : null,
    fixedFee:     mmc > 0 ? mmc : null,
    otc:          otc > 0 ? otc : null,
    notes:        lead.notes,
    createdBy:    user?.name ?? null,
    ownerId:      user?.id   ?? null,
  })
}
