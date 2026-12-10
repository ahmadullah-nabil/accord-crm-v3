// create-user — an Admin creates a person with a TEMPORARY password. They must choose their own
// at first sign-in (user_password_flags.must_change = true, set in the same transaction).
// The password is returned once to the Admin who typed or generated it; it is never stored,
// never logged and never written to user_admin_log.
import { serveAccount, readBody, requireOrgRole, AccountError, generateTempPassword } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { INVITE_ROLES, isEmail } from '../_shared/invites.ts'
import { checkPassword } from '../_shared/passwordRules.ts'

serveAccount('create-user', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin'])
  const b = await readBody(req)
  const email = String(b.email ?? '').trim().toLowerCase()
  const fullName = String(b.fullName ?? '').trim()
  const role = String(b.role ?? '')
  if (!isEmail(email)) throw new AccountError(400, 'Enter a valid email address.', 'bad_request')
  if (!fullName || fullName.length > 120) throw new AccountError(400, 'Enter the person\'s full name.', 'bad_request')
  if (!INVITE_ROLES.includes(role)) throw new AccountError(400, 'That role is not allowed.', 'bad_request')
  const password = typeof b.password === 'string' && b.password ? b.password : generateTempPassword()
  const chk = checkPassword(password, { email, name: fullName })
  if (!chk.ok) throw new AccountError(400, chk.message, 'weak_password')

  const { data: existing } = await c.admin.rpc('auth_user_id_by_email', { p_email: email })
  if (existing) throw new AccountError(409, 'Someone with this email already has an account. Invite them with a link instead.', 'conflict')

  const created = await c.admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: fullName } })
  if (created.error || !created.data?.user) {
    console.error('[create-user] createUser failed:', created.error?.message ?? 'no user')
    throw new AccountError(500, 'Could not create the user. Please try again.')
  }
  const { error } = await c.admin.rpc('account_create_finish', {
    p_org: c.orgId, p_user: created.data.user.id, p_name: fullName, p_role: role, p_actor: c.userId,
  })
  if (error) {
    await c.admin.auth.admin.deleteUser(created.data.user.id).catch(() => {})
    console.error('[create-user] finish failed:', error.message)
    throw new AccountError(500, 'Could not create the user. Please try again.')
  }
  // step118: optional Department and Manager (the Add member dialog shows them for every way in). The member exists either way: if this
  // step fails the answer says profileUpdated:false and the Admin sets them from the member panel (Edit details).
  let profileUpdated = true
  const department = String(b.department ?? '').trim().slice(0, 120)
  const managerId = typeof b.managerId === 'string' ? b.managerId : ''
  if (department || managerId) {
    let okManager = true
    if (managerId) {
      const m = await c.admin.from('memberships').select('user_id').eq('org_id', c.orgId).eq('user_id', managerId).eq('is_active', true).maybeSingle()
      okManager = !!m.data
    }
    const patch: Record<string, unknown> = {}
    if (department) patch.department = department
    if (managerId && okManager) patch.manager_id = managerId
    const up = Object.keys(patch).length ? await c.admin.from('profiles').update(patch).eq('id', created.data.user.id) : { error: null }
    if (up.error || !okManager) { profileUpdated = false; if (up.error) console.error('[create-user] department/manager not saved:', up.error.message) }
  }
  return json({ ok: true, user: { id: created.data.user.id, email, name: fullName, role }, temporaryPassword: password, profileUpdated }, 200, cors)
})
