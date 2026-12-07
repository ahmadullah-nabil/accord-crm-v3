// ─── lib/emptyState.js ────────────────────────────────────────────────────────
// step091 (B2). The ONE decision every list page uses for its empty state.
//   filters / search active → "Nothing matches these filters" + Clear filters
//   truly empty             → one calm line ("No leads yet.") + the main action
//                             (+ Import where the page has one)
// Pure; the component (ui/EmptyState.jsx · ListEmpty) renders the result.
export function emptyDecision({ noun, hasFilters = false, canAdd = true, canImport = false } = {}) {
  const plural = noun || 'items'
  if (hasFilters) {
    return { kind: 'filtered', title: 'Nothing matches these filters', clear: true, add: false, import: false }
  }
  return { kind: 'empty', title: `No ${plural} yet.`, clear: false, add: Boolean(canAdd), import: Boolean(canImport) }
}
