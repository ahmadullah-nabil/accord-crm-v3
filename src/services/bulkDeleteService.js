// step097. Chunked deletes for the lists that have row selection. Each goes through
// the SAME table and the SAME RLS as the single delete (leads / contacts /
// opportunities: tenant + authenticated; prospects: Admin only) — nothing here relaxes
// a rule. The active organisation id is part of every request (.eq('org_id', …)) on top
// of RLS, and `.select('id')` returns the rows that were REALLY deleted, so a row RLS
// refused is reported as failed instead of silently counting as deleted.
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'

async function deleteIn(table, orgId, ids) {
  if (!orgId) throw new Error('No active company — nothing was deleted.')
  const { data, error } = await supabase.from(table).delete().eq('org_id', orgId).in('id', ids).select('id')
  if (error) throwClassified(error)
  return (data ?? []).map((r) => r.id)
}

export const deleteLeadsChunk         = (orgId, ids) => deleteIn('leads', orgId, ids)
export const deleteContactsChunk      = (orgId, ids) => deleteIn('contacts', orgId, ids)
export const deleteOpportunitiesChunk = (orgId, ids) => deleteIn('opportunities', orgId, ids)
export const deleteProspectsChunk     = (orgId, ids) => deleteIn('prospects', orgId, ids)
