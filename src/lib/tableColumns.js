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
// the page, render <ColumnsMenu defs=... /> in the toolbar, and map the visible
// defs in its table.

/** { key: boolean } for every column; always-on columns are true. */
export function defaultColumns(defs) {
  return Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : Boolean(c.defaultOn)]))
}

/** Saved text → full { key: boolean }. Corrupt text, unknown keys, non-boolean values and
 *  missing keys all fall back to the defaults (so a later new column never breaks an old
 *  choice). Always-on columns cannot be turned off by a saved value. */
export function parseColumns(raw, defs) {
  const out = defaultColumns(defs)
  let o = null
  try { o = JSON.parse(raw) } catch { /* corrupt → defaults */ }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out
  for (const c of defs) {
    if (c.alwaysOn) continue
    if (typeof o[c.key] === 'boolean') out[c.key] = o[c.key]
  }
  return out
}

export const serializeColumns = (map, defs) =>
  JSON.stringify(Object.fromEntries(defs.map((c) => [c.key, c.alwaysOn ? true : Boolean(map?.[c.key])])))

export function toggleColumn(map, key, defs) {
  const c = defs.find((d) => d.key === key)
  if (!c || c.alwaysOn) return map
  return { ...map, [key]: !map[key] }
}

/** The columns to draw, in config order. Always-on columns are always included. */
export const visibleColumns = (map, defs) => defs.filter((c) => c.alwaysOn || map?.[c.key])

/** `${prefix}.${user}.${company}` — one choice per person per company. */
export const columnsStorageKey = (prefix, userId, orgId) => `${prefix}.${userId ?? 'anon'}.${orgId ?? 'none'}`

export function loadColumns(storage, prefix, userId, orgId, defs) {
  try { return parseColumns(storage.getItem(columnsStorageKey(prefix, userId, orgId)), defs) } catch { return defaultColumns(defs) }
}
export function saveColumns(storage, prefix, userId, orgId, map, defs) {
  try { storage.setItem(columnsStorageKey(prefix, userId, orgId), serializeColumns(map, defs)) } catch { /* private mode */ }
}
