-- ═══════════════════════════════════════════════════════════════════════════
-- 053 — MEETINGS ENGINE, BATCH 1: IS IT APPLIED?   (READ ONLY)
-- Accord CRM · step116
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Paste the WHOLE file into Supabase → SQL Editor and run it once, AFTER running
-- supabase/clean-install/053_meetings_engine.sql.
--
-- It is ONE statement (a SELECT ... UNION ALL ...). It contains no INSERT, UPDATE,
-- DELETE, DROP, ALTER, CREATE or GRANT and creates nothing. Every row comes from the
-- system catalogues plus read-only counts.
--
-- OUTPUT: check | result | detail
--   PASS / FAIL  a yes-or-no check. Read every FAIL.
--   INFO         something to LOOK at (counts, the legacy names). Never a failure.
--
-- WHAT THIS CANNOT TELL YOU
--   * That isolation WORKS. This runs as a superuser, where RLS does not apply. The
--     two-company test in HANDOVER-FRONTEND-5.md section 48 proves it.
--   * Anything about email. Batch 1 sends none.
-- ═══════════════════════════════════════════════════════════════════════════

SELECT * FROM (

  -- ── meetings columns ──────────────────────────────────────────────────────
  SELECT 10 AS ord, 'meetings has ics_uid, ics_sequence, outcome_notes, starts_at, ends_at' AS "check",
         CASE WHEN (SELECT count(*) FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'meetings'
                       AND column_name IN ('ics_uid','ics_sequence','outcome_notes','starts_at','ends_at')) = 5
              THEN 'PASS' ELSE 'FAIL' END AS result,
         '' AS detail

  UNION ALL SELECT 11, 'every meeting has an ics_uid, and they are all different',
         CASE WHEN (SELECT count(*) FROM public.meetings WHERE ics_uid IS NULL) = 0
               AND (SELECT count(*) FROM public.meetings) = (SELECT count(DISTINCT ics_uid) FROM public.meetings)
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) || ' meetings' FROM public.meetings)

  UNION ALL SELECT 12, 'meetings with a date and time but no starts_at (should be 0)',
         CASE WHEN (SELECT count(*) FROM public.meetings WHERE scheduled_date IS NOT NULL AND scheduled_time IS NOT NULL AND starts_at IS NULL) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.meetings WHERE scheduled_date IS NOT NULL AND scheduled_time IS NOT NULL AND starts_at IS NULL)::text

  UNION ALL SELECT 13, 'trigger meetings_engine_before_write is installed',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.meetings'::regclass AND tgname = 'meetings_engine_before_write' AND NOT tgisinternal)
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 14, 'unique index on meetings.ics_uid',
         CASE WHEN EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'meetings' AND indexname = 'meetings_ics_uid_key')
              THEN 'PASS' ELSE 'FAIL' END, ''

  -- ── meeting_attendees table ───────────────────────────────────────────────
  UNION ALL SELECT 20, 'table meeting_attendees exists with org_id',
         CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='meeting_attendees' AND column_name='org_id')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 21, 'row level security is ON',
         CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.meeting_attendees')) IS TRUE
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 22, 'RESTRICTIVE policy meeting_attendees_tenant_isolation',
         CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees'
                             AND policyname='meeting_attendees_tenant_isolation' AND permissive = 'RESTRICTIVE')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 23, 'policies: SELECT, INSERT, DELETE exist; there is NO update policy',
         CASE WHEN (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees' AND cmd IN ('SELECT','INSERT','DELETE') AND permissive='PERMISSIVE') = 3
               AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees' AND cmd = 'UPDATE')
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT string_agg(policyname || ' [' || cmd || ']', ', ' ORDER BY policyname) FROM pg_policies WHERE schemaname='public' AND tablename='meeting_attendees')

  UNION ALL SELECT 24, 'fill_org_id() trigger on insert',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.meeting_attendees'::regclass AND tgname = 'meeting_attendees_fill_org' AND NOT tgisinternal)
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 25, 'before-write and parent-check triggers',
         CASE WHEN (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'public.meeting_attendees'::regclass
                      AND tgname IN ('meeting_attendees_before_write','meeting_attendees_check_parent') AND NOT tgisinternal) = 2
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 26, 'table is not in tenant_isolation_excluded()',
         CASE WHEN NOT ('meeting_attendees' = ANY (public.tenant_isolation_excluded())) THEN 'PASS' ELSE 'FAIL' END, ''

  -- ── what the browser can and cannot do ───────────────────────────────────
  UNION ALL SELECT 30, 'browser (authenticated) can NOT read the token columns',
         CASE WHEN NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp_token_hash', 'SELECT')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp_token_prev_hashes', 'SELECT')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 31, 'browser can NOT update rsvp, rsvp_at, last_send_error or any token column',
         CASE WHEN NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp', 'UPDATE')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp_at', 'UPDATE')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'last_send_error', 'UPDATE')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp_token_hash', 'UPDATE')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 32, 'browser can read answers and add (meeting_id, kind, user_id, email, name, legacy) only',
         CASE WHEN has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp', 'SELECT')
               AND has_column_privilege('authenticated', 'public.meeting_attendees', 'email', 'INSERT')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'rsvp', 'INSERT')
               AND NOT has_column_privilege('authenticated', 'public.meeting_attendees', 'org_id', 'INSERT')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 33, 'anon (signed-out) has no access at all',
         CASE WHEN NOT has_table_privilege('anon', 'public.meeting_attendees', 'SELECT')
               AND NOT has_column_privilege('anon', 'public.meeting_attendees', 'email', 'SELECT')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 34, 'token functions callable by service_role only',
         CASE WHEN has_function_privilege('service_role', 'public.meeting_attendee_rotate_token(uuid,text,timestamptz)', 'EXECUTE')
               AND has_function_privilege('service_role', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.meeting_attendee_rotate_token(uuid,text,timestamptz)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
               AND NOT has_function_privilege('anon', 'public.meeting_rsvp_lookup(text)', 'EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 35, 'meetings SELECT policy includes the attendee branch',
         CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='meetings'
                             AND policyname='Meetings SELECT — role-scoped' AND qual LIKE '%is_meeting_attendee%')
              THEN 'PASS' ELSE 'FAIL' END, ''

  -- ── data checks ───────────────────────────────────────────────────────────
  UNION ALL SELECT 40, 'no attendee row has an org different from its meeting',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.meeting_attendees a JOIN public.meetings m ON m.id = a.meeting_id WHERE a.org_id <> m.org_id)
              THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 41, 'no attendee row without an org',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.meeting_attendees WHERE org_id IS NULL) THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 42, 'no legacy attendee has an email (nothing can be sent to them)',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.meeting_attendees WHERE legacy AND (email IS NOT NULL OR user_id IS NOT NULL)) THEN 'PASS' ELSE 'FAIL' END, ''

  UNION ALL SELECT 43, 'no attendee has been sent anything yet (Batch 1 sends nothing)',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.meeting_attendees WHERE last_invited_at IS NOT NULL OR rsvp_token_hash IS NOT NULL) THEN 'PASS' ELSE 'INFO' END,
         (SELECT count(*) || ' attendee(s) have a token or an invite time' FROM public.meeting_attendees WHERE last_invited_at IS NOT NULL OR rsvp_token_hash IS NOT NULL)

  -- ── backfill report (INFO) ────────────────────────────────────────────────
  UNION ALL SELECT 50, 'backfill: CRM users matched from meetings.participants', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE kind = 'user' AND NOT legacy)::text

  UNION ALL SELECT 51, 'backfill: legacy attendees (name only, no email, nothing is sent)', 'INFO',
         (SELECT count(*) FROM public.meeting_attendees WHERE legacy)::text

  UNION ALL SELECT 52, 'legacy names, with how many meetings each is on', 'INFO',
         COALESCE((SELECT string_agg(n || ' x' || c, '; ' ORDER BY n)
                     FROM (SELECT name AS n, count(*) AS c FROM public.meeting_attendees WHERE legacy GROUP BY name) t), '(none)')

  UNION ALL SELECT 53, 'meetings that still have older emailed attendees in meetings.attendees (read fallback, not copied)', 'INFO',
         (SELECT count(*) FROM public.meetings WHERE jsonb_array_length(COALESCE(attendees, '[]'::jsonb)) > 0)::text

) v
ORDER BY ord;
