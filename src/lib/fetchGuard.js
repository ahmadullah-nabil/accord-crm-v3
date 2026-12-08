// ─── fetchGuard ───────────────────────────────────────────────────────────────
// step102. A `fetch` for the Supabase client that holds a WRITE until the company check
// (services/companySession.js) has passed. One chokepoint, so every create, edit, delete,
// import and bulk action is covered without touching each service. Reads, auth calls and the
// calls that repair a session are never held (see isGuardedRequest). Until a guard is
// installed it is a plain fetch. It never reads or stores a token.
import { isGuardedRequest } from './sessionOrg.js'

let guard = null
export function setWriteGuard(fn) { guard = typeof fn === 'function' ? fn : null }

// step106: a session that still has a temporary password may not write data. `blocker()` returns
// a message to refuse with, or null. Installed by the auth store; reads, auth calls and function
// calls (the password change itself) are never held.
let blocker = null
export function setWriteBlocker(fn) { blocker = typeof fn === 'function' ? fn : null }

export async function guardedFetch(input, init) {
  if (guard) {
    const url = typeof input === 'string' ? input : input?.url
    const method = init?.method || (typeof input === 'object' ? input?.method : undefined)
    if (isGuardedRequest(method, url)) await guard()   // throws CompanyMismatchError → the call fails with its message
  }
  if (blocker) {
    const url = typeof input === 'string' ? input : input?.url
    const method = init?.method || (typeof input === 'object' ? input?.method : undefined)
    if (isGuardedRequest(method, url)) { const msg = blocker(); if (msg) throw new Error(msg) }
  }
  return fetch(input, init)
}
