// ─── _shared/accounts.ts ──────────────────────────────────────────────────────
// step106. Common code for the account functions (invites, Admin-created users, password flag).
//
// The service-role key lives ONLY in Edge Function secrets (SUPABASE_SERVICE_ROLE_KEY, set by
// Supabase itself). The caller's identity comes from the verified JWT; their company is the
// one resolve_acting_org() returns for THEM and their role is read from `memberships` — never
// from the request body.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { adminClient, requireUser } from './supabase.ts'
import { callerOrgId } from './tenancy.ts'
import { corsHeaders, json } from './http.ts'
import { IntegrationError } from './types.ts'

export class AccountError extends Error {
  constructor(public status: number, message: string, public code = 'error') { super(message) }
}

/** Wraps a handler: CORS, OPTIONS, JSON errors with a plain message and no stack or SQL. */
export function serveAccount(name: string, handler: (req: Request, h: Record<string, string>) => Promise<Response>) {
  Deno.serve(async (req) => {
    const cors = corsHeaders(req.headers.get('Origin'), req)
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json({ error: { code: 'method', message: 'Use POST.' } }, 405, cors)
    try {
      return await handler(req, cors)
    } catch (e) {
      if (e instanceof AccountError) return json({ error: { code: e.code, message: e.message } }, e.status, cors)
      if (e instanceof IntegrationError) return json({ error: { code: e.code, message: e.message } }, e.status, cors)
      console.error(`[${name}] unexpected:`, (e as Error)?.message ?? 'error')   // message only: never a body, token or password
      return json({ error: { code: 'server', message: 'Something went wrong. Please try again.' } }, 500, cors)
    }
  })
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json()
    return b && typeof b === 'object' ? b as Record<string, unknown> : {}
  } catch { return {} }
}

export type Caller = { admin: ReturnType<typeof adminClient>; userId: string; email: string; orgId: string; role: string }

/** Signed-in caller whose role in THEIR active company is one of `allow`. */
export async function requireOrgRole(req: Request, allow: string[]): Promise<Caller> {
  const user = await requireUser(req)
  const admin = adminClient()
  const orgId = await callerOrgId(admin, user.id)
  const { data, error } = await admin.from('memberships').select('role, is_active')
    .eq('user_id', user.id).eq('org_id', orgId).maybeSingle()
  if (error) throw new AccountError(500, 'Could not verify your access. Please try again.')
  if (!data || data.is_active === false || !allow.includes(data.role)) {
    throw new AccountError(403, 'You do not have permission to do this.', 'forbidden')
  }
  return { admin, userId: user.id, email: user.email, orgId, role: data.role }
}

/** Checks an email + password against Auth without keeping a session (proves a password change really happened). */
export async function passwordIsCurrent(email: string, password: string): Promise<boolean> {
  const c = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password })
  if (error || !data?.session) return false
  await c.auth.signOut().catch(() => {})
  return true
}

/** A random temporary password: 14 characters, no look-alikes, always passes the rules. */
export function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const buf = new Uint8Array(14)
  crypto.getRandomValues(buf)
  return Array.from(buf, (b) => alphabet[b % alphabet.length]).join('')
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
