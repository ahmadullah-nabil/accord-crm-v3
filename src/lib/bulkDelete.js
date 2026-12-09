// ─── lib/bulkDelete.js ────────────────────────────────────────────────────────
// step097. The pure parts of bulk delete, shared by every list with row selection:
// chunking, the runner (progress, partial failure, stop on the first hard failure),
// the typed-confirmation rule, the "first 5 names" text and the result sentence.
// No React, no Supabase — the service call is passed in — so it is Node-tested.

export const CHUNK_SIZE = 100
export const TYPE_TO_CONFIRM_AT = 10          // MORE than 10 (11 and up) → the word DELETE must be typed (design, step116b)
export const PREVIEW_NAMES = 5

export function chunk(list, size = CHUNK_SIZE) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** Typed confirmation is needed for MORE than 10 records (11 and up) and always for "all matching". */
export const needsTyped = (count, allMatching = false) => allMatching || count > TYPE_TO_CONFIRM_AT
/** Exactly the word DELETE (surrounding spaces ignored, case matters). */
export const typedOk = (text) => String(text ?? '').trim() === 'DELETE'
/** Delete button enabled? */
export const canConfirm = ({ count, allMatching = false, typed = '' }) =>
  count > 0 && (!needsTyped(count, allMatching) || typedOk(typed))

/** "A, B, C, D, E and 7 more" (names that are empty are skipped). */
export function previewNames(names, n = PREVIEW_NAMES) {
  const list = names.filter(Boolean)
  const shown = list.slice(0, n)
  const more = names.length - shown.length
  return { shown, more: Math.max(0, more) }
}

/** A source of id chunks from ids already in hand: [{ id, name }]. */
export function idsSource(items, size = CHUNK_SIZE) {
  const parts = chunk(items, size)
  let i = 0
  return { next: async () => parts[i++] ?? [] }
}

/** A source that asks the server for the next ids of a filter. `fetchPage(limit, offset)`
 *  returns [{ id, name }]. Deleted rows leave the result, so the next page starts after
 *  the rows that FAILED (they stay at the front of the same order). */
export function filterSource(fetchPage, size = CHUNK_SIZE) {
  return { next: ({ failedCount }) => fetchPage(size, failedCount) }
}

/**
 * Run a bulk delete.
 *  source        { next({ failedCount }) → [{id,name}] }   (empty = finished)
 *  deleteChunk   (ids) → ids that were really deleted      (throws = hard failure)
 *  total         how many the person confirmed — never deletes past it
 *  preFailed     [{id,name,reason}] — rows refused before any request (not allowed)
 *  onProgress    ({ done, failed, total })
 * Soft failures (the server deleted fewer than asked: not allowed / already gone) are
 * listed and the run continues. A thrown error is a HARD failure: that chunk is marked
 * failed and the run STOPS; what was deleted before stays deleted.
 * → { deleted: id[], failed: [{id,name,reason}], stopped: string|null, notAttempted: number }
 */
export async function runBulkDelete({ source, deleteChunk, total, preFailed = [], onProgress,
  failReason = 'Not deleted' }) {
  const deleted = []
  const failed = [...preFailed]
  const seen = new Set()
  let stopped = null
  const progress = () => onProgress?.({ done: deleted.length, failed: failed.length, total })
  progress()
  while (deleted.length + failed.length - preFailed.length < total) {
    const items = await source.next({ failedCount: failed.length })
    const fresh = items.filter((it) => !seen.has(it.id))
    if (fresh.length === 0) break                       // finished, or no progress possible
    const room = total - (deleted.length + failed.length - preFailed.length)
    const batch = fresh.slice(0, room)
    batch.forEach((it) => seen.add(it.id))
    let ok
    let reasons = {}
    try {
      // step100: a chunk returns either the deleted ids, or { deleted, reasons } where
      // reasons maps an id to the real reason it was not deleted.
      const out = await deleteChunk(batch.map((it) => it.id))
      ok = new Set(Array.isArray(out) ? out : out.deleted)
      if (!Array.isArray(out)) reasons = out.reasons ?? {}
    } catch (e) {
      const reason = e?.message || 'The request failed'
      batch.forEach((it) => failed.push({ id: it.id, name: it.name, reason }))
      stopped = reason
      progress()
      break
    }
    for (const it of batch) {
      if (ok.has(it.id)) deleted.push(it.id)
      else failed.push({ id: it.id, name: it.name, reason: reasons[it.id] || failReason })
    }
    progress()
  }
  const handled = deleted.length + failed.length - preFailed.length
  return { deleted, failed, stopped, notAttempted: Math.max(0, total - handled) }
}

/** One honest sentence. Never says success when anything failed. */
export function summarize(result, plural = 'records', verb = 'Deleted', verbNeg = 'deleted') {
  const d = result.deleted.length
  const f = result.failed.length
  if (f === 0 && result.notAttempted === 0) return `${verb} ${d} ${d === 1 ? plural.replace(/s$/, '') : plural}.`
  const reasons = [...new Set(result.failed.map((x) => x.reason))].slice(0, 2).join('; ')
  const parts = [`${verb} ${d}.`]
  if (f > 0) parts.push(`${f} could not be ${verbNeg}: ${reasons}.`)
  if (result.stopped) parts.push(`Stopped early${result.notAttempted ? ` — ${result.notAttempted} not attempted` : ''}.`)
  return parts.join(' ')
}

/** Words for "all matching": "category BASIS, status Untouched, search “abc”". */
export function describeFilter({ categoryNames = [], status = 'All', search = '' } = {}) {
  const bits = []
  if (categoryNames.length) bits.push(`category ${categoryNames.join(', ')}`)
  if (status && status !== 'All') bits.push(`status ${status}`)
  if (String(search).trim()) bits.push(`search “${String(search).trim()}”`)
  return bits.length ? bits.join(', ') : 'no filter (every prospect)'
}

/** The request the "all matching" run makes for each chunk (also what the test checks). */
export function allMatchingRequest(filters, { limit = CHUNK_SIZE, failedCount = 0 } = {}) {
  return {
    search: filters.search ?? '', categoryIds: filters.categoryIds ?? [], status: filters.status ?? 'All',
    sort: filters.sort, dir: filters.dir, limit, offset: failedCount,
  }
}

// ── step100: what did a DELETE really do, and why were rows not deleted? ───────
// Pure, so every response shape is unit-tested.

/** A readable message for a PostgREST/Postgres error. Never the old "you do not have
 *  permission to VIEW" text (wrong for a delete) and never swallowed. */
export function describeDbError(error) {
  if (!error) return ''
  const code = error.code ?? ''
  const msg = error.message ?? String(error)
  const detail = error.details ? ` ${error.details}` : ''
  if (code === '23503' || error.status === 409 || /foreign key|violates/i.test(msg)) {
    const fk = /constraint "([^"]+)"/.exec(`${msg}${detail}`)?.[1] ?? /table "([^"]+)"/.exec(`${msg}${detail}`)?.[1]
    return `Blocked by a link from another table${fk ? ` (${fk})` : ''}: ${msg}`
  }
  if (code === '42501' || error.status === 403 || /row-level security|permission denied/i.test(msg)) {
    return `The database refused the delete (permission): ${msg}`
  }
  return `${msg}${code ? ` (${code})` : ''}`
}

/** Compare what was requested with what the response returned. Ids are compared
 *  case-insensitively and returned as REQUESTED (so callers keep their own spelling).
 *  data === null/undefined with no error = a response without a body (e.g. 204).
 *  → { deleted: id[], missing: id[], noBody: boolean, errorText: string } */
export function interpretDeleteResponse(requested, { data, error, status } = {}) {
  // supabase-js puts the HTTP status on the response, not on the error object.
  if (error) return { deleted: [], missing: [...requested], noBody: false, errorText: describeDbError({ status, ...error }) }
  const noBody = data === null || data === undefined
  const got = new Set((Array.isArray(data) ? data : []).map((r) => String(r?.id ?? r).toLowerCase()))
  const deleted = requested.filter((id) => got.has(String(id).toLowerCase()))
  const missing = requested.filter((id) => !got.has(String(id).toLowerCase()))
  return { deleted, missing, noBody, errorText: '' }
}

/** For rows the DELETE did not report: `found` is a Map(lowercase id → org_id) from ONE
 *  re-read with the same RLS as the user. Gives the real reason per id; ids confirmed
 *  gone after a body-less response count as deleted. */
export function explainMissing({ missing, found, activeOrgId, noBody = false, readError = null }) {
  const deletedByReread = []
  const reasons = {}
  for (const id of missing) {
    if (readError) { reasons[id] = `Not deleted, and the check afterwards failed: ${describeDbError(readError)}`; continue }
    const key = String(id).toLowerCase()
    if (found.has(key)) {
      const org = found.get(key)
      reasons[id] = org && activeOrgId && String(org).toLowerCase() !== String(activeOrgId).toLowerCase()
        ? 'Belongs to a different company than the one shown. Your session is on another company: sign out and back in, then try again.'
        : 'Still exists — the database refused the delete.'
    } else if (noBody) deletedByReread.push(id)
    else reasons[id] = 'Already removed, or no longer visible to you (it may belong to another company).'
  }
  return { deletedByReread, reasons }
}
