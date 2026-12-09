// ─── meetingRsvpService ───────────────────────────────────────────────────────
// step116 Batch 3. The public answer page's two calls to the meeting-rsvp Edge Function (JSON only; verify_jwt is off, so
// no sign-in and no Supabase client session is involved - a plain fetch).
//   getRsvp(token)            GET  ?t=   what the page may show. Records nothing.
//   sendRsvp(token, answer)   POST {t,a} records the answer. Called only by the page's confirm button.
// Never throws for a state such as "replaced" or "expired" (those are normal answers the page shows in words); it throws
// an Error with a plain message only when the server could not be reached or said "too many tries".

const base = () => `${String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/meeting-rsvp`

const UNREACHABLE = 'Could not reach the server. Check your connection and try again.'

async function read(res) {
  let body = null
  try { body = await res.json() } catch { /* not JSON */ }
  if (res.status === 404) throw new Error('This answer page is not switched on yet. Please reply to the person who invited you.')
  if (body?.error) throw new Error(body.error.message || 'Something went wrong. Please try again.')
  if (!res.ok || !body) throw new Error('Something went wrong. Please try again.')
  return body
}

/** { state: 'current'|'replaced'|'expired'|'cancelled'|'invalid', title?, startsAt?, endsAt?, timezone?, status?, answer?, name? } */
export async function getRsvp(token) {
  let res
  try { res = await fetch(`${base()}?t=${encodeURIComponent(token ?? '')}`, { method: 'GET', cache: 'no-store' }) } catch { throw new Error(UNREACHABLE) }
  return read(res)
}

/** { ok, state, answer?, changed? } - ok:false with a state when the link cannot be answered. */
export async function sendRsvp(token, answer) {
  let res
  try {
    res = await fetch(base(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, a: answer }) })
  } catch { throw new Error(UNREACHABLE) }
  return read(res)
}
