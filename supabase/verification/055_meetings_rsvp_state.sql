-- ═══════════════════════════════════════════════════════════════════════════
-- 055 — MEETINGS ENGINE, BATCH 3: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 055_meetings_rsvp.sql. One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'table meeting_rsvp_failures exists' AS "check",
         CASE WHEN to_regclass('public.meeting_rsvp_failures') IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS result, '' AS detail
  UNION ALL SELECT 11, 'row level security is ON for it',
         CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.meeting_rsvp_failures')) THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 12, 'it has NO policy (nobody but the service role can touch it)',
         CASE WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meeting_rsvp_failures') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'browser roles (anon, authenticated) have no right on the table',
         CASE WHEN NOT has_table_privilege('anon', 'public.meeting_rsvp_failures', 'SELECT')
               AND NOT has_table_privilege('authenticated', 'public.meeting_rsvp_failures', 'SELECT')
               AND NOT has_table_privilege('authenticated', 'public.meeting_rsvp_failures', 'INSERT')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'browser roles cannot run the two rate-limit functions; service_role can',
         CASE WHEN NOT has_function_privilege('anon', 'public.meeting_rsvp_blocked(text)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.meeting_rsvp_blocked(text)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.meeting_rsvp_note_failure(text)', 'EXECUTE')
               AND has_function_privilege('service_role', 'public.meeting_rsvp_blocked(text)', 'EXECUTE')
               AND has_function_privilege('service_role', 'public.meeting_rsvp_note_failure(text)', 'EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'the lookup from 053 is still service_role only',
         CASE WHEN NOT has_function_privilege('anon', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
               AND has_function_privilege('service_role', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 16, 'the browser still cannot write answers or read tokens (053 intact)',
         CASE WHEN NOT has_column_privilege('authenticated','public.meeting_attendees','rsvp','UPDATE')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','rsvp_token_hash','SELECT')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 20, 'failed lookups logged in the last 10 minutes', 'INFO',
         (SELECT count(*) FROM public.meeting_rsvp_failures WHERE at > now() - interval '10 minutes')::text
  UNION ALL SELECT 21, 'answers received so far (Yes / Maybe / No)', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE rsvp <> 'pending')::text
) v ORDER BY ord;
