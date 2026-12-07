// ─── orgMembersService ────────────────────────────────────────────────────────
// step073. Who is an ACTIVE member of the company I am acting in? Read-only; two
// small queries over RPC/RLS the app already uses (my_organizations, memberships).
// step086: also returns each member's role IN THIS COMPANY (memberships.role), so
// lists show the role that is actually enforced, not the legacy profiles.role.
// Returns a Map(user_id → role), or null if it cannot be determined (callers then
// do not filter — see lib/orgMembersFilter.js).

import { supabase } from '../lib/supabaseClient.js'

/** The signed-in user's id (from the local session; no network call), or null. */
export async function getSelfId() {
  try {
    const { data } = await supabase.auth.getSession()
    return data?.session?.user?.id ?? null
  } catch { return null }
}

export async function getActiveOrgRoles() {
  try {
    const { data: orgs, error: e1 } = await supabase.rpc('my_organizations')
    if (e1) return null
    const orgId = (orgs ?? []).find((o) => o.is_current)?.org_id
    if (!orgId) return null
    const { data, error: e2 } = await supabase
      .from('memberships').select('user_id, role').eq('org_id', orgId).eq('is_active', true)
    if (e2) return null
    return new Map((data ?? []).map((r) => [r.user_id, r.role]))
  } catch {
    return null
  }
}
