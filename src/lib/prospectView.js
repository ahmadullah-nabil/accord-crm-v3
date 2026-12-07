// ─── lib/prospectView.js ──────────────────────────────────────────────────────
// step089. The Prospects list remembers the last category, status and sort per
// company, in localStorage. Pure helpers (storage is passed in) so the parsing —
// the part that can go wrong on stale or hand-edited data — is covered by a test.
// Search text and page are NOT remembered across visits (only while the app runs).

import { SORT_OPTIONS, PROSPECT_STATUSES } from './prospectsData.js'

export const viewKey = (orgId) => `accord.prospects.view.${orgId}`

/** → { categoryFilter, statusFilter, sortField, sortDir } with only valid values.
 *  categoryIds = null → accept the saved category without checking (checked later,
 *  once the categories have loaded). */
export function parseView(raw, categoryIds = []) {
  let o = null
  try { o = JSON.parse(raw) } catch { /* corrupt → defaults */ }
  const out = {}
  if (!o || typeof o !== 'object') return out
  if (typeof o.categoryId === 'string' && (categoryIds === null || categoryIds.includes(o.categoryId))) out.categoryFilter = [o.categoryId]
  if (PROSPECT_STATUSES.includes(o.status)) out.statusFilter = o.status
  const opt = SORT_OPTIONS.find((s) => s.key === o.sort && s.dir === o.dir)
  if (opt) { out.sortField = opt.key; out.sortDir = opt.dir }
  return out
}

export const serializeView = ({ categoryFilter, statusFilter, sortField, sortDir }) =>
  JSON.stringify({ categoryId: categoryFilter?.[0] ?? null, status: statusFilter, sort: sortField, dir: sortDir })

export function loadView(storage, orgId, categoryIds) {
  try { return parseView(storage.getItem(viewKey(orgId)), categoryIds) } catch { return {} }
}
export function saveView(storage, orgId, state) {
  try { storage.setItem(viewKey(orgId), serializeView(state)) } catch { /* private mode */ }
}
