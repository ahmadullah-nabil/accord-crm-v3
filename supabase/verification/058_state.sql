-- ═══════════════════════════════════════════════════════════════════════════
-- 058 — CLIENT OFFBOARDING: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 058_client_offboarding.sql. One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'table client_offboardings exists with RLS on' AS "check",
         CASE WHEN to_regclass('public.client_offboardings') IS NOT NULL
               AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.client_offboardings'::regclass) THEN 'PASS' ELSE 'FAIL' END AS result, '' AS detail
  UNION ALL SELECT 11, 'RESTRICTIVE tenant policy on client_offboardings',
         CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='client_offboardings' AND permissive='RESTRICTIVE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 12, 'NO delete policy on client_offboardings',
         CASE WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='client_offboardings' AND cmd IN ('DELETE','ALL') AND permissive='PERMISSIVE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'authenticated: SELECT + INSERT only (no table-level UPDATE / DELETE)',
         CASE WHEN has_table_privilege('authenticated','public.client_offboardings','SELECT') AND has_table_privilege('authenticated','public.client_offboardings','INSERT')
               AND NOT has_table_privilege('authenticated','public.client_offboardings','UPDATE') AND NOT has_table_privilege('authenticated','public.client_offboardings','DELETE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'authenticated may update only reactivated_at / reactivated_by',
         CASE WHEN has_column_privilege('authenticated','public.client_offboardings','reactivated_at','UPDATE')
               AND has_column_privilege('authenticated','public.client_offboardings','reactivated_by','UPDATE')
               AND NOT has_column_privilege('authenticated','public.client_offboardings','reason','UPDATE')
               AND NOT has_column_privilege('authenticated','public.client_offboardings','left_on','UPDATE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'anon has nothing on client_offboardings',
         CASE WHEN NOT has_table_privilege('anon','public.client_offboardings','SELECT') AND NOT has_table_privilege('anon','public.client_offboardings','INSERT')
               AND NOT has_table_privilege('anon','public.client_offboardings','UPDATE') AND NOT has_table_privilege('anon','public.client_offboardings','DELETE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 16, 'only one open offboarding per client (unique index)',
         CASE WHEN EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='client_offboardings_one_open_idx') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 17, 'offboard_client / reactivate_client / client_delete_allowed exist',
         CASE WHEN to_regprocedure('public.offboard_client(uuid,text,date,text)') IS NOT NULL AND to_regprocedure('public.reactivate_client(uuid,date,integer,text)') IS NOT NULL
               AND to_regprocedure('public.client_delete_allowed(uuid)') IS NOT NULL THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 18, 'the three functions: authenticated can run them, anon and PUBLIC cannot',
         CASE WHEN has_function_privilege('authenticated','public.offboard_client(uuid,text,date,text)','EXECUTE')
               AND has_function_privilege('authenticated','public.reactivate_client(uuid,date,integer,text)','EXECUTE')
               AND has_function_privilege('authenticated','public.client_delete_allowed(uuid)','EXECUTE')
               AND NOT has_function_privilege('anon','public.offboard_client(uuid,text,date,text)','EXECUTE')
               AND NOT has_function_privilege('anon','public.reactivate_client(uuid,date,integer,text)','EXECUTE')
               AND NOT has_function_privilege('anon','public.client_delete_allowed(uuid)','EXECUTE') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 19, 'the two offboarding functions run as the caller (SECURITY INVOKER)',
         CASE WHEN (SELECT count(*) FROM pg_proc WHERE proname IN ('offboard_client','reactivate_client') AND pronamespace='public'::regnamespace AND NOT prosecdef) = 2 THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 20, 'delete rule: the clients DELETE policy uses client_delete_allowed (Admin, < 14 days, never offboarded)',
         CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND cmd='DELETE' AND qual LIKE '%client_delete_allowed%')
               AND (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='clients' AND cmd='DELETE' AND permissive='PERMISSIVE') = 1 THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 21, 'guard trigger: Offboarded status only through the functions',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='clients_offboard_status_guard_trg' AND tgenabled='O') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 22, 'every client marked Offboarded has an open offboarding row',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.status='Offboarded' AND NOT EXISTS (SELECT 1 FROM public.client_offboardings o WHERE o.client_id=c.id AND o.reactivated_at IS NULL)) THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.clients WHERE status='Offboarded')::text || ' offboarded'
  UNION ALL SELECT 23, 'every open offboarding belongs to a client marked Offboarded',
         CASE WHEN NOT EXISTS (SELECT 1 FROM public.client_offboardings o JOIN public.clients c ON c.id=o.client_id WHERE o.reactivated_at IS NULL AND c.status IS DISTINCT FROM 'Offboarded') THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 24, 'existing clients untouched: no client is offboarded unless it has an offboarding row (none were backfilled)',
         CASE WHEN (SELECT count(*) FROM public.clients WHERE status='Offboarded') = (SELECT count(*) FROM public.client_offboardings WHERE reactivated_at IS NULL) THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 90, 'INFO clients / offboarding rows / reactivated rows', 'INFO',
         (SELECT count(*) FROM public.clients)::text || ' / ' || (SELECT count(*) FROM public.client_offboardings)::text || ' / ' || (SELECT count(*) FROM public.client_offboardings WHERE reactivated_at IS NOT NULL)::text
) r ORDER BY ord;
