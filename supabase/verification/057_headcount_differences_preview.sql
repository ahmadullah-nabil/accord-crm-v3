-- ═══════════════════════════════════════════════════════════════════════════
-- 057 — HEADCOUNT DIFFERENCES PREVIEW   (READ ONLY — run BEFORE 057_offer_versions_headcount.sql)
-- Accord CRM · step117a
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Lists every client where the one Headcount (clients.headcount) and a stored "up to" number disagree,
-- so you can decide per client. Nothing is merged or changed. ONE SELECT: no INSERT, UPDATE, DELETE, CREATE or ALTER.
-- Paste the whole file into Supabase → SQL Editor.
--
-- Row 1 is a SUMMARY (counts in "reasons"). Then one row per client; "reasons" names EVERY difference that applies,
-- separated by " + ". A client appears only if at least one of these is true:
--   headcount <> employees_covered          (clients.employees_covered is set and differs)
--   headcount <> terms headcount            (the active terms were saved with another headcount)
--   headcount <> employee_cap               (the active terms have a cap and it differs)
--   headcount above the tier up_to          (the tier the active terms picked covers fewer employees than the headcount;
--                                            this is where the amber note will show)
-- Columns: client_headcount (clients), employees_covered (clients), terms_headcount, employee_cap, tier_up_to
-- (the up_to of the tier chosen by the terms headcount, flat-tier terms only), top_tier_up_to.

WITH t AS (
  SELECT c.org_id, c.id AS client_id, c.name AS client, c.pricing_model,
         c.headcount AS client_headcount, c.employees_covered,
         k.id AS terms_id, k.pricing_mode, k.headcount AS terms_headcount, k.employee_cap,
         CASE WHEN k.id IS NOT NULL AND k.pricing_mode = 'flat_tier' THEN
              (SELECT min((e->>'up_to')::numeric) FROM jsonb_array_elements(k.tiers) e
                WHERE (e->>'up_to')::numeric >= k.headcount) END AS tier_up_to,
         CASE WHEN k.id IS NOT NULL THEN
              (SELECT max((e->>'up_to')::numeric) FROM jsonb_array_elements(k.tiers) e) END AS top_tier_up_to
    FROM public.clients c
    LEFT JOIN public.client_commercial_terms k ON k.client_id = c.id AND k.status = 'active'
),
f AS (
  SELECT t.*,
         (employees_covered IS NOT NULL AND client_headcount IS DISTINCT FROM employees_covered) AS d_covered,
         (terms_id IS NOT NULL AND client_headcount IS DISTINCT FROM terms_headcount)            AS d_terms,
         (employee_cap IS NOT NULL AND client_headcount IS DISTINCT FROM employee_cap)           AS d_cap,
         (client_headcount IS NOT NULL AND COALESCE(tier_up_to, 0) > 0 AND client_headcount > tier_up_to) AS d_tier,
         (client_headcount IS NOT NULL AND terms_id IS NOT NULL AND pricing_mode = 'flat_tier' AND tier_up_to IS NULL) AS d_notier
    FROM t
),
g AS (
  SELECT f.*,
         concat_ws(' + ',
           CASE WHEN d_covered THEN 'headcount differs from employees_covered' END,
           CASE WHEN d_terms   THEN 'headcount differs from the active terms headcount' END,
           CASE WHEN d_cap     THEN 'headcount differs from employee_cap' END,
           CASE WHEN d_tier    THEN 'headcount is above the tier up_to (amber note)' END,
           CASE WHEN d_notier  THEN 'no tier covers the terms headcount' END) AS reasons
    FROM f
),
rows_out AS (
  SELECT 0 AS ord, 'SUMMARY'::text AS row_type, NULL::uuid AS org_id, NULL::text AS organization,
         NULL::uuid AS client_id, NULL::text AS client, NULL::text AS pricing_model,
         NULL::integer AS client_headcount, NULL::integer AS employees_covered, NULL::integer AS terms_headcount,
         NULL::integer AS employee_cap, NULL::numeric AS tier_up_to, NULL::numeric AS top_tier_up_to,
         format('%s clients; listed below: %s (employees_covered differs %s, terms headcount differs %s, cap differs %s, above tier %s, no tier %s); clients with no difference: %s',
                count(*), count(*) FILTER (WHERE reasons <> ''),
                count(*) FILTER (WHERE d_covered), count(*) FILTER (WHERE d_terms), count(*) FILTER (WHERE d_cap),
                count(*) FILTER (WHERE d_tier), count(*) FILTER (WHERE d_notier),
                count(*) FILTER (WHERE reasons = '')) AS reasons
    FROM g
  UNION ALL
  SELECT 1, 'CLIENT', g.org_id, o.name, g.client_id, g.client, g.pricing_model,
         g.client_headcount, g.employees_covered, g.terms_headcount, g.employee_cap,
         g.tier_up_to, g.top_tier_up_to, g.reasons
    FROM g LEFT JOIN public.organizations o ON o.id = g.org_id
   WHERE g.reasons <> ''
)
SELECT row_type, org_id, organization, client_id, client, pricing_model, client_headcount, employees_covered,
       terms_headcount, employee_cap, tier_up_to, top_tier_up_to, reasons
  FROM rows_out
 ORDER BY ord, organization, client, client_id;
