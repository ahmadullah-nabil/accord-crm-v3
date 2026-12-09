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
