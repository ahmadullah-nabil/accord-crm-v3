-- ═══════════════════════════════════════════════════════════════════════════
-- 057 — OFFER VERSIONS, MONTHLY HEADCOUNT, PER-EMPLOYEE SYNC: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 057_offer_versions_headcount.sql. One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'both tables exist with row level security on' AS "check",
         CASE WHEN (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                     WHERE n.nspname = 'public' AND c.relname IN ('lead_offer_versions','client_headcount_months') AND c.relrowsecurity) = 2
              THEN 'PASS' ELSE 'FAIL' END AS result, '' AS detail
  UNION ALL SELECT 11, 'tenant isolation (RESTRICTIVE) policy exists on both tables',
         CASE WHEN (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND permissive = 'RESTRICTIVE'
                      AND policyname IN ('lead_offer_versions_tenant_isolation','client_headcount_months_tenant_isolation')) = 2
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 12, 'lead_offer_versions has NO update / delete policy',
         CASE WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lead_offer_versions'
                                 AND permissive = 'PERMISSIVE' AND cmd IN ('UPDATE','DELETE','ALL'))
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'lead_offer_versions: authenticated can only SELECT and INSERT; anon nothing',
         CASE WHEN has_table_privilege('authenticated','public.lead_offer_versions','SELECT')
               AND has_table_privilege('authenticated','public.lead_offer_versions','INSERT')
               AND NOT has_table_privilege('authenticated','public.lead_offer_versions','UPDATE')
               AND NOT has_table_privilege('authenticated','public.lead_offer_versions','DELETE')
               AND NOT has_table_privilege('anon','public.lead_offer_versions','SELECT')
               AND NOT has_table_privilege('anon','public.lead_offer_versions','INSERT')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'client_headcount_months: authenticated can SELECT, INSERT, UPDATE but not DELETE; no delete policy; anon nothing',
         CASE WHEN has_table_privilege('authenticated','public.client_headcount_months','SELECT')
               AND has_table_privilege('authenticated','public.client_headcount_months','INSERT')
               AND has_table_privilege('authenticated','public.client_headcount_months','UPDATE')
               AND NOT has_table_privilege('authenticated','public.client_headcount_months','DELETE')
               AND NOT has_table_privilege('anon','public.client_headcount_months','SELECT')
               AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'client_headcount_months'
                                 AND permissive = 'PERMISSIVE' AND cmd IN ('DELETE','ALL'))
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'revise_lead_offer: authenticated can run it, anon cannot',
         CASE WHEN to_regprocedure('public.revise_lead_offer(uuid,jsonb)') IS NOT NULL
               AND has_function_privilege('authenticated','public.revise_lead_offer(uuid,jsonb)','EXECUTE')
               AND NOT has_function_privilege('anon','public.revise_lead_offer(uuid,jsonb)','EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 16, 'client_headcount_for: authenticated can run it, anon cannot',
         CASE WHEN to_regprocedure('public.client_headcount_for(uuid,date)') IS NOT NULL
               AND has_function_privilege('authenticated','public.client_headcount_for(uuid,date)','EXECUTE')
               AND NOT has_function_privilege('anon','public.client_headcount_for(uuid,date)','EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 17, 'set_client_headcount_month: authenticated can run it, anon cannot',
         CASE WHEN to_regprocedure('public.set_client_headcount_month(uuid,date,integer)') IS NOT NULL
               AND has_function_privilege('authenticated','public.set_client_headcount_month(uuid,date,integer)','EXECUTE')
               AND NOT has_function_privilege('anon','public.set_client_headcount_month(uuid,date,integer)','EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 18, 'the four triggers exist (versions are final, headcount to month, per-employee sync, fill org)',
         CASE WHEN (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN
                      ('lead_offer_versions_no_update','clients_headcount_to_month','clients_sync_per_employee','lead_offer_versions_fill_org')) = 4
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 20, 'every lead with offer / proposal data has a version (missing count)',
         CASE WHEN (SELECT count(*) FROM public.leads l
                     WHERE (COALESCE(l.otc,0) > 0 OR COALESCE(l.mmc,0) > 0 OR COALESCE(l.amc,0) > 0
                            OR l.pricing_mode IS NOT NULL OR l.rate_per_employee IS NOT NULL
                            OR l.proposal_sent_date IS NOT NULL OR NULLIF(btrim(l.proposal_version),'') IS NOT NULL)
                       AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id)) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.leads l
           WHERE (COALESCE(l.otc,0) > 0 OR COALESCE(l.mmc,0) > 0 OR COALESCE(l.amc,0) > 0
                  OR l.pricing_mode IS NOT NULL OR l.rate_per_employee IS NOT NULL
                  OR l.proposal_sent_date IS NOT NULL OR NULLIF(btrim(l.proposal_version),'') IS NOT NULL)
             AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id))::text || ' missing'
  UNION ALL SELECT 21, 'leads with exactly one version: that version equals the lead''s old columns (mismatch count)',
         CASE WHEN (SELECT count(*) FROM public.leads l JOIN public.lead_offer_versions v ON v.lead_id = l.id
                     WHERE (SELECT count(*) FROM public.lead_offer_versions x WHERE x.lead_id = l.id) = 1
                       AND NOT (v.recurring_type = l.recurring_type
                            AND v.one_time = COALESCE(l.otc, 0)
                            AND v.recurring_amount = CASE WHEN l.recurring_type = 'amc' THEN COALESCE(l.amc, 0) ELSE COALESCE(l.mmc, 0) END
                            AND v.pricing_mode IS NOT DISTINCT FROM l.pricing_mode
                            AND v.rate_per_employee IS NOT DISTINCT FROM l.rate_per_employee
                            AND (v.covers_up_to IS NULL OR v.covers_up_to = l.headcount)
                            AND v.billing_start_offset_months IS NOT DISTINCT FROM l.billing_start_offset_months
                            AND v.sent_date IS NOT DISTINCT FROM l.proposal_sent_date
                            AND (v.proposal_label IS NOT DISTINCT FROM NULLIF(btrim(l.proposal_version), '')
                                 OR (v.proposal_label IS NULL AND l.proposal_version = 'V' || v.version::text)))) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.leads l JOIN public.lead_offer_versions v ON v.lead_id = l.id
           WHERE (SELECT count(*) FROM public.lead_offer_versions x WHERE x.lead_id = l.id) = 1
             AND NOT (v.recurring_type = l.recurring_type
                  AND v.one_time = COALESCE(l.otc, 0)
                  AND v.recurring_amount = CASE WHEN l.recurring_type = 'amc' THEN COALESCE(l.amc, 0) ELSE COALESCE(l.mmc, 0) END
                  AND v.pricing_mode IS NOT DISTINCT FROM l.pricing_mode
                  AND v.rate_per_employee IS NOT DISTINCT FROM l.rate_per_employee
                  AND (v.covers_up_to IS NULL OR v.covers_up_to = l.headcount)
                  AND v.billing_start_offset_months IS NOT DISTINCT FROM l.billing_start_offset_months
                  AND v.sent_date IS NOT DISTINCT FROM l.proposal_sent_date
                  AND (v.proposal_label IS NOT DISTINCT FROM NULLIF(btrim(l.proposal_version), '')
                       OR (v.proposal_label IS NULL AND l.proposal_version = 'V' || v.version::text))))::text || ' mismatching'
  UNION ALL SELECT 22, 'version numbers per lead are contiguous 1..n (leads with gaps)',
         CASE WHEN (SELECT count(*) FROM (SELECT lead_id FROM public.lead_offer_versions
                                           GROUP BY lead_id HAVING min(version) <> 1 OR max(version) <> count(*)) g) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM (SELECT lead_id FROM public.lead_offer_versions
                                 GROUP BY lead_id HAVING min(version) <> 1 OR max(version) <> count(*)) g)::text || ' with gaps'
  UNION ALL SELECT 23, 'no client with active per-employee terms is left with pricing_model other than per_employee',
         CASE WHEN (SELECT count(*) FROM public.clients c
                     WHERE EXISTS (SELECT 1 FROM public.client_commercial_terms t
                                    WHERE t.client_id = c.id AND t.status = 'active' AND t.pricing_mode = 'per_employee')
                       AND c.pricing_model IS DISTINCT FROM 'per_employee') = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.clients c
           WHERE EXISTS (SELECT 1 FROM public.client_commercial_terms t
                          WHERE t.client_id = c.id AND t.status = 'active' AND t.pricing_mode = 'per_employee')
             AND c.pricing_model IS DISTINCT FROM 'per_employee')::text || ' left'
  UNION ALL SELECT 40, 'offer versions in total', 'INFO', (SELECT count(*) FROM public.lead_offer_versions)::text
  UNION ALL SELECT 41, 'monthly headcount entries in total', 'INFO', (SELECT count(*) FROM public.client_headcount_months)::text
) v ORDER BY ord;
