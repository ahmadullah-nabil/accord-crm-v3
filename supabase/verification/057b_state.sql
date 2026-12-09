-- ═══════════════════════════════════════════════════════════════════════════
-- 057b — NO EMPTY OFFER VERSIONS: IS IT APPLIED?   (READ ONLY)
-- Run in Supabase → SQL Editor AFTER 057b_remove_empty_offer_versions.sql. One SELECT, changes nothing.
-- PASS / FAIL per check; INFO rows are for you to look at.
-- ═══════════════════════════════════════════════════════════════════════════
SELECT * FROM (
  SELECT 10 AS ord, 'no empty version remains on a lead that has no version with data' AS "check",
         CASE WHEN (SELECT count(*) FROM public.lead_offer_versions v
                     WHERE COALESCE(v.one_time,0) = 0 AND COALESCE(v.recurring_amount,0) = 0 AND COALESCE(v.rate_per_employee,0) = 0
                       AND v.sent_date IS NULL
                       AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions o WHERE o.lead_id = v.lead_id AND o.id <> v.id
                                        AND (COALESCE(o.one_time,0) > 0 OR COALESCE(o.recurring_amount,0) > 0
                                             OR COALESCE(o.rate_per_employee,0) > 0 OR o.sent_date IS NOT NULL))) = 0
              THEN 'PASS' ELSE 'FAIL' END AS result,
         (SELECT count(*) FROM public.lead_offer_versions v
           WHERE COALESCE(v.one_time,0) = 0 AND COALESCE(v.recurring_amount,0) = 0 AND COALESCE(v.rate_per_employee,0) = 0
             AND v.sent_date IS NULL
             AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions o WHERE o.lead_id = v.lead_id AND o.id <> v.id
                              AND (COALESCE(o.one_time,0) > 0 OR COALESCE(o.recurring_amount,0) > 0
                                   OR COALESCE(o.rate_per_employee,0) > 0 OR o.sent_date IS NOT NULL)))::text || ' empty' AS detail
  UNION ALL SELECT 11, 'no lead with an empty offer and no version still has a proposal_version',
         CASE WHEN (SELECT count(*) FROM public.leads l
                     WHERE l.proposal_version IS NOT NULL
                       AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id)
                       AND COALESCE(l.otc,0) = 0 AND COALESCE(l.mmc,0) = 0 AND COALESCE(l.amc,0) = 0
                       AND COALESCE(l.rate_per_employee,0) = 0 AND l.proposal_sent_date IS NULL) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM public.leads l
           WHERE l.proposal_version IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id)
             AND COALESCE(l.otc,0) = 0 AND COALESCE(l.mmc,0) = 0 AND COALESCE(l.amc,0) = 0
             AND COALESCE(l.rate_per_employee,0) = 0 AND l.proposal_sent_date IS NULL)::text || ' leads'
  UNION ALL SELECT 12, 'leads.proposal_version has no default',
         CASE WHEN NOT EXISTS (SELECT 1 FROM information_schema.columns
                                WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'proposal_version'
                                  AND column_default IS NOT NULL)
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 13, 'the "versions are final" trigger exists and is enabled again',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgname = 'lead_offer_versions_no_update'
                              AND t.tgrelid = 'public.lead_offer_versions'::regclass AND t.tgenabled = 'O')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 14, 'revise_lead_offer refuses an empty offer (EMPTY_OFFER) and exists for authenticated only',
         CASE WHEN to_regprocedure('public.revise_lead_offer(uuid,jsonb)') IS NOT NULL
               AND position('EMPTY_OFFER' IN pg_get_functiondef('public.revise_lead_offer(uuid,jsonb)'::regprocedure)) > 0
               AND has_function_privilege('authenticated','public.revise_lead_offer(uuid,jsonb)','EXECUTE')
               AND NOT has_function_privilege('anon','public.revise_lead_offer(uuid,jsonb)','EXECUTE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 15, 'users can UPDATE only sent_date, proposal_label, change_note of a version (no prices), and still not DELETE',
         CASE WHEN has_column_privilege('authenticated','public.lead_offer_versions','sent_date','UPDATE')
               AND has_column_privilege('authenticated','public.lead_offer_versions','proposal_label','UPDATE')
               AND has_column_privilege('authenticated','public.lead_offer_versions','change_note','UPDATE')
               AND NOT has_column_privilege('authenticated','public.lead_offer_versions','one_time','UPDATE')
               AND NOT has_column_privilege('authenticated','public.lead_offer_versions','recurring_amount','UPDATE')
               AND NOT has_column_privilege('authenticated','public.lead_offer_versions','version','UPDATE')
               AND NOT has_table_privilege('authenticated','public.lead_offer_versions','DELETE')
               AND NOT has_column_privilege('anon','public.lead_offer_versions','sent_date','UPDATE')
              THEN 'PASS' ELSE 'FAIL' END, ''
  UNION ALL SELECT 16, 'version numbers per lead are still contiguous 1..n (leads with gaps; KEEP-EMPTY leads never have gaps)',
         CASE WHEN (SELECT count(*) FROM (SELECT lead_id FROM public.lead_offer_versions
                                           GROUP BY lead_id HAVING min(version) <> 1 OR max(version) <> count(*)) g) = 0
              THEN 'PASS' ELSE 'FAIL' END,
         (SELECT count(*) FROM (SELECT lead_id FROM public.lead_offer_versions
                                 GROUP BY lead_id HAVING min(version) <> 1 OR max(version) <> count(*)) g)::text || ' with gaps'
  -- "No lead lost a version that had data": a deleted row had all prices 0 and no sent date by construction (see the DELETE's
  -- WHERE in 057b), so nothing with data can have gone. What this file CAN show afterwards is below.
  UNION ALL SELECT 17, 'every version that migration 057 wrote and that has data is still there (count; compare with the preview)',
         'INFO', (SELECT count(*) FROM public.lead_offer_versions v
                   WHERE v.created_by = 'migration 057'
                     AND (COALESCE(v.one_time,0) > 0 OR COALESCE(v.recurring_amount,0) > 0
                          OR COALESCE(v.rate_per_employee,0) > 0 OR v.sent_date IS NOT NULL))::text || ' versions with data'
  UNION ALL SELECT 40, 'offer versions in total', 'INFO', (SELECT count(*) FROM public.lead_offer_versions)::text
  UNION ALL SELECT 41, 'leads with offer data in their old columns but no stored version (shown as v1 from the columns; fine)', 'INFO',
         (SELECT count(*) FROM public.leads l
           WHERE (COALESCE(l.otc,0) > 0 OR COALESCE(l.mmc,0) > 0 OR COALESCE(l.amc,0) > 0
                  OR COALESCE(l.rate_per_employee,0) > 0 OR l.proposal_sent_date IS NOT NULL)
             AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id))::text
) v ORDER BY ord;
