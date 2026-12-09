-- ═══════════════════════════════════════════════════════════════════════════
-- 056b · Meetings engine, Batch 4: the every-5-minutes schedule        (step116)
-- ═══════════════════════════════════════════════════════════════════════════
-- RUN THIS ON ITS OWN, AFTER 056_meetings_reminders.sql, AND ONLY AFTER:
--   1. you set the CRON_SECRET secret for the functions   (command in HANDOVER-FRONTEND-5.md section 48d), and
--   2. you deployed the function send-meeting-reminders.
-- Safe to re-run: the extensions use IF NOT EXISTS, the secret is updated in place, the job is replaced by name.
--
-- WHAT IT DOES
--   · turns on two extensions: pg_cron (the clock) and pg_net (lets the database call a URL). If your project does not
--     allow them from SQL, turn both on in the Dashboard (Database > Extensions) and run this again.
--   · keeps the secret in SUPABASE VAULT (encrypted), under the name meeting_cron_secret. It is NOT written into the job's
--     command, so it is not readable from cron.job. The job reads it from the vault each time it runs.
--   · schedules one job, "send-meeting-reminders", every 5 minutes. It calls the function with the header x-cron-secret.
--
-- THE SERVICE-ROLE KEY IS NOT USED ANYWHERE HERE. The function is public (verify_jwt = false) and protects itself with
-- CRON_SECRET: a call without the right header is refused with 401 and sends nothing.
--
-- BEFORE YOU RUN: replace PASTE_YOUR_CRON_SECRET_HERE below with the same value you gave `supabase secrets set CRON_SECRET`.
-- This file in the repo keeps the placeholder; do not commit the real value. The script stops if the placeholder is still there.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE
  v_secret CONSTANT TEXT := 'PASTE_YOUR_CRON_SECRET_HERE';     -- <<< replace this one value
  v_id     UUID;
BEGIN
  IF v_secret = 'PASTE_YOUR_CRON_SECRET_HERE' OR length(v_secret) < 24 THEN
    RAISE EXCEPTION '056b: paste your CRON_SECRET value (at least 24 characters) in place of the placeholder. Nothing was changed.';
  END IF;
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE EXCEPTION '056b: Supabase Vault is not available in this project. Nothing was changed.';
  END IF;
  SELECT id INTO v_id FROM vault.secrets WHERE name = 'meeting_cron_secret';
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(v_secret, 'meeting_cron_secret', 'Header secret for the send-meeting-reminders cron call');
  ELSE
    PERFORM vault.update_secret(v_id, v_secret, 'meeting_cron_secret', 'Header secret for the send-meeting-reminders cron call');
  END IF;
END $$;

-- The job. Same name = replaced, never duplicated.
SELECT cron.schedule(
  'send-meeting-reminders',
  '*/5 * * * *',
  $job$
  SELECT net.http_post(
    url                  := 'https://gopcrwrprpfcieljdyjt.supabase.co/functions/v1/send-meeting-reminders',
    headers              := jsonb_build_object(
                              'Content-Type', 'application/json',
                              'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'meeting_cron_secret')
                            ),
    body                 := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $job$
);

-- ── Look at it afterwards (read only) ───────────────────────────────────────
-- The job exists and is active:
--   SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'send-meeting-reminders';
-- Each run, newest first (status 'succeeded' only means the call was SENT; see the next query for the function's answer):
--   SELECT status, return_message, start_time FROM cron.job_run_details
--    WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'send-meeting-reminders') ORDER BY start_time DESC LIMIT 10;
-- What the function answered (200 = ran; 401 = the secret in the vault does not match CRON_SECRET):
--   SELECT status_code, left(content, 200) AS answer, created FROM net._http_response ORDER BY created DESC LIMIT 10;
-- To stop reminders:
--   SELECT cron.unschedule('send-meeting-reminders');
