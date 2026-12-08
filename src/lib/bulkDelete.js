// ─── lib/bulkDelete.js ────────────────────────────────────────────────────────
// step097. The pure parts of bulk delete, shared by every list with row selection:
// chunking, the runner (progress, partial failure, stop on the first hard failure),
// the typed-confirmation rule, the "first 5 names" text and the result sentence.
// No React, no Supabase — the service call is passed in — so it is Node-tested.

export const CHUNK_SIZE = 100
export const TYPE_TO_CONFIRM_AT = 10          // 10 or more → the word DELETE must be typed
export const PREVIEW_NAMES = 5

export function chunk(list, size = CHUNK_SIZE) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** Typed confirmation is needed for 10+ records and always for "all matching". */
export const needsTyped = (count, allMatching = false) => allMatching || count >= TYPE_TO_CONFIRM_AT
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
export async function runBulkDelete({ source, deleteChunk, total, preFailed = [], onProgress }) {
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
    try {
      ok = new Set(await deleteChunk(batch.map((it) => it.id)))
    } catch (e) {
      const reason = e?.message || 'The request failed'
      batch.forEach((it) => failed.push({ id: it.id, name: it.name, reason }))
      stopped = reason
      progress()
      break
    }
    for (const it of batch) {
      if (ok.has(it.id)) deleted.push(it.id)
      else failed.push({ id: it.id, name: it.name, reason: 'Not deleted — you may not be allowed to delete it, or it was already removed' })
    }
    progress()
  }
  const handled = deleted.length + failed.length - preFailed.length
  return { deleted, failed, stopped, notAttempted: Math.max(0, total - handled) }
}

/** One honest sentence. Never says success when anything failed. */
export function summarize(result, plural = 'records') {
  const d = result.deleted.length
  const f = result.failed.length
  if (f === 0 && result.notAttempted === 0) return `Deleted ${d} ${d === 1 ? plural.replace(/s$/, '') : plural}.`
  const reasons = [...new Set(result.failed.map((x) => x.reason))].slice(0, 2).join('; ')
  const parts = [`Deleted ${d}.`]
  if (f > 0) parts.push(`${f} could not be deleted: ${reasons}.`)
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
