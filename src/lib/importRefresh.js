// ─── importRefresh ────────────────────────────────────────────────────────────
// step101. After a CSV import every list and number that depends on the imported table must
// reload by itself. One table of what that means for each importer, kept pure so it can be
// tested; hooks/useImportRefresh.js applies it.
//
// Where each list comes from:
//   leads        Zustand store (leadsStore.leads)   → re-fetched with reloadQuiet(); invalidating
//                                                       ['leads'] alone does NOT touch it
//   prospects    React Query ['prospects', orgId, …] (list + category tab counts + totals)
//   contacts     React Query ['contacts']
//   clients      React Query ['clients']
// Dependent numbers: Dashboard KPIs / lead overview (['dashboard'], ['leads','stage-facets']),
// Analytics, header counts (the list queries), global search, activity timeline.

const COMMON = [['dashboard'], ['analytics'], ['global-search'], ['timeline']]

export const IMPORT_MODULES = ['leads', 'prospects', 'contacts', 'clients']

/** Query keys (prefixes) to invalidate after an import into `module`. Org-scoped keys carry the
 *  active organisation id when it is known. */
export function keysAfterImport(module, orgId) {
  const org = orgId ? [orgId] : []
  switch (module) {
    case 'leads':     return [['leads'], ['tasks'], ...COMMON]   // step104: follow-up tasks are created too
    case 'prospects': return [['prospects', ...org], ['prospect-categories', ...org], ['global-search'], ['dashboard']]
    case 'contacts':  return [['contacts'], ...COMMON]
    case 'clients':   return [['clients'], ...COMMON]
    default:          return []
  }
}

/** Does this module's list live in the leads Zustand store (needs a store re-fetch)? */
export const usesLeadsStore = (module) => module === 'leads'

/** How many just-imported rows are hidden by the active filters.
 *  imported − (rows now visible − rows visible before). 0 when no filter is active. */
export function hiddenByFilters({ imported, hasFilters, visibleBefore, visibleAfter }) {
  if (!hasFilters || !(imported > 0)) return 0
  const shown = Math.max(0, (visibleAfter ?? 0) - (visibleBefore ?? 0))
  return Math.max(0, imported - shown)
}

/** The one calm line. */
export const hiddenNoticeText = (imported) =>
  `${Number(imported).toLocaleString('en-US')} imported. Some are hidden by your filters.`
