// create-invite — Admin (any role) or AGM (roles below Admin) issues a ONE-TIME invite link.
// Also re-issues: pass reissueId and the old link stops working (the stored hash is replaced).
// The plain token is returned ONCE and never stored; only its SHA-256 is.
import { serveAccount, readBody, requireOrgRole, AccountError } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { canInviteRole, canManageInvite, generateToken, sha256Hex, isEmail, expiryFromNow, INVITE_DAYS } from '../_shared/invites.ts'

serveAccount('create-invite', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin', 'AGM'])        // company + role come from the server, not the body
  const b = await readBody(req)
  const reissueId = typeof b.reissueId === 'string' ? b.reissueId : ''

  let row: Record<string, any> | null = null
  if (reissueId) {
    const { data } = await c.admin.from('org_invitations').select('*').eq('id', reissueId).eq('org_id', c.orgId).maybeSingle()
    if (!data) throw new AccountError(404, 'That invitation no longer exists.', 'not_found')
    row = data
    if (!canManageInvite(c.role, data.role)) throw new AccountError(403, 'Only an Admin can manage an Admin invitation.', 'forbidden')
  }

  const email = String(row?.email ?? b.email ?? '').trim().toLowerCase()
  const fullName = String(row?.full_name ?? b.fullName ?? '').trim()
  const role = String(row?.role ?? b.role ?? '')
  if (!isEmail(email)) throw new AccountError(400, 'Enter a valid email address.', 'bad_request')
  if (!fullName || fullName.length > 120) throw new AccountError(400, 'Enter the person\'s full name.', 'bad_request')
  if (!canInviteRole(c.role, role)) throw new AccountError(403, role === 'Admin' ? 'Only an Admin can invite someone as Admin.' : 'That role is not allowed.', 'forbidden')

  // Already an active member here: nothing to invite.
  const { data: existingId } = await c.admin.rpc('auth_user_id_by_email', { p_email: email })
  if (existingId) {
    const { data: m } = await c.admin.from('memberships').select('is_active').eq('user_id', existingId).eq('org_id', c.orgId).maybeSingle()
    if (m?.is_active) throw new AccountError(409, 'That person is already a member of this company.', 'conflict')
  }

  // An existing row for this email (any status) is re-used; an AGM may not overwrite an Admin invite.
  if (!row) {
    const { data: prior } = await c.admin.from('org_invitations').select('*').eq('org_id', c.orgId).eq('email', email).maybeSingle()
    if (prior && !canManageInvite(c.role, prior.role)) throw new AccountError(403, 'Only an Admin can manage an Admin invitation.', 'forbidden')
  }

  const token = generateToken(32)
  const expiresAt = expiryFromNow(INVITE_DAYS)
  const { data: saved, error } = await c.admin.from('org_invitations').upsert({
    org_id: c.orgId, email, role, full_name: fullName,
    manager_id: row?.manager_id ?? (typeof b.managerId === 'string' ? b.managerId : null),
    department: String(row?.department ?? b.department ?? '').slice(0, 120),
    invited_by: c.userId, status: 'pending', accepted_at: null, revoked_at: null,
    token_hash: await sha256Hex(token), expires_at: expiresAt, last_issued_at: new Date().toISOString(),
  }, { onConflict: 'org_id,email' }).select('id, email, role, full_name, expires_at').single()
  if (error || !saved) throw new AccountError(500, 'Could not create the invitation. Please try again.')

  await c.admin.from('user_admin_log').insert({
    org_id: c.orgId, action: reissueId || row ? 'invite_reissued' : 'invite_created', actor_id: c.userId, target_email: email, role,
  })
  return json({ ok: true, token, invite: { id: saved.id, email: saved.email, role: saved.role, fullName: saved.full_name, expiresAt: saved.expires_at } }, 200, cors)
})
