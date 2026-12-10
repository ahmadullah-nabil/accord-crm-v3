// ─── accountAdminService ──────────────────────────────────────────────────────
// step106. Calls the server functions for invite links, Admin-created users and the forced
// password change. Nothing here holds a secret: the service-role key stays in the functions.
// Functions are NOT deployed by `git push`: a missing one is reported in plain words.
import { supabase } from '../lib/supabaseClient.js'

export const NOT_DEPLOYED = (name) =>
  `This needs the "${name}" server function, which is not deployed yet. Ask whoever manages Supabase to deploy it (see HANDOVER-FRONTEND-5.md, section 41).`

/** Invokes a function and returns its JSON. Throws Error with the server's plain message. */
export async function callFunction(name, body = {}) {
  let res
  try {
    res = await supabase.functions.invoke(name, { body })
  } catch (e) {
    throw new Error(`Could not reach the server (${name}). Check your connection and try again.`)
  }
  const { data, error } = res
  if (!error) {
    if (data?.error) throw new Error(data.error.message || 'Something went wrong.')
    return data
  }
  const status = error.context?.status
  const name_ = error.name || ''
  if (status === 404 || name_ === 'FunctionsRelayError') throw new Error(NOT_DEPLOYED(name))
  if (name_ === 'FunctionsFetchError') throw new Error(`Could not reach the server (${name}). Check your connection, or the function may not be deployed yet.`)
  let payload = null
  try { payload = await error.context.json() } catch { /* not JSON */ }
  throw Object.assign(new Error(payload?.error?.message || 'Something went wrong. Please try again.'), { code: payload?.error?.code })
}

// ── Invite links ─────────────────────────────────────────────────────────────
export const createInvite  = (body) => callFunction('create-invite', body)   // body: { email, fullName, role, department?, managerId? } (see lib/memberForm buildInvitePayload)
/** A NEW link for an invitation (the old one stops working). { sendEmail: true } also e-mails it (Resend email / Send again). */
export const reissueInvite = (arg) => {
  const { id, sendEmail } = typeof arg === 'string' ? { id: arg, sendEmail: false } : arg
  return callFunction('create-invite', { reissueId: id, ...(sendEmail ? { sendEmail: true } : {}) })
}
export const revokeInvite  = (id) => callFunction('revoke-invite', { id })
export const previewInvite = (token) => callFunction('accept-invite', { action: 'preview', token })
export const acceptInvite  = (token, password) => callFunction('accept-invite', { action: 'accept', token, password })

// ── Admin-created users ──────────────────────────────────────────────────────
export const createUserWithPassword = ({ email, fullName, role, password, department, managerId }) =>
  callFunction('create-user', { email, fullName, role, password, ...(department ? { department } : {}), ...(managerId ? { managerId } : {}) })
export const resetUserPassword = (userId, password) => callFunction('reset-user-password', { userId, password })

/** After supabase.auth.updateUser({ password }): the server clears the flag only if that password now works. */
export const clearMustChange = (password) => callFunction('clear-must-change', { password })

/** Admin: ids of members who still have a temporary password (RLS limits this to the active company). */
export async function listMustChangeIds() {
  const { data, error } = await supabase.from('user_password_flags').select('user_id').eq('must_change', true)
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return []   // migration 049 not run yet
    throw new Error(error.message)
  }
  return (data ?? []).map((r) => r.user_id)
}

/** The signed-in person's own flag. false when 049 has not been run (the app must stay usable). */
export async function fetchOwnMustChange(userId) {
  const { data, error } = await supabase.from('user_password_flags').select('must_change').eq('user_id', userId).maybeSingle()
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return false
    throw error
  }
  return Boolean(data?.must_change)
}

/** Invitations of the active company (RLS: Admin / AGM). */
export async function listCompanyInvites() {
  const { data, error } = await supabase.from('org_invitations')
    .select('id, email, full_name, role, status, expires_at, accepted_at, revoked_at, created_at, last_issued_at, invited_by')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}
