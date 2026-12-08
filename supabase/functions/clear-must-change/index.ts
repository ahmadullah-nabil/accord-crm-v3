// clear-must-change — called by the SIGNED-IN person right after supabase.auth.updateUser({ password }).
// The flag is cleared ONLY if the new password really works for this account (a sign-in with it
// succeeds), so a failed or skipped change leaves the flag on. The password is used for that one
// check and is never stored or logged. Which user: auth.uid() from the verified JWT, nothing else.
import { serveAccount, readBody, AccountError, passwordIsCurrent } from '../_shared/accounts.ts'
import { requireUser, adminClient } from '../_shared/supabase.ts'
import { callerOrgId } from '../_shared/tenancy.ts'
import { json } from '../_shared/http.ts'

serveAccount('clear-must-change', async (req, cors) => {
  const user = await requireUser(req)
  const b = await readBody(req)
  const password = typeof b.password === 'string' ? b.password : ''
  const admin = adminClient()

  const { data: flag } = await admin.from('user_password_flags').select('must_change').eq('user_id', user.id).maybeSingle()
  if (!flag?.must_change) return json({ ok: true, cleared: false }, 200, cors)          // nothing to clear

  if (!password || !(await passwordIsCurrent(user.email, password))) {
    throw new AccountError(400, 'Your new password was not saved. Please try again.', 'not_changed')
  }
  const orgId = await callerOrgId(admin, user.id).catch(() => null)
  const { error } = await admin.rpc('password_flag_set', { p_user: user.id, p_value: false, p_actor: user.id, p_org: orgId, p_action: 'password_changed' })
  if (error) throw new AccountError(500, 'Could not finish. Please try again.')
  return json({ ok: true, cleared: true }, 200, cors)
})
