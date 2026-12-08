// step097. Chunked deletes for the lists that have row selection. Each goes through
// the SAME table and the SAME RLS as the single delete (leads / contacts /
// opportunities: tenant + authenticated; prospects: Admin only) — nothing here relaxes
// a rule. The active organisation id is part of every request (.eq('org_id', …)) on top
// of RLS, and `.select('id')` returns the rows that were REALLY deleted, so a row RLS
// refused is reported as failed instead of silently counting as deleted.
import { supabase } from '../lib/supabaseClient.js'
import { interpretDeleteResponse, explainMissing } from '../lib/bulkDelete.js'

async function deleteIn(table, orgId, ids) {
  if (!orgId) throw new Error('No active company — nothing was deleted.')
  const res = await supabase.from(table).delete().eq('org_id', orgId).in('id', ids).select('id')
  const r = interpretDeleteResponse(ids, res)
  // A database error (permission, foreign key, network) is a hard failure with its own
  // text; it is NOT turned into "0 deleted".
  if (r.errorText) throw new Error(r.errorText)
  if (r.missing.length === 0) return { deleted: r.deleted, reasons: {} }
  // step100: some ids were not reported. ONE re-read with the same RLS says why.
  const re = await supabase.from(table).select('id, org_id').in('id', r.missing)
  const found = new Map((re.data ?? []).map((x) => [String(x.id).toLowerCase(), x.org_id]))
  const ex = explainMissing({ missing: r.missing, found, activeOrgId: orgId, noBody: r.noBody, readError: re.error })
  return { deleted: [...r.deleted, ...ex.deletedByReread], reasons: ex.reasons }
}

export const deleteLeadsChunk         = (orgId, ids) => deleteIn('leads', orgId, ids)
export const deleteContactsChunk      = (orgId, ids) => deleteIn('contacts', orgId, ids)
export const deleteOpportunitiesChunk = (orgId, ids) => deleteIn('opportunities', orgId, ids)
export const deleteProspectsChunk     = (orgId, ids) => deleteIn('prospects', orgId, ids)
