// ─── sessionOrg ───────────────────────────────────────────────────────────────
// step102. The app has TWO ideas of "the current company":
//   selected  the stored selection (my_organizations().is_current). The sidebar and
//             every request's org_id filter use it.
//   claim     the org_id inside the sign-in token. Row-level security uses it.
// When they differ, the page shows one company while reads and writes happen in
// another. This file is the pure logic that compares them and decides what to do.
// It has no React, no Supabase and no storage; callers inject the readers.
//
// The token is only DECODED here (the middle part, read-only). It is never logged,
// stored or returned: only the org_id string comes out.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The org_id claim of an access token, lowercased, or null (no token / no claim / unreadable). */
export function orgClaimOf(accessToken) {
  try {
    if (typeof accessToken !== 'string') return null
    const part = accessToken.split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json = decodeURIComponent(Array.from(atob(padded), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))
    const v = JSON.parse(json)?.org_id
    return typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null
  } catch { return null }
}

const norm = (v) => (typeof v === 'string' && v ? v.toLowerCase() : null)

/** 'match' | 'mismatch' | 'no-claim' | 'unknown'.
 *  no-claim: the token carries no org_id, so the database falls back to the stored
 *  selection itself; the two cannot disagree. unknown: the selection is not known yet. */
export function compareCompany({ claim, selected }) {
  const c = norm(claim); const s = norm(selected)
  if (!s) return 'unknown'
  if (!c) return 'no-claim'
  return c === s ? 'match' : 'mismatch'
}

/**
 * One check. Reads both sides; on a mismatch refreshes the session ONCE and re-reads.
 * { readClaim(): Promise<string|null>, readSelected(): Promise<string|null>, refresh(): Promise<void> }
 * → { ok, status, refreshed, refreshError, claim, selected }
 *   ok is false only for a mismatch that a refresh did not fix. Anything we cannot
 *   read fails OPEN (RLS is the boundary, this is the explanation).
 */
export async function checkCompany({ readClaim, readSelected, refresh }) {
  let claim = null; let selected = null
  try { [claim, selected] = await Promise.all([readClaim(), readSelected()]) }
  catch { return { ok: true, status: 'unknown', refreshed: false, claim: null, selected: null } }
  let status = compareCompany({ claim, selected })
  if (status !== 'mismatch') return { ok: true, status, refreshed: false, claim, selected }

  let refreshError = null
  try { await refresh() } catch (e) { refreshError = e }
  try { [claim, selected] = await Promise.all([readClaim(), readSelected()]) } catch { /* keep the old reading */ }
  status = compareCompany({ claim, selected })
  return { ok: status !== 'mismatch', status, refreshed: true, refreshError, claim, selected }
}

export function mismatchMessage(claimName, selectedName) {
  return `Your session is on ${claimName || 'another company'}, but this page shows ${selectedName || 'a different company'}. Signing you in again.`
}

export class CompanyMismatchError extends Error {
  constructor(message) { super(message); this.name = 'CompanyMismatchError'; this.companyMismatch = true }
}

/**
 * The guard. ensure() resolves when a write may go ahead and throws CompanyMismatchError when
 * it must not. A passing result is remembered for `ttl` ms (a bulk delete is hundreds of
 * writes; one check covers them); a failing one never is. Concurrent callers share one check.
 * deps: { check(): Promise<result>, onResult(result), now(): number, ttl }
 */
export function createGuard({ check, onResult = () => {}, now = Date.now, ttl = 15000, nameOf = () => '' }) {
  let okUntil = 0
  let inflight = null
  const run = async () => {
    const r = await check()
    onResult(r)
    if (r.ok) { okUntil = now() + ttl; return r }
    okUntil = 0
    throw new CompanyMismatchError(mismatchMessage(nameOf(r.claim), nameOf(r.selected)))
  }
  return {
    async ensure({ force = false } = {}) {
      if (!force && now() < okUntil) return null
      if (!inflight) inflight = run().finally(() => { inflight = null })
      return inflight
    },
    forget() { okUntil = 0 },
  }
}

// ── Which requests are writes ────────────────────────────────────────────────
// Used by the fetch wrapper. REST table calls other than GET/HEAD, storage changes and the
// RPCs that change data. Reading RPCs (lists, counts) and the auth and switching calls are
// never held up: blocking them would break the very calls that repair the session.
const WRITE_RPCS = new Set(['remove_org_module', 'rename_org_module', 'set_member_role', 'accept_invitation'])

export function isGuardedRequest(method, url) {
  const m = String(method || 'GET').toUpperCase()
  const u = String(url || '')
  if (u.includes('/auth/v1/')) return false
  const rpc = u.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/i)
  if (rpc) return WRITE_RPCS.has(rpc[1].toLowerCase())
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return false
  return u.includes('/rest/v1/') || u.includes('/storage/v1/')
}

// ── Switching company ────────────────────────────────────────────────────────
// set_current_org, then a forced session refresh, and only if the new token really carries
// the new company does the UI follow. If any of that fails the PREVIOUS company is put back
// (set_current_org again), so the sidebar, the stored selection and the token still agree.
// deps: { previous, target, setCurrent(id), refresh(), readClaim() }
// Resolves when switched. Throws an Error with `.committed` = true only when the stored
// selection is left on the new company (rollback failed), false when it is back where it was.
export async function switchCompanySteps({ previous, target, setCurrent, refresh, readClaim }) {
  await setCurrent(target)                       // a failure here changed nothing; let it throw as is
  try {
    await refresh()
    const claim = norm(await readClaim())
    if (claim && claim !== norm(target)) throw new Error('The new session is still on the old company.')
  } catch {
    let rolledBack = false
    if (previous && norm(previous) !== norm(target)) {
      try { await setCurrent(previous); rolledBack = true } catch { /* stays committed */ }
      if (rolledBack) { try { await refresh() } catch { /* the token was never changed */ } }
    }
    const err = new Error(rolledBack
      ? 'Could not switch company: the session could not be refreshed. You are still in the previous company.'
      : 'Switched company, but the session could not be refreshed. Please sign out and back in.')
    err.committed = !rolledBack
    throw err
  }
}
