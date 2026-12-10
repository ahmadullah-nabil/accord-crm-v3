-- ═══════════════════════════════════════════════════════════════════════════
-- 059 — PREVIEW (READ ONLY). Run BEFORE 059_settings_members.sql. Changes nothing.
-- Shows what already exists that 059 reuses, and what it will add.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 1 AS ord, 'profiles: columns 059 REUSES (phone, department, avatar_url)' AS item,
         string_agg(column_name, ', ' ORDER BY column_name) AS detail
    FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name IN ('phone','department','avatar_url')
  UNION ALL SELECT 2, 'profiles: columns 059 will ADD that are not there yet',
         COALESCE((SELECT string_agg(c, ', ') FROM unnest(ARRAY['avatar_path','job_title','bio']) c
                    WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name=c)), '(none, all already there)')
  UNION ALL SELECT 3, 'company_settings: columns 059 REUSES (website, phone, address, tax_id, currency, fiscal_year)',
         (SELECT string_agg(column_name, ', ' ORDER BY column_name) FROM information_schema.columns WHERE table_schema='public' AND table_name='company_settings'
           AND column_name IN ('website','phone','address','tax_id','currency','fiscal_year'))
  UNION ALL SELECT 4, 'company_settings: columns 059 will ADD that are not there yet',
         COALESCE((SELECT string_agg(c, ', ') FROM unnest(ARRAY['logo_path','default_vat_rate']) c
                    WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='company_settings' AND column_name=c)), '(none, all already there)')
  UNION ALL SELECT 5, 'company_settings rows (one per company) and the value of fiscal_year today',
         (SELECT count(*)::text || ' rows; fiscal_year: ' || COALESCE(string_agg(DISTINCT fiscal_year, ', '), '-') FROM public.company_settings)
  UNION ALL SELECT 6, 'org_invitations: e-mail columns 059 will ADD that are not there yet',
         COALESCE((SELECT string_agg(c, ', ') FROM unnest(ARRAY['emailed_at','last_emailed_at','email_status','emailed_by']) c
                    WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='org_invitations' AND column_name=c)), '(none, all already there)')
  UNION ALL SELECT 7, 'org_invitations by status (pending / accepted / revoked)',
         (SELECT COALESCE(string_agg(status || ': ' || n, ', '), 'none') FROM (SELECT status, count(*) n FROM public.org_invitations GROUP BY status) s)
  UNION ALL SELECT 8, 'profiles with a photo URL already (kept; avatar_url is still written)',
         (SELECT count(*)::text FROM public.profiles WHERE avatar_url IS NOT NULL AND avatar_url <> '')
  UNION ALL SELECT 9, 'user_preferences rows (reused for notification and preference switches)',
         (SELECT count(*)::text FROM public.user_preferences)
  UNION ALL SELECT 10, 'storage buckets avatars / company-logos today',
         COALESCE((SELECT string_agg(id || ' (public=' || public || ')', ', ') FROM storage.buckets WHERE id IN ('avatars','company-logos')), 'neither exists yet')
  UNION ALL SELECT 11, 'companies (the sign-in logo is only shown when there is exactly one)',
         (SELECT count(*)::text FROM public.organizations)
) x ORDER BY ord;
