// revoke-invite — the link stops working at once (hash removed, status revoked).
import { serveAccount, readBody, requireOrgRole, AccountError } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { canManageInvite, inviteStatus } from '../_shared/invites.ts'

serveAccount('revoke-invite', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin', 'AGM'])
  const b = await readBody(req)
  const id = typeof b.id === 'string' ? b.id : ''
  const { data: row } = await c.admin.from('org_invitations').select('*').eq('id', id).eq('org_id', c.orgId).maybeSingle()
  if (!row) throw new AccountError(404, 'That invitation no longer exists.', 'not_found')
  if (!canManageInvite(c.role, row.role)) throw new AccountError(403, 'Only an Admin can manage an Admin invitation.', 'forbidden')
  if (inviteStatus(row) === 'used') throw new AccountError(409, 'That invitation was already used.', 'conflict')

  const { error } = await c.admin.from('org_invitations')
    .update({ status: 'revoked', revoked_at: new Date().toISOString(), token_hash: null }).eq('id', id).eq('org_id', c.orgId)
  if (error) throw new AccountError(500, 'Could not revoke the invitation. Please try again.')
  await c.admin.from('user_admin_log').insert({ org_id: c.orgId, action: 'invite_revoked', actor_id: c.userId, target_email: row.email, role: row.role })
  return json({ ok: true }, 200, cors)
})
