// ─── inviteRules ──────────────────────────────────────────────────────────────
// step106. Pure rules for invite links, shared by the Members page and tested in Node. The server
// (supabase/functions/_shared/invites.ts) holds the same role rule and the same message and is
// the one that ENFORCES them; this copy only lets the UI hide what the server would refuse.

export const INVITE_ROLES = ['Admin', 'AGM', 'Manager', 'Executive', 'Employee']
export const INVITE_DAYS = 7

/** One message for every bad link (invalid, expired, used, revoked): nothing to learn from it. */
export const INVALID_LINK_MESSAGE = 'This link is not valid or has expired. Ask your admin for a new one.'

/** Admin may invite any role; AGM only roles below Admin; nobody else may invite. */
export function canInviteRole(callerRole, targetRole) {
  if (!INVITE_ROLES.includes(targetRole)) return false
  if (callerRole === 'Admin') return true
  if (callerRole === 'AGM') return targetRole !== 'Admin'
  return false
}

/** 'pending' | 'expired' | 'used' | 'revoked' from an org_invitations row (snake or camel case). */
export function inviteStatus(row, now = Date.now()) {
  const revoked = row.revoked_at ?? row.revokedAt
  const accepted = row.accepted_at ?? row.acceptedAt
  const status = row.status
  const expires = row.expires_at ?? row.expiresAt
  if (revoked || status === 'revoked') return 'revoked'
  if (accepted || status === 'accepted') return 'used'
  if (expires && new Date(expires).getTime() <= now) return 'expired'
  return 'pending'
}

/** The link the admin copies. The token is part of the path fragment query, never logged. */
export const buildInviteUrl = (origin, token) => `${String(origin).replace(/\/$/, '')}/accept-invite?token=${encodeURIComponent(token)}`

/** A token from a pasted URL's query string, or ''. */
export function tokenFromSearch(search) {
  const t = new URLSearchParams(search || '').get('token')
  return t && /^[A-Za-z0-9_-]{32,128}$/.test(t) ? t : ''
}
