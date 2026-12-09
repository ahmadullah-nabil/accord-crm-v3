// ─── headcountService (step117a) ─────────────────────────────────────────────
// The optional monthly headcount history of a client (table client_headcount_months, migration 057).
// Reads are best effort: before 057 is run the table does not exist, and the app then behaves as if no client has a history.
// Writes go through the RPC set_client_headcount_month, which also writes the History line
// ("Headcount for Nov 2026 changed from 45 to 47") and keeps clients.headcount equal to the current month's value.
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { monthStart } from '../lib/headcount.js'

export const toAppEntry = (r) => ({
  id: r.id, clientId: r.client_id, month: monthStart(r.month), headcount: Number(r.headcount), createdAt: r.created_at ?? null,
})

const isMissingTable = (e) => ['PGRST205', '42P01'].includes(e?.code) || /could not find the table|does not exist/i.test(String(e?.message ?? ''))

/** Every entry the caller can see (small table: a company changes headcount a few times a year). */
export async function getAllHeadcountMonths() {
  const { data, error } = await supabase.from('client_headcount_months').select('*').order('month', { ascending: false })
  if (error) { if (isMissingTable(error)) return []; throwClassified(error) }
  return (data ?? []).map(toAppEntry)
}

export async function getClientHeadcountMonths(clientId) {
  const { data, error } = await supabase.from('client_headcount_months').select('*')
    .eq('client_id', clientId).order('month', { ascending: false })
  if (error) { if (isMissingTable(error)) return []; throwClassified(error) }
  return (data ?? []).map(toAppEntry)
}

const CODES = /^(NOT_ALLOWED|BAD_MONTH|NO_CHANGE|BAD_HEADCOUNT|CLIENT_NOT_FOUND):\s*(.*)$/s

/** Add or edit one month. Rejects with an Error whose .code is NOT_ALLOWED / BAD_MONTH / NO_CHANGE / MIGRATION_057_MISSING. */
export async function setClientHeadcountMonth({ clientId, month, headcount }) {
  const { data, error } = await supabase.rpc('set_client_headcount_month', {
    p_client_id: clientId, p_month: monthStart(month), p_headcount: Number(headcount),
  })
  if (error) {
    const m = CODES.exec(String(error.message ?? ''))
    if (m) { const e = new Error(m[2] || m[1]); e.code = m[1]; throw e }
    if (['PGRST202', '42883'].includes(error.code) || isMissingTable(error)) {
      const e = new Error('The database is not ready for this yet: run migration 057_offer_versions_headcount.sql in Supabase, then try again.')
      e.code = 'MIGRATION_057_MISSING'; throw e
    }
    throwClassified(error)
  }
  return toAppEntry(data)
}
