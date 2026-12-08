// reset-user-password — an Admin sets a new TEMPORARY password for a member of their company and
// the person must change it at next sign-in. Shown once to the Admin; never stored or logged.
import { serveAccount, readBody, requireOrgRole, AccountError, generateTempPassword } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { checkPassword } from '../_shared/passwordRules.ts'

serveAccount('reset-user-password', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin'])
  const b = await readBody(req)
  const userId = typeof b.userId === 'string' ? b.userId : ''
  if (!userId || userId === c.userId) throw new AccountError(400, 'Choose another member. Change your own password in your account settings.', 'bad_request')

  const { data: m } = await c.admin.from('memberships').select('is_active').eq('user_id', userId).eq('org_id', c.orgId).maybeSingle()
  if (!m) throw new AccountError(404, 'That person is not a member of this company.', 'not_found')   // another company's user looks "gone"

  const { data: prof } = await c.admin.from('profiles').select('email, name').eq('id', userId).maybeSingle()
  const password = typeof b.password === 'string' && b.password ? b.password : generateTempPassword()
  const chk = checkPassword(password, { email: prof?.email ?? '', name: prof?.name ?? '' })
  if (!chk.ok) throw new AccountError(400, chk.message, 'weak_password')

  const upd = await c.admin.auth.admin.updateUserById(userId, { password })
  if (upd.error) {
    console.error('[reset-user-password] update failed:', upd.error.message)
    throw new AccountError(500, 'Could not reset the password. Please try again.')
  }
  const { error } = await c.admin.rpc('password_flag_set', { p_user: userId, p_value: true, p_actor: c.userId, p_org: c.orgId, p_action: 'password_reset' })
  if (error) throw new AccountError(500, 'The password was changed but the "must change" flag could not be set. Reset it again.')
  return json({ ok: true, temporaryPassword: password }, 200, cors)
})
