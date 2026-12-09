// send-meeting-reminders — step116 Batch 4. Called every 5 minutes by pg_cron (through pg_net, see 056b). Sends the
// "Starts in 30 minutes" email to attendees who have not answered No. verify_jwt = false (the clock has no user session);
// the request must carry the header x-cron-secret = the CRON_SECRET secret, otherwise it is refused with 401 and does nothing.
// All the rules are in _shared/reminderEngine.ts; the request check is in _shared/remindersApi.ts (both run in the Node tests).
import { adminClient } from '../_shared/supabase.ts'
import { handleReminders } from '../_shared/remindersApi.ts'
import { reminderRunDeps } from '../_shared/reminderDeliver.ts'

Deno.serve(async (req) => {
  try {
    return await handleReminders(req, { CRON_SECRET: Deno.env.get('CRON_SECRET') ?? '' }, reminderRunDeps(adminClient()))
  } catch (e) {
    console.error('[send-meeting-reminders] unexpected:', (e as Error)?.message ?? 'error')
    return new Response(JSON.stringify({ error: { code: 'server', message: 'The reminder run failed.' } }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    })
  }
})
