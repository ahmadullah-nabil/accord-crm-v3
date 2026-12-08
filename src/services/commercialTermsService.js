// ─── commercialTermsService (step109) ────────────────────────────────────────
// Reads the terms tables and calls the three RPCs from migration 050. The RPCs
// run under the caller's RLS and are all-or-nothing, so nothing here has to
// clean up after a partial failure.
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'

/** jsonb normally arrives as an array; tolerate a string or null. */
export function parseTiers(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : [] } catch { return [] } }
  return []
}

export function toAppTerms(r) {
  if (!r) return null
  return {
    id: r.id, clientId: r.client_id, recurringType: r.recurring_type,
    headcount: r.headcount, tiers: parseTiers(r.tiers), selectedPrice: Number(r.selected_price),
    otcAmount: Number(r.otc_amount) || 0, startDate: r.start_date, lockMonths: r.lock_months,
    increasePercent: Number(r.increase_percent), billingFrequencyMonths: r.billing_frequency_months,
    paymentDueDays: r.payment_due_days, advancePercent: r.advance_percent == null ? null : Number(r.advance_percent),
    paymentNote: r.payment_note ?? '', priceReviewDate: r.price_review_date, status: r.status,
    createdBy: r.created_by ?? '', createdAt: r.created_at, updatedAt: r.updated_at,
  }
}

/** The form's values → the jsonb the RPCs expect. */
export function termsPayload(f) {
  return {
    recurring_type: f.recurringType, headcount: Number(f.headcount),
    tiers: (f.tiers ?? []).map((t) => ({ up_to: Number(t.up_to), price: Number(t.price) })),
    otc_amount: Number(f.otcAmount) || 0, start_date: f.startDate, lock_months: Number(f.lockMonths),
    increase_percent: Number(f.increasePercent), billing_frequency_months: Number(f.billingFrequencyMonths),
    payment_due_days: f.paymentDueDays === '' ? 0 : Number(f.paymentDueDays),
    advance_percent: f.advancePercent === '' || f.advancePercent == null ? null : Number(f.advancePercent),
    payment_note: f.paymentNote || null,
  }
}

/** Turns an RPC error into a message + a code the UI can branch on. */
function rpcError(error) {
  const msg = String(error?.message ?? '')
  const m = /^(ALREADY_CONVERTED|LEAD_LOST|LEAD_NOT_FOUND|LEAD_NOT_UPDATABLE|NO_TIER|BAD_TIERS|NOT_ALLOWED|TOO_EARLY|NO_TERMS|CLIENT_NOT_FOUND):\s*(.*)$/s.exec(msg)
  if (!m) return null
  const out = new Error(m[1] === 'ALREADY_CONVERTED' ? 'This lead has already been converted to a client.' : m[2])
  out.code = m[1]
  if (m[1] === 'ALREADY_CONVERTED') out.clientId = m[2].trim()
  return out
}

/** PostgREST: missing function (PGRST202 / 42883) or missing table (PGRST205 / 42P01). */
export const isMissingDb = (e) => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(e?.code)
  || /could not find the (function|table)|does not exist/i.test(String(e?.message ?? ''))

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) {
    const e = rpcError(error); if (e) throw e
    if (isMissingDb(error)) { const m = new Error('The database is not ready for this yet: run migration 050_client_commercial_terms.sql in Supabase, then try again.'); m.code = 'MIGRATION_050_MISSING'; throw m }
    throwClassified(error)
  }
  return data
}

export async function getActiveTerms(clientId) {
  const { data, error } = await supabase.from('client_commercial_terms')
    .select('*').eq('client_id', clientId).eq('status', 'active').maybeSingle()
  if (error) { if (isMissingDb(error)) return null; throwClassified(error) }
  return toAppTerms(data)
}

/** Every client's ACTIVE terms, for the Clients list column + filter. */
export async function getAllActiveTerms() {
  const { data, error } = await supabase.from('client_commercial_terms')
    .select('*').eq('status', 'active')
  if (error) throwClassified(error)
  return (data ?? []).map(toAppTerms)
}

export async function getTermsHistory(clientId) {
  const { data, error } = await supabase.from('client_commercial_terms_history')
    .select('*').eq('client_id', clientId).order('created_at', { ascending: false })
  if (error) throwClassified(error)
  return (data ?? []).map((h) => ({
    id: h.id, action: h.action, actor: h.actor, createdAt: h.created_at,
    oldValues: h.old_values, newValues: h.new_values,
  }))
}

export const saveClientTerms = ({ clientId, form, reminders }) =>
  rpc('save_client_terms', { p_client_id: clientId, p_terms: termsPayload(form), p_reminders: reminders ?? [] })
    .then(toAppTerms)

export const applyPriceIncrease = (clientId) =>
  rpc('apply_price_increase', { p_client_id: clientId }).then(toAppTerms)

export const convertLeadWithTerms = ({ lead, client, form, reminders, historyText, force }) =>
  rpc('convert_lead_to_client', {
    p_lead_id: lead.id, p_client: client, p_terms: termsPayload(form),
    p_reminders: reminders ?? [], p_history_text: historyText, p_force: Boolean(force),
  })
