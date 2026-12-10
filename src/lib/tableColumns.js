// ─── lib/tableColumns.js ──────────────────────────────────────────────────────
// step096. The column-choice logic shared by every list that lets the user show or
// hide columns (Prospects since step095, Leads since step096). PURE — no React, the
// storage is passed in — so it is Node-tested.
//
// A page keeps ONE defs array (see lib/prospectColumns.jsx, lib/leadColumns.jsx):
//   { key, label, defaultOn, alwaysOn?, width, align, sortable?, render(row) }
// and calls these with it. The saved choice is { key: boolean }.
//
// A third page (Clients) adopts it like this: write src/lib/clientColumns.jsx with
// the defs and a storage prefix ('accord.clients.columns'), keep `columns` +
// setColumns/toggleColumn/resetColumns in its store, call useColumnPrefs(...) in
// the page, render <ColumnsControl defs=... /> in the toolbar, and map the visible
// defs in its table.

/** { key: boolean } for every column; always-on columns are true. */
export function defaultColumns(defs) {
  return Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : Boolean(c.defaultOn)]))
}

/** Saved text → full { key: boolean }. Corrupt text, unknown keys, non-boolean values and
 *  missing keys all fall back to the defaults (so a later new column never breaks an old
 *  choice). Always-on columns cannot be turned off by a saved value. */
export function parseColumns(raw, defs, version) {
  const out = defaultColumns(defs)
  let o = null
  try { o = JSON.parse(raw) } catch { /* corrupt → defaults */ }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out
  // step105: a list that passes a `version` drops any saved choice of another version (no
  // version stored = version 1). Lists that pass none (Prospects) are untouched.
  if (version !== undefined && (o._v ?? 1) !== version) return out
  for (const c of defs) {
    if (c.alwaysOn) continue
    if (typeof o[c.key] === 'boolean') out[c.key] = o[c.key]
  }
  return out
}

export const serializeColumns = (map, defs, version) =>
  JSON.stringify({
    ...(version !== undefined ? { _v: version } : {}),
    ...Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : Boolean(map?.[c.key])])),
  })

export function toggleColumn(map, key, defs) {
  const c = defs.find((d) => d.key === key)
  if (!c || c.alwaysOn) return map
  return { ...map, [key]: !map[key] }
}

/** The columns to draw, in config order. Always-on columns are always included. */
export const visibleColumns = (map, defs) => defs.filter((c) => c.alwaysOn || map?.[c.key])

/** `${prefix}.${user}.${company}` — one choice per person per company. */
export const columnsStorageKey = (prefix, userId, orgId) => `${prefix}.${userId ?? 'anon'}.${orgId ?? 'none'}`

export function loadColumns(storage, prefix, userId, orgId, defs, version) {
  try { return parseColumns(storage.getItem(columnsStorageKey(prefix, userId, orgId)), defs, version) } catch { return defaultColumns(defs) }
}
export function saveColumns(storage, prefix, userId, orgId, map, defs, version) {
  try { storage.setItem(columnsStorageKey(prefix, userId, orgId), serializeColumns(map, defs, version)) } catch { /* private mode */ }
}

// step117c: what the shared Columns control shows. `shownCount` is how many columns are drawn
// (always-on ones included); `isCustomised` is true when the choice differs from the list's
// current defaults (the button turns teal and shows the count only then).
export const shownCount = (map, defs) => visibleColumns(map, defs).length
export function isCustomised(map, defs) {
  const d = defaultColumns(defs)
  return defs.some((c) => Boolean(map?.[c.key]) !== d[c.key] && !c.alwaysOn)
}
