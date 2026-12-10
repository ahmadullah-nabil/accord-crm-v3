// ─── invitationService ────────────────────────────────────────────────────────
//
// Adding someone to the CRM is an INVITATION, not an account creation.
//
// The old flow called supabase.auth.signUp() from the admin's browser, which
// broke the moment tenancy landed: signUp creates auth.users and a profile, and
// nothing creates a MEMBERSHIP. A user with no membership has no org — every
// policy denies, they log in to an empty CRM, and the admin who "created" them
// cannot even see them, because they share no org.
//
// So the admin writes a row to org_invitations instead. The person then signs
// up themselves, and the on_auth_user_created_membership trigger (024) turns
// that invitation into a membership BEFORE their first token is minted — which
// matters, because custom_access_token_hook reads memberships to write the
// org_id claim. Create the membership a moment later and their first session
// has no org.
//
// Consequence, deliberate: the admin no longer sets anyone's password. The
// person sets their own at signup. An admin-chosen password had to be relayed
// over WhatsApp anyway, and was usually never changed.

import { supabase } from '../lib/supabaseClient.js'
import { inviteStatus } from '../lib/inviteRules.js'

// ── Shape mapping ─────────────────────────────────────────────────────────────

function toApp(row) {
  if (!row) return null
  return {
    id:         row.id,
    orgId:      row.org_id,
    email:      row.email,
    role:       row.role,
    managerId:  row.manager_id,
    department: row.department ?? '',
    invitedBy:  row.invited_by,
    status:     row.status,
    expiresAt:  row.expires_at,
    acceptedAt: row.accepted_at,
    createdAt:  row.created_at,
    // Derived, never stored — same rule as overdue tasks. A stored flag would
    // be wrong the moment it is read a day later.
    isExpired:  row.status === 'pending' && new Date(row.expires_at) < new Date(),
    fullName:   row.full_name ?? '',
    revokedAt:  row.revoked_at ?? null,
    lastIssuedAt: row.last_issued_at ?? null,
    // step118 (059): how the link reached the person. emailedAt null = "Link only".
    emailedAt:     row.emailed_at ?? null,
    lastEmailedAt: row.last_emailed_at ?? null,
    emailStatus:   row.email_status ?? null,     // 'sent' | 'failed' | null
    emailedBy:     row.emailed_by ?? null,
    // step106: 'pending' | 'expired' | 'used' | 'revoked' (see lib/inviteRules.js)
    displayStatus: inviteStatus(row),
  }
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/**
 * All invitations for the caller's org.
 *
 * No org filter here: the RLS policy on org_invitations already restricts this
 * to `org_id = current_org_id()` AND Admin/AGM. Filtering again in the client
 * would be a second copy of a rule that has one source of truth.
 */
export async function listInvitations() {
  const { data, error } = await supabase
    .from('org_invitations')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []).map(toApp)
}

/**
 * The caller's own membership situation.
 *
 * Answers "am I in any organisation at all", which is the one question a user
 * with no org still needs answered. It is a SECURITY DEFINER function and
 * needs no org to run — that is the point.
 */
export async function getMembershipStatus() {
  const { data, error } = await supabase.rpc('my_membership_status')
  if (error) throw new Error(error.message)

  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { hasMembership: false, orgCount: 0, pendingInvite: false }

  return {
    hasMembership:  row.has_membership,
    orgCount:       row.org_count,
    currentOrg:     row.current_org,
    currentOrgName: row.current_org_name,
    pendingInvite:  row.pending_invite,
  }
}

// step106: invitations are created, re-issued and revoked by the server functions
// (services/accountAdminService.js), so a one-time link is issued server-side and the token is
// stored hashed. Nothing here writes org_invitations any more.
