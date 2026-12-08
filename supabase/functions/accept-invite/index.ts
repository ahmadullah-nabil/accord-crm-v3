// accept-invite — the ONLY step106 function that works without a session (verify_jwt = false,
// see config.toml). Two actions:
//   preview  token                → { fullName, company, role, expiresAt }  (nothing else)
//   accept   token + password     → creates the account (or, for an email that already has one,
//                                    only adds the membership) and says success
// Role and company come from the invitation row, never from the request. Every bad token
// (unknown, expired, used, revoked, a deactivated person) gives the SAME message after a short
// delay. Rate limited per IP and per token. No stack traces or SQL in any response.
import { serveAccount, readBody, AccountError, sleep } from '../_shared/accounts.ts'
import { adminClient } from '../_shared/supabase.ts'
import { json } from '../_shared/http.ts'
import { INVALID_LINK_MESSAGE, tokenLooksValid, sha256Hex } from '../_shared/invites.ts'
import { checkPassword } from '../_shared/passwordRules.ts'

const invalid = async () => { await sleep(400); return new AccountError(400, INVALID_LINK_MESSAGE, 'invalid_link') }

serveAccount('accept-invite', async (req, cors) => {
  const b = await readBody(req)
  const action = b.action === 'accept' ? 'accept' : 'preview'
  if (!tokenLooksValid(b.token)) throw await invalid()
  const hash = await sha256Hex(b.token)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  const admin = adminClient()

  const { data: ok } = await admin.rpc('invite_rate_ok', { p_ip: ip, p_hash: hash })
  if (ok === false) { await sleep(400); throw new AccountError(429, 'Too many attempts. Wait a few minutes and try again.', 'rate_limited') }

  if (action === 'preview') {
    const { data } = await admin.rpc('invite_preview', { p_hash: hash })
    const r = Array.isArray(data) ? data[0] : data
    if (!r) throw await invalid()
    return json({ ok: true, fullName: r.full_name ?? '', company: r.org_name, role: r.role, expiresAt: r.expires_at }, 200, cors)
  }

  const password = typeof b.password === 'string' ? b.password : ''
  // Name check first (from the safe preview); the email check follows once the invite is claimed.
  const { data: pv } = await admin.rpc('invite_preview', { p_hash: hash })
  const prev = Array.isArray(pv) ? pv[0] : pv
  if (!prev) throw await invalid()
  const early = checkPassword(password, { name: prev.full_name ?? '' })
  if (!early.ok) throw new AccountError(400, early.message, 'weak_password')

  const { data: claimed } = await admin.rpc('invite_claim', { p_hash: hash })
  const inv = Array.isArray(claimed) ? claimed[0] : claimed
  if (!inv) throw await invalid()                       // someone else got there first, or it just expired

  const release = async () => { await admin.rpc('invite_release', { p_id: inv.id }) }
  const late = checkPassword(password, { email: inv.email, name: inv.full_name ?? '' })
  if (!late.ok) { await release(); throw new AccountError(400, late.message, 'weak_password') }

  try {
    const { data: existing } = await admin.rpc('auth_user_id_by_email', { p_email: inv.email })
    if (existing) {
      // Already has an account: add the membership only. Their password is NOT touched.
      const { error } = await admin.rpc('invite_finish', { p_invite: inv.id, p_user: existing, p_new_user: false })
      if (error) throw error
      return json({ ok: true, existing: true, email: inv.email, company: inv.org_name }, 200, cors)
    }

    const created = await admin.auth.admin.createUser({
      email: inv.email, password, email_confirm: true, user_metadata: { name: inv.full_name ?? '' },
    })
    if (created.error || !created.data?.user) throw created.error ?? new Error('createUser failed')
    const { error } = await admin.rpc('invite_finish', { p_invite: inv.id, p_user: created.data.user.id, p_new_user: true })
    if (error) {
      await admin.auth.admin.deleteUser(created.data.user.id).catch(() => {})   // no half-made account
      throw error
    }
    return json({ ok: true, existing: false, email: inv.email, company: inv.org_name }, 200, cors)
  } catch (e) {
    await release()
    console.error('[accept-invite] failed:', (e as Error)?.message ?? 'error')
    throw new AccountError(500, 'Could not create your account. Please try the link again.', 'server')
  }
})
