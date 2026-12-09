// ─── lib/moduleList.js ────────────────────────────────────────────────────────
//
// step077. PURE helpers for the managed module list (no React, no Supabase) so
// they can be unit-tested and shared by hooks, forms, importers and the Modules
// page. A "module" here is a row of org_modules:
//   { id, name, description, status: 'active'|'archived', sortOrder, ... }
// Records (leads.modules / clients.modules) still store plain NAMES; every match
// is case-insensitive on the trimmed name, exactly like the SQL functions.

import { HRM_MODULES } from './modules.js'

/** Trim and collapse inner whitespace. */
export const normalizeName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** Case-insensitive comparison key. */
export const moduleKey = (s) => normalizeName(s).toLowerCase()

/** Built-in list shaped like org_modules rows. Used ONLY as the fallback when
 *  the managed list cannot be loaded (and as the seed source in the database). */
export const FALLBACK_MODULES = HRM_MODULES.map((name, i) => ({
  id: null, name, description: null, status: 'active', sortOrder: i * 10, usage: null,
}))

export const bySortOrder = (a, b) =>
  (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name)

/** Module (any status) with the same name, ignoring `excludeId`. */
export function findDuplicate(name, modules, excludeId = null) {
  const k = moduleKey(name)
  if (!k) return null
  return modules.find((m) => m.id !== excludeId && moduleKey(m.name) === k) ?? null
}

/** Validation message for a name, or null when it is acceptable. */
export function validateModuleName(name, modules, excludeId = null) {
  const n = normalizeName(name)
  if (!n) return 'Name is required'
  if (n.length > 80) return 'Name is too long (80 characters max)'
  const dup = findDuplicate(n, modules, excludeId)
  if (dup) return `A module named "${dup.name}" already exists${dup.status === 'archived' ? ' (archived — restore it instead)' : ''}`
  return null
}

/** name (any case) → module, for chips and importers. */
export function buildNameMap(modules) {
  const map = new Map()
  for (const m of modules) map.set(moduleKey(m.name), m)
  return map
}

/**
 * What a picker should offer for a record whose current selection is
 * `currentSelection` (names): every ACTIVE module in sort order, plus any
 * ARCHIVED module already on the record, so editing never drops it.
 * Returns module objects, with `archived` set on the extra ones.
 */
export function getSelectableModules(modules, currentSelection = []) {
  const have = new Set((currentSelection ?? []).map(moduleKey))
  return modules
    .filter((m) => m.status === 'active' || have.has(moduleKey(m.name)))
    .slice()
    .sort(bySortOrder)
    .map((m) => ({ ...m, archived: m.status === 'archived' }))
}

/**
 * Split a stored array into names that match a managed module (canonical casing,
 * any status) and free-text "custom" names. Order preserved, duplicates removed.
 */
export function splitByManaged(list = [], modules = []) {
  const map = buildNameMap(modules)
  const known = [], custom = [], seen = new Set()
  for (const raw of list ?? []) {
    const k = moduleKey(raw)
    if (!k || seen.has(k)) continue
    seen.add(k)
    const m = map.get(k)
    if (m) known.push(m.name); else custom.push(normalizeName(raw))
  }
  return { known, custom }
}

/** Case-insensitive canonical names for an importer: unknown names kept as typed. */
export function canonicalizeNames(names, moduleNames) {
  const canon = new Map(moduleNames.map((n) => [moduleKey(n), n]))
  const out = [], seen = new Set()
  for (const raw of names) {
    const n = normalizeName(raw)
    const k = moduleKey(n)
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(canon.get(k) ?? n)
  }
  return out
}

/** Move item `id` up (-1) or down (+1) within `ordered`; returns the new array
 *  or null when it cannot move. Caller renumbers with `renumber`. */
export function moveItem(ordered, id, dir) {
  const i = ordered.findIndex((m) => m.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ordered.length) return null
  const next = ordered.slice();
  [next[i], next[j]] = [next[j], next[i]]
  return next
}

/** Sort orders 0,10,20… for a list. Returns [{id, sortOrder}] for changed rows only. */
export function renumber(next, previous) {
  const was = new Map(previous.map((m) => [m.id, m.sortOrder]))
  return next
    .map((m, i) => ({ id: m.id, sortOrder: i * 10 }))
    .filter((u) => was.get(u.id) !== u.sortOrder)
}

/** The sentence shown BEFORE a removal is confirmed. */
export function removalMessage(leadCount, clientCount) {
  if (!leadCount && !clientCount) return 'This module is not used anywhere and will be deleted.'
  const l = `${leadCount} lead${leadCount === 1 ? '' : 's'}`
  const c = `${clientCount} client${clientCount === 1 ? '' : 's'}`
  return `This module is used by ${l} and ${c}. It will be archived: it stays on those records but can no longer be picked.`
}

/** The sentence shown BEFORE a rename is confirmed. */
export function renameMessage(oldName, leadCount, clientCount) {
  return `Renaming '${oldName}' will update ${leadCount} lead${leadCount === 1 ? '' : 's'} and ${clientCount} client${clientCount === 1 ? '' : 's'}.`
}

/** Swap two items by id inside `list`; returns a new array (or null if either is missing). */
export function swapItems(list, idA, idB) {
  const i = list.findIndex((m) => m.id === idA)
  const j = list.findIndex((m) => m.id === idB)
  if (i < 0 || j < 0 || i === j) return null
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]]
  return next
}

/**
 * Move one module past a neighbour (the Modules page's small up / down buttons).
 * `list` = the modules in their current order (active ones; the ORDER of this list is what the pickers show),
 * `id` moves to the place of `neighbourId`. Returns the sort_order writes [{ id, sortOrder }] for saveOrgModuleOrder:
 * the list is renumbered 0, 10, 20 … and only rows whose number changed are returned. [] when nothing moves.
 */
export function moveModule(list, id, neighbourId) {
  const ids = list.map((m) => m.id)
  const a = ids.indexOf(id)
  const b = ids.indexOf(neighbourId)
  if (a < 0 || b < 0 || a === b) return []
  ;[ids[a], ids[b]] = [ids[b], ids[a]]
  const byId = new Map(list.map((m) => [m.id, m]))
  return ids
    .map((mid, i) => ({ id: mid, sortOrder: i * 10 }))
    .filter((u) => byId.get(u.id).sortOrder !== u.sortOrder)
}
