// ─── Client offboarding (step117b, migration 058) ────────────────────────────────────────────────────────────
// Reads of client_offboardings and the three RPCs. The database does the work in one transaction each: the browser never
// sets status = 'Offboarded' by hand (a trigger would refuse it) and never deletes an offboarding row.
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'

export const toOffboarding = (r) => (r ? {
  id: r.id, clientId: r.client_id, reason: r.reason, note: r.reason_note ?? '', leftOn: r.left_on,
  by: r.created_by ?? '', createdAt: r.created_at, reactivatedAt: r.reactivated_at ?? null, reactivatedBy: r.reactivated_by ?? '',
} : null)

const missingDb = (error) => ['PGRST202', 'PGRST205', '42883', '42P01'].includes(error?.code)
const MIGRATION = 'The database is not ready for this yet: run migration 058_client_offboarding.sql in Supabase, then try again.'

/** Every offboarding of the organisation (RLS scopes it), newest first. [] before migration 058. */
export async function getOffboardings() {
  const { data, error } = await supabase.from('client_offboardings').select('*').order('created_at', { ascending: false })
  if (error) { if (missingDb(error)) return []; throwClassified(error) }
  return (data ?? []).map(toOffboarding)
}

export async function getClientOffboardings(clientId) {
  const { data, error } = await supabase.from('client_offboardings').select('*').eq('client_id', clientId).order('created_at', { ascending: false })
  if (error) { if (missingDb(error)) return []; throwClassified(error) }
  return (data ?? []).map(toOffboarding)
}

/** The database's own answer to "may this client be deleted by me": Admin, created < 14 days ago, never offboarded. */
export async function getClientDeleteAllowed(clientId) {
  const { data, error } = await supabase.rpc('client_delete_allowed', { p_client: clientId })
  if (error) return false           // unsure = no Delete button; the database still decides
  return data === true
}

async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) {
    if (missingDb(error)) throw new Error(MIGRATION)
    const m = /^(CLIENT_NOT_FOUND|NOT_ALLOWED|REASON_REQUIRED|DATE_REQUIRED|DATE_IN_FUTURE|ALREADY_OFFBOARDED|NOT_OFFBOARDED|START_REQUIRED|TERM_REQUIRED):\s*(.*)$/s.exec(String(error.message ?? ''))
    if (m) { const e = new Error(m[2]); e.code = m[1]; throw e }
    throwClassified(error)
  }
  return data
}

export const offboardClient = ({ clientId, reason, leftOn, note }) =>
  call('offboard_client', { p_client_id: clientId, p_reason: reason, p_left_on: leftOn, p_note: note || null }).then(toOffboarding)

export const reactivateClient = ({ clientId, contractStart, term, note }) =>
  call('reactivate_client', { p_client_id: clientId, p_contract_start: contractStart, p_term: Number(term), p_note: note || null }).then(toOffboarding)
