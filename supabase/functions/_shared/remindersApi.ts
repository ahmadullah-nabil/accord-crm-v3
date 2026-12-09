// ─── _shared/remindersApi.ts ──────────────────────────────────────────────────
// step116 Batch 4. The request side of send-meeting-reminders: WHO MAY CALL IT, then the run.
// The function is public (verify_jwt = false) because the clock (pg_cron + pg_net) has no user session. It protects itself:
//   · the request must carry the header  x-cron-secret  equal to the CRON_SECRET secret;
//   · if CRON_SECRET is not set at all, EVERY request is refused (a missing secret never means "open");
//   · the comparison does not stop at the first different character.
// A refused call sends nothing and touches nothing. Pure (no Deno-only code) so Node tests run this very file.

import { runReminders, type RunDeps, type RunSummary } from './reminderEngine.ts'

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

/** Equal-length-time string comparison. */
export function secretsMatch(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!given || !expected) return false
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  let diff = a.length ^ b.length
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

export async function handleReminders(req: Request, env: { CRON_SECRET?: string }, deps: RunDeps): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: { code: 'method', message: 'Use POST.' } })
  const expected = (env.CRON_SECRET ?? '').trim()
  if (!expected) return reply(401, { error: { code: 'unauthorized', message: 'Not allowed.' } })
  if (!secretsMatch(req.headers.get('x-cron-secret'), expected)) return reply(401, { error: { code: 'unauthorized', message: 'Not allowed.' } })
  const summary: RunSummary = await runReminders(deps)
  return reply(200, { ok: true, ...summary })
}
