// ─── orgMembersService ────────────────────────────────────────────────────────
// step073. Who is an ACTIVE member of the company I am acting in? Read-only; two
// small queries over RPC/RLS the app already uses (my_organizations, memberships).
// Returns a Set of user ids, or null if it cannot be determined (callers then do
// not filter — see lib/orgMembersFilter.js).

import { supabase } from '../lib/supabaseClient.js'

export async function getActiveOrgMemberIds() {
  try {
    const { data: orgs, error: e1 } = await supabase.rpc('my_organizations')
    if (e1) return null
    const orgId = (orgs ?? []).find((o) => o.is_current)?.org_id
    if (!orgId) return null
    const { data, error: e2 } = await supabase
      .from('memberships').select('user_id').eq('org_id', orgId).eq('is_active', true)
    if (e2) return null
    return new Set((data ?? []).map((r) => r.user_id))
  } catch {
    return null
  }
}
