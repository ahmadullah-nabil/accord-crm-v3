-- ═══════════════════════════════════════════════════════════════════════════
-- 056 — MEETINGS ENGINE, BATCH 4: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 056_meetings_reminders.sql (and, for rows 30-33, after 056b). One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'the five new columns exist on meeting_attendees' AS "check",
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='meeting_attendees'
                      AND column_name IN ('reminder_for','reminder_at','reminder_status','reminder_error','last_send_error_at')) = 5
              THEN 'PASS' ELSE 'FAIL' END AS result, '' AS detail
  UNION ALL SELECT 11, 'the browser can read them',
         CASE WHEN has_column_privilege('authenticated','public.meeting_attendees','reminder_for','SELECT')
               AND has_column_privilege('authenticated','public.meeting_attendees','reminder_status','SELECT')
               AND has_column_privilege('authenticated','public.meeting_attendees','reminder_error','SELECT')
               AND has_column_privilege('authenticated','public.meeting_attendees','last_send_error_at','SELECT')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 12, 'the browser can NOT write them',
         CASE WHEN NOT has_column_privilege('authenticated','public.meeting_attendees','reminder_for','UPDATE')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','reminder_status','UPDATE')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','reminder_for','INSERT')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'tenant isolation on meeting_attendees is still in place (053)',
         CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees'
                             AND policyname='meeting_attendees_tenant_isolation' AND permissive='RESTRICTIVE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'meeting_reminder_claim runs for service_role only',
         CASE WHEN has_function_privilege('service_role','public.meeting_reminder_claim(uuid,timestamptz,boolean)','EXECUTE')
               AND NOT has_function_privilege('authenticated','public.meeting_reminder_claim(uuid,timestamptz,boolean)','EXECUTE')
               AND NOT has_function_privilege('anon','public.meeting_reminder_claim(uuid,timestamptz,boolean)','EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'last_send_error_at trigger exists',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='meeting_attendees_stamp_send_error' AND NOT tgisinternal)
              THEN 'PASS' ELSE 'FAIL' END, ''
  -- 056b (separate file). INFO until you have run it.
  UNION ALL SELECT 30, 'pg_cron installed', 'INFO',
         CASE WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN 'yes' ELSE 'no (056b not run yet)' END
  UNION ALL SELECT 31, 'pg_net installed', 'INFO',
         CASE WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_net') THEN 'yes' ELSE 'no (056b not run yet)' END
  -- (32 and 33 read vault.secrets / cron.job through query_to_xml, so this file still runs before those exist.)
  UNION ALL SELECT 32, 'vault secret meeting_cron_secret exists (value is NOT shown)', 'INFO',
         CASE WHEN to_regclass('vault.secrets') IS NOT NULL
               AND (xpath('/row/c/text()', query_to_xml('SELECT count(*) AS c FROM vault.secrets WHERE name = ''meeting_cron_secret''', false, true, '')))[1]::text::int > 0
              THEN 'yes' ELSE 'no (056b not run yet)' END
  UNION ALL SELECT 33, 'cron job send-meeting-reminders is scheduled', 'INFO',
         CASE WHEN to_regclass('cron.job') IS NOT NULL
               AND (xpath('/row/c/text()', query_to_xml('SELECT count(*) AS c FROM cron.job WHERE jobname = ''send-meeting-reminders'' AND active', false, true, '')))[1]::text::int > 0
              THEN 'yes' ELSE 'no (056b not run yet)' END
  UNION ALL SELECT 40, 'reminders sent so far', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE reminder_status = 'sent')::text
  UNION ALL SELECT 41, 'reminders that failed', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE reminder_status = 'failed')::text
) v ORDER BY ord;
