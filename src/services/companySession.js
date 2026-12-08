// ─── companySession ───────────────────────────────────────────────────────────
// step102. Wires lib/sessionOrg.js to Supabase: reads the token's org_id claim (decoded,
// read-only, never logged or stored) and the stored selection (my_organizations), refreshes
// the session when they differ, and holds writes while they still differ.
//
// What it changes: nothing in auth, roles, RLS or the access-token hook. It only calls the
// existing getSession / refreshSession / my_organizations.
import { supabase } from '../lib/supabaseClient.js'
import { queryClient } from '../lib/queryClient.js'
import { setWriteGuard } from '../lib/fetchGuard.js'
import { orgClaimOf, createGuard, checkCompany } from '../lib/sessionOrg.js'
import { useCompanySessionStore } from '../stores/companySessionStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { resetWorkspace } from '../stores/workspaceStore.js'

const SIGN_OUT_AFTER_MS = 5000

export const orgNameOf = (id) =>
  queryClient.getQueryData(['my-organizations'])?.find((o) => o.org_id === id)?.org_name || ''

async function readClaim() {
  const { data } = await supabase.auth.getSession()
  return orgClaimOf(data?.session?.access_token)
}

async function readSelected() {
  const { data, error } = await supabase.rpc('my_organizations')
  if (error) throw new Error(error.message)
  return (data ?? []).find((o) => o.is_current)?.org_id ?? null
}

async function refresh() {
  const { error } = await supabase.auth.refreshSession()
  if (error) throw error
}

let wasMismatched = false
let signOutTimer = null

function onResult(r) {
  const store = useCompanySessionStore.getState()
  if (r.ok) {
    if (signOutTimer) { clearTimeout(signOutTimer); signOutTimer = null }
    store.clear()
    if (wasMismatched || r.refreshed) {
      // The token now matches the selection: whatever was on screen was read under the other
      // company, so drop it and load again from the truth (same as a company switch).
      wasMismatched = false
      queryClient.clear(); resetWorkspace()
    }
    return
  }
  wasMismatched = true
  store.setMismatch({ claim: r.claim, selected: r.selected })
  if (!signOutTimer) {
    signOutTimer = setTimeout(() => {
      signOutTimer = null
      if (useCompanySessionStore.getState().mismatch) useAuthStore.getState().logout?.()
    }, SIGN_OUT_AFTER_MS)
  }
}

const guard = createGuard({
  check: () => checkCompany({ readClaim, readSelected, refresh }),
  onResult,
  nameOf: orgNameOf,
})

let installed = false
/** Idempotent. Installs the write guard on the Supabase client's fetch. */
export function installCompanyGuard() {
  if (installed) return
  installed = true
  setWriteGuard(() => guard.ensure())
}

/** Re-check now (app load, sign-in, tab focus, after a switch). Never throws. */
export async function recheckCompanySession() {
  try { await guard.ensure({ force: true }) } catch { /* the banner and the write error carry it */ }
}

export function forgetCompanyCheck() { guard.forget() }
