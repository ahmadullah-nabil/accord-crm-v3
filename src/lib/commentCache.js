// ─── commentCache ─────────────────────────────────────────────────────────────
// step101. Pure helpers for the prospect comment list, which is a React Query
// infinite query: data = { pages: [{ rows, hasMore }], pageParams }.
//
// RULES (what the page logic guarantees):
//  - A comment you post shows at the top at once as a "pending" row.
//  - On success that row is REPLACED, in the same position, by the saved row.
//  - A refetch can never remove it: rows we saved ourselves are remembered and put back
//    on the first page if the server's answer does not contain them yet (lag), and dropped
//    from memory as soon as the server returns them (no duplicate).
//  - Only a real failure removes the pending row (and the text goes back in the box).
//  - Rows are de-duplicated by id. Rows that exist only locally are flagged `local` /
//    `pending`, and are not counted when working out the next page offset.

const isLocal = (r) => Boolean(r.pending || r.local)

/** Newest first (created_at, then id), same order as the server query. */
export const byNewest = (a, b) => {
  const t = String(b.createdAt).localeCompare(String(a.createdAt))
  return t !== 0 ? t : String(b.id).localeCompare(String(a.id))
}

const emptyData = () => ({ pages: [{ rows: [], hasMore: false }], pageParams: [0] })

function mapFirst(data, fn) {
  const d = data?.pages?.length ? data : emptyData()
  const [first, ...rest] = d.pages
  return { ...d, pages: [{ ...first, rows: fn(first.rows) }, ...rest] }
}

/** Remove later duplicates of an id, keeping the first (topmost) one. */
export function dedupeRows(rows) {
  const seen = new Set()
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
}

export const addPending = (data, temp) => mapFirst(data, (rows) => dedupeRows([temp, ...rows]))

/** The saved row takes the pending row's place. If the saved row is already there (a refetch
 *  got in first) the pending row is simply dropped. If the pending row is gone, the saved row
 *  goes to the top. */
export function replacePending(data, tempId, saved) {
  const row = { ...saved, local: true }
  return mapAll(data, (rows) => {
    const hasSaved = rows.some((r) => r.id === saved.id)
    if (hasSaved) return rows.filter((r) => r.id !== tempId)
    return rows.map((r) => (r.id === tempId ? row : r))
  }, row)
}

// like mapFirst over every page, but guarantees the saved row exists somewhere (top of page 1)
function mapAll(data, fn, ensureRow) {
  const d = data?.pages?.length ? data : emptyData()
  const pages = d.pages.map((p) => ({ ...p, rows: fn(p.rows) }))
  if (ensureRow && !pages.some((p) => p.rows.some((r) => r.id === ensureRow.id))) {
    pages[0] = { ...pages[0], rows: dedupeRows([ensureRow, ...pages[0].rows]) }
  }
  return { ...d, pages }
}

/** Only a real failure: take the pending row back out. Other rows are left alone. */
export function dropRow(data, id) {
  if (!data?.pages?.length) return data
  return { ...data, pages: data.pages.map((p) => ({ ...p, rows: p.rows.filter((r) => r.id !== id) })) }
}

/**
 * Server's first page + the comments we saved that it may not contain yet.
 * `saved` is a Map(id → row). Rows the server returned leave the map; the rest are added on
 * top (flagged local, newest first). Returns { page, stillMissing } where stillMissing is the
 * Map to keep. Never touches pages after the first.
 */
export function mergeSaved(page, saved) {
  if (!saved || saved.size === 0) return { page, stillMissing: saved ?? new Map() }
  const have = new Set(page.rows.map((r) => r.id))
  const keep = new Map()
  const extra = []
  for (const [id, row] of saved) {
    if (have.has(id)) continue
    keep.set(id, row); extra.push({ ...row, local: true })
  }
  if (extra.length === 0) return { page, stillMissing: keep }
  extra.sort(byNewest)
  return { page: { ...page, rows: dedupeRows([...extra, ...page.rows]) }, stillMissing: keep }
}

/** Offset of the next server page: every row the server has given us, never local ones. */
export function serverRowCount(pages) {
  return pages.reduce((n, p) => n + p.rows.filter((r) => !isLocal(r)).length, 0)
}

/** All rows for display, de-duplicated across pages (page 2 can repeat a row after a new post). */
export function visibleRows(data) {
  return dedupeRows((data?.pages ?? []).flatMap((p) => p.rows))
}

/** null when the saved comment sits in the same company as its prospect; otherwise why not. */
export function commentOrgProblem(commentOrgId, prospectOrgId) {
  const a = commentOrgId ? String(commentOrgId).toLowerCase() : null
  const b = prospectOrgId ? String(prospectOrgId).toLowerCase() : null
  if (!b) return 'This prospect can no longer be read in your current session, so the comment could not be confirmed.'
  if (!a) return 'The comment was saved without a company, so it could not be confirmed.'
  if (a !== b) return 'The comment was saved under a different company than this prospect, because your session is on another company. It was not kept.'
  return null
}

/** step106. Blocks a second submit before React has re-rendered (key repeat, double click). */
export function createSubmitGate() {
  let busy = false
  return { begin: () => (busy ? false : (busy = true)), end: () => { busy = false }, get busy() { return busy } }
}

/** step106. After a failed save the draft goes back in the box unless the person already typed something new. */
export const restoreDraft = (current, failedBody) => (current && String(current).trim() ? current : failedBody)
