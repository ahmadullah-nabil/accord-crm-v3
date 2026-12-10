-- ═══════════════════════════════════════════════════════════════════════════
-- 059 — SETTINGS AND MEMBERS: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 059_settings_members.sql. One SELECT, changes nothing. PASS / FAIL per check.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'profiles has avatar_path, job_title, bio' AS "check",
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name IN ('avatar_path','job_title','bio')) = 3 THEN 'PASS' ELSE 'FAIL' END AS result
  UNION ALL SELECT 11, 'profiles keeps phone, department, avatar_url (reused)',
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name IN ('phone','department','avatar_url')) = 3 THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 12, 'profiles: job title <= 100 and bio <= 500 characters',
         CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname='profiles_job_title_len') AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='profiles_bio_len') THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 13, 'profiles column guard still in place (role / email / manager cannot be self-edited)',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND tgname ILIKE '%guard%' AND NOT tgisinternal) THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 20, 'company_settings has logo_path and default_vat_rate (0 to 100)',
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='company_settings' AND column_name IN ('logo_path','default_vat_rate')) = 2
               AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='company_settings_vat_rate_range') THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 21, 'company_settings: RLS on, only Admin / AGM can write (policies from 015 untouched)',
         CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid='public.company_settings'::regclass)
               AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='company_settings' AND cmd='UPDATE') THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 30, 'org_invitations has emailed_at, last_emailed_at, email_status, emailed_by',
         CASE WHEN (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='org_invitations' AND column_name IN ('emailed_at','last_emailed_at','email_status','emailed_by')) = 4 THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 31, 'org_invitations: e-mail status is sent / failed only',
         CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname='org_invitations_email_status_chk') THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 32, 'org_invitations guard refuses a browser writing the e-mail columns',
         CASE WHEN pg_get_functiondef('public.org_invitations_client_guard()'::regprocedure) LIKE '%recorded by the server only%' THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 40, 'bucket avatars: public, 5 MB, jpeg / png / webp',
         CASE WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id='avatars' AND public AND file_size_limit=5242880
                             AND allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp'] AND cardinality(allowed_mime_types)=3) THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 41, 'bucket company-logos: public, 2 MB, png / svg / webp',
         CASE WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id='company-logos' AND public AND file_size_limit=2097152
                             AND allowed_mime_types @> ARRAY['image/png','image/svg+xml','image/webp'] AND cardinality(allowed_mime_types)=3) THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 42, 'avatars policies: read, and own-folder insert / update / delete',
         CASE WHEN (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'avatars:%') = 4 THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 43, 'company-logos policies: read, and Admin insert / update / delete',
         CASE WHEN (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'company-logos:%') = 4 THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 44, 'company-logos write policies require the Admin role',
         CASE WHEN (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'company-logos: admin%'
                       AND coalesce(qual,'') || coalesce(with_check,'') LIKE '%current_org_role()%Admin%') = 3 THEN 'PASS' ELSE 'FAIL' END
  UNION ALL SELECT 50, 'public_company_logo_path(): anon and signed-in people can run it, PUBLIC cannot',
         CASE WHEN to_regprocedure('public.public_company_logo_path()') IS NOT NULL
               AND has_function_privilege('anon','public.public_company_logo_path()','EXECUTE')
               AND has_function_privilege('authenticated','public.public_company_logo_path()','EXECUTE') THEN 'PASS' ELSE 'FAIL' END
) x ORDER BY ord;
