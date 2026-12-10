// ─── leadOffersService (step117a) ────────────────────────────────────────────
// Offer and proposal versions of a lead (table lead_offer_versions, migration 057). Reads are best effort: before 057 is run the
// table does not exist and every lead simply shows the virtual v1 of its own columns. A revision goes through the RPC
// revise_lead_offer, which in ONE transaction stores the next version, keeps the lead's old columns in step with it and writes
// the History line "Offer revised to vN".
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { toAppVersion } from '../lib/leadOffer.js'

const isMissingTable = (e) => ['PGRST205', '42P01'].includes(e?.code) || /could not find the table|does not exist/i.test(String(e?.message ?? ''))

export async function getOfferVersions(leadId) {
  const { data, error } = await supabase.from('lead_offer_versions').select('*').eq('lead_id', leadId).order('version', { ascending: false })
  if (error) { if (isMissingTable(error)) return []; throwClassified(error) }
  return (data ?? []).map(toAppVersion)
}

const CODES = /^((?:LEAD_NOT_FOUND|LEAD_NOT_UPDATABLE|NO_CHANGE|EMPTY_OFFER|NOT_ALLOWED|BAD_[A-Z_]+)):\s*(.*)$/s

/**
 * step117a2 (B3). An email that carries an offer version dates it: the version's sent date becomes the activity date, but ONLY when
 * the version has none (a sent date is never overwritten). The CURRENT version (and a version still held only in the lead's own
 * columns) goes through revise_lead_offer, which updates it in place and keeps the lead's proposal date in step; an older version is
 * updated directly (the column grant of 057b allows sent_date only), guarded by "sent_date is null".
 * @returns {Promise<boolean>} true when a date was written
 */
export async function stampVersionSentDate(leadId, version, isoDate, currentNumber) {
  if (!version || !isoDate || version.sentDate) return false
  if (version.virtual || version.version === currentNumber) {
    await reviseLeadOffer(leadId, { sent_date: isoDate })
    return true
  }
  const { data, error } = await supabase.from('lead_offer_versions').update({ sent_date: isoDate }).eq('id', version.id).is('sent_date', null).select('id')
  if (error) throwClassified(error)
  return (data ?? []).length > 0
}

/** Rejects with an Error whose .code is NO_CHANGE / LEAD_NOT_UPDATABLE / ... / MIGRATION_057_MISSING. */
export async function reviseLeadOffer(leadId, offer) {
  const { data, error } = await supabase.rpc('revise_lead_offer', { p_lead_id: leadId, p_offer: offer })
  if (error) {
    const m = CODES.exec(String(error.message ?? ''))
    if (m) { const e = new Error(m[2] || m[1]); e.code = m[1]; throw e }
    if (['PGRST202', '42883'].includes(error.code) || isMissingTable(error)) {
      const e = new Error('The database is not ready for this yet: run migration 057_offer_versions_headcount.sql in Supabase, then try again.')
      e.code = 'MIGRATION_057_MISSING'; throw e
    }
    throwClassified(error)
  }
  return toAppVersion(data)
}
