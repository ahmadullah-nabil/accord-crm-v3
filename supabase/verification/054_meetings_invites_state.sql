-- ═══════════════════════════════════════════════════════════════════════════
-- 054 — MEETINGS ENGINE, BATCH 2: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 054_meetings_engine_invites.sql. One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'no DELETE policy on meeting_attendees' AS "check",
         CASE WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees' AND cmd='DELETE')
              THEN 'PASS' ELSE 'FAIL' END AS result, '' AS detail
  UNION ALL SELECT 11, 'browser (authenticated) has no DELETE privilege',
         CASE WHEN NOT has_table_privilege('authenticated', 'public.meeting_attendees', 'DELETE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 12, 'service_role can still delete (the function removes attendees)',
         CASE WHEN has_table_privilege('service_role', 'public.meeting_attendees', 'DELETE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'columns last_invite_method and last_invite_key exist',
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='meeting_attendees'
                      AND column_name IN ('last_invite_method','last_invite_key')) = 2 THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'browser can read the two new columns but not write them',
         CASE WHEN has_column_privilege('authenticated','public.meeting_attendees','last_invite_method','SELECT')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','last_invite_method','INSERT')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','last_invite_key','UPDATE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'browser still can NOT read the token columns or update answers (053 intact)',
         CASE WHEN NOT has_column_privilege('authenticated','public.meeting_attendees','rsvp_token_hash','SELECT')
               AND NOT has_column_privilege('authenticated','public.meeting_attendees','rsvp','UPDATE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 20, 'attendees invited so far', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE last_invited_at IS NOT NULL)::text
  UNION ALL SELECT 21, 'attendees whose last send failed', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE last_send_error IS NOT NULL)::text
) v ORDER BY ord;
