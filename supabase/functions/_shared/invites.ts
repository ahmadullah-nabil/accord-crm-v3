// ─── _shared/invites.ts ───────────────────────────────────────────────────────
// step106. Pure helpers for invite links (no Deno APIs except Web Crypto, which Node also has,
// so the same file is unit-tested in Node). The browser copy of the role rule is
// src/lib/inviteRules.js; THIS is the one that enforces it.

export const INVITE_ROLES = ['Admin', 'AGM', 'Manager', 'Executive', 'Employee']
export const INVITE_DAYS = 7

/** Same message for every bad link. */
export const INVALID_LINK_MESSAGE = 'This link is not valid or has expired. Ask your admin for a new one.'

/** Admin: any role. AGM: only roles below Admin. Anyone else: nothing. */
export function canInviteRole(callerRole: string, targetRole: string): boolean {
  if (!INVITE_ROLES.includes(targetRole)) return false
  if (callerRole === 'Admin') return true
  if (callerRole === 'AGM') return targetRole !== 'Admin'
  return false
}

/** Whoever may invite may also revoke / re-issue, but an AGM may not touch an Admin invite. */
export function canManageInvite(callerRole: string, inviteRole: string): boolean {
  return canInviteRole(callerRole, inviteRole)
}

/** 32 random bytes, URL-safe base64 without padding (43 characters). */
export function generateToken(bytes = 32): string {
  const buf = new Uint8Array(Math.max(32, bytes))
  crypto.getRandomValues(buf)
  let bin = ''
  for (const b of buf) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A token looks like what generateToken makes (cheap shape check before hashing). */
export const tokenLooksValid = (t: unknown): t is string =>
  typeof t === 'string' && /^[A-Za-z0-9_-]{43,128}$/.test(t)

/** SHA-256 of the token, lowercase hex. This is what is stored; the token itself never is. */
export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Constant-time string compare (equal length hex digests). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  let diff = a.length ^ b.length
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

/** 'pending' | 'expired' | 'used' | 'revoked' */
export function inviteStatus(
  row: { status?: string; revoked_at?: string | null; accepted_at?: string | null; expires_at?: string | null },
  now = Date.now(),
): 'pending' | 'expired' | 'used' | 'revoked' {
  if (row.revoked_at || row.status === 'revoked') return 'revoked'
  if (row.accepted_at || row.status === 'accepted') return 'used'
  if (row.expires_at && new Date(row.expires_at).getTime() <= now) return 'expired'
  return 'pending'
}

export const isEmail = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

export const expiryFromNow = (days = INVITE_DAYS, now = Date.now()) =>
  new Date(now + days * 24 * 60 * 60 * 1000).toISOString()
