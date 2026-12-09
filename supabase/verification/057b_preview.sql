-- ═══════════════════════════════════════════════════════════════════════════
-- 057b — EMPTY OFFER VERSIONS PREVIEW   (READ ONLY — run BEFORE 057b_remove_empty_offer_versions.sql)
-- Accord CRM · step117a-fix
-- ═══════════════════════════════════════════════════════════════════════════
-- ONE SELECT: no INSERT, UPDATE, DELETE, CREATE or ALTER. Paste the whole file into Supabase → SQL Editor.
--
-- Row 1 (SUMMARY): how many version rows 057b would delete, how many leads keep their versions, how many leads would
-- have proposal_version cleared. Then one row per version that WOULD BE DELETED, with the reason.
-- "Empty" = one_time, recurring_amount and rate_per_employee all null or 0, and no sent date.
-- An empty version of a lead that ALSO has a version with data is KEPT (listed as KEEP-EMPTY so you can see it).

WITH ver AS (
  SELECT v.*, l.company, l.name AS lead_name, o.name AS org_name,
         (COALESCE(v.one_time, 0) = 0 AND COALESCE(v.recurring_amount, 0) = 0 AND COALESCE(v.rate_per_employee, 0) = 0
          AND v.sent_date IS NULL) AS is_empty,
         EXISTS (SELECT 1 FROM public.lead_offer_versions x
                  WHERE x.lead_id = v.lead_id AND x.id <> v.id
                    AND (COALESCE(x.one_time, 0) > 0 OR COALESCE(x.recurring_amount, 0) > 0
                         OR COALESCE(x.rate_per_employee, 0) > 0 OR x.sent_date IS NOT NULL)) AS lead_has_other_data
    FROM public.lead_offer_versions v
    JOIN public.leads l ON l.id = v.lead_id
    LEFT JOIN public.organizations o ON o.id = v.org_id
),
gone AS (SELECT * FROM ver WHERE is_empty AND NOT lead_has_other_data),
clear_label AS (
  SELECT l.id FROM public.leads l
   WHERE l.proposal_version IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM ver WHERE ver.lead_id = l.id AND NOT (ver.is_empty AND NOT ver.lead_has_other_data))
     AND COALESCE(l.otc, 0) = 0 AND COALESCE(l.mmc, 0) = 0 AND COALESCE(l.amc, 0) = 0
     AND COALESCE(l.rate_per_employee, 0) = 0 AND l.proposal_sent_date IS NULL
),
rows_out AS (
  SELECT 0 AS ord, 'SUMMARY'::text AS row_type, NULL::text AS organization, NULL::text AS lead, NULL::int AS version,
         NULL::text AS proposal_label,
         format('%s version row(s) would be DELETED; %s lead(s) keep at least one version after that (%s lead(s) lose all versions); '
                'proposal_version would be cleared on %s lead(s); %s empty version row(s) are KEPT because the lead also has a version with data',
                (SELECT count(*) FROM gone),
                (SELECT count(DISTINCT lead_id) FROM ver WHERE NOT (is_empty AND NOT lead_has_other_data)),
                (SELECT count(DISTINCT lead_id) FROM gone),
                (SELECT count(*) FROM clear_label),
                (SELECT count(*) FROM ver WHERE is_empty AND lead_has_other_data)) AS why
  UNION ALL
  SELECT 1, 'DELETE', org_name, COALESCE(company, lead_name), version, proposal_label,
         'all prices 0 and no sent date, and the lead has no other version with data'
    FROM gone
  UNION ALL
  SELECT 2, 'KEEP-EMPTY', org_name, COALESCE(company, lead_name), version, proposal_label,
         'empty, but the lead has another version with data: kept so the history stays complete'
    FROM ver WHERE is_empty AND lead_has_other_data
)
SELECT row_type, organization, lead, version, proposal_label, why
  FROM rows_out
 ORDER BY ord, organization, lead, version;
