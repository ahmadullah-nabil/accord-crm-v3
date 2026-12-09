// ─── Converted-lead scope (step113) ──────────────────────────────────────────
// A lead that has been converted to a client leaves the Leads section: list,
// Kanban, counts, search, bulk selection, export, next/previous, filters and the
// dashboard lead widgets. This file is the ONE place that rule lives.
//
//   notConverted(query)            adds `converted_client_id IS NULL`
//   withNotConverted(build)        runs build() with the rule; if migration 051 has
//                                  not been run yet (column missing, 42703) it
//                                  falls back to the old unfiltered query instead
//                                  of breaking the page
//   isConvertedLead(lead)          the same rule for rows already in memory
//
// NOT scoped, on purpose: getLeadById (a direct link still opens the lead),
// Analytics lead counts and conversion figures, and the importer's duplicate
// lookup (a converted lead still counts as "already exists").

export const CONVERTED_COLUMN = 'converted_client_id'

export function notConverted(query) {
  return query.is(CONVERTED_COLUMN, null)
}

export function isMissingConvertedColumn(error) {
  if (!error) return false
  return error.code === '42703' || error.code === 'PGRST204' ||
    (String(error.message || '').includes(CONVERTED_COLUMN) && /does not exist|column/i.test(String(error.message || '')))
}

/** build: () => a FRESH supabase query builder on `leads` (called again for the fallback). */
export async function withNotConverted(build) {
  const res = await notConverted(build())
  if (res && res.error && isMissingConvertedColumn(res.error)) return build()
  return res
}

export function isConvertedLead(lead) {
  return !!(lead && (lead.convertedClientId || lead.converted_client_id))
}
