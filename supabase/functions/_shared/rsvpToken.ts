// ─── _shared/rsvpToken.ts ─────────────────────────────────────────────────────
// step116. The rules for a meeting-answer link. Pure (Web Crypto only), so the same file is unit-tested in Node.
//
// RULE (owner decision A): only the SHA-256 HASH of a token is stored. The raw token exists only inside the email
// that carries it. So EVERY send (first invite, resend, reschedule) makes a NEW token and stores only its hash.
// The attendee's previous hash is kept in a short "previous" list, which is what lets the answer page say
// "this link was replaced by a newer invitation" instead of "not valid". token_expires_at = meeting end + 7 days.
//
// The database side is public.meeting_attendee_rotate_token() and public.meeting_rsvp_lookup() (053).
// This file is the pure model of it, used by the Edge Functions and by the tests.

import { generateToken, sha256Hex, tokenLooksValid } from './invites.ts'

export const RSVP_TOKEN_DAYS_AFTER_END = 7
/** How many replaced hashes are remembered per attendee (the database keeps the newest 20). */
export const MAX_PREVIOUS_HASHES = 20

export type RsvpAnswer = 'yes' | 'maybe' | 'no'
export const RSVP_ANSWERS: readonly RsvpAnswer[] = ['yes', 'maybe', 'no']

export type TokenState = 'ok' | 'replaced' | 'expired' | 'invalid'

/** A fresh raw token and its hash. Put `token` in the email; store only `hash`. */
export async function newRsvpToken(): Promise<{ token: string; hash: string }> {
  const token = generateToken()
  return { token, hash: await sha256Hex(token) }
}

/** Token expiry: the meeting's end plus 7 days (ISO string). A meeting with no end uses `fallbackStart`. */
export function tokenExpiry(endsAt: string | Date | null | undefined, fallbackStart?: string | Date | null): string | null {
  const base = endsAt ?? fallbackStart
  if (!base) return null
  const t = new Date(base).getTime()
  if (Number.isNaN(t)) return null
  return new Date(t + RSVP_TOKEN_DAYS_AFTER_END * 24 * 60 * 60 * 1000).toISOString()
}

/** What the stored record looks like after a new token is issued: the old hash moves to the "previous" list. */
export function rotate(
  rec: { hash: string | null; prev: string[] },
  newHash: string,
): { hash: string; prev: string[] } {
  const prev = rec.hash ? [...rec.prev, rec.hash] : [...rec.prev]
  return { hash: newHash, prev: prev.slice(-MAX_PREVIOUS_HASHES) }
}

/**
 * Judge a presented token against an attendee's record.
 *   ok        it is the current token and has not expired
 *   expired   it is the current token but the 7 days after the meeting are over
 *   replaced  it is an OLDER token: a newer invitation was sent since
 *   invalid   it is not a token we ever issued for this attendee
 */
export async function judgeToken(
  presented: unknown,
  rec: { hash: string | null; prev: string[]; expiresAt: string | null },
  now: number = Date.now(),
): Promise<TokenState> {
  if (!tokenLooksValid(presented)) return 'invalid'
  const h = await sha256Hex(presented)
  if (rec.hash && h === rec.hash) {
    if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= now) return 'expired'
    return 'ok'
  }
  if (rec.prev.includes(h)) return 'replaced'
  return 'invalid'
}

/** An answer must be one of the three; anything else is refused. */
export const isRsvpAnswer = (v: unknown): v is RsvpAnswer => typeof v === 'string' && (RSVP_ANSWERS as readonly string[]).includes(v)
