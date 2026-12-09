-- ═══════════════════════════════════════════════════════════════════════════
-- 057 — BILLING CHANGE PREVIEW   (READ ONLY — run BEFORE 057_offer_versions_headcount.sql)
-- Accord CRM · step117a
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Every per-employee client, with the monthly amount the app shows TODAY and the amount the new rule gives.
-- ONE SELECT: no INSERT, UPDATE, DELETE, CREATE or ALTER. Paste the whole file into Supabase → SQL Editor.
--
-- A client is "per-employee" if clients.pricing_model = 'per_employee' OR its active terms have pricing_mode 'per_employee'.
-- The rate is the active terms' rate when the terms are per-employee, otherwise clients.rate_per_employee.
--
--   today_shown_by_app   what src/lib/clientPricing.js shows now: monthly_override if set; else fixed_fee when
--                        pricing_model = 'fixed' (a terms save stores the price as fixed_fee, frozen at that moment);
--                        else rate x clients.headcount.
--   rate_x_headcount     rate x clients.headcount (the figure in your question), for comparison.
--   new_rule_amount      rate x the headcount of the current month (Asia/Dhaka). The month table does not exist yet,
--                        so the current month's headcount is the last known one = clients.headcount. monthly_override,
--                        if set, still wins (the design does not change it).
--   difference           new_rule_amount - today_shown_by_app
-- status: SAME | DIFFERENT | CANNOT_COMPUTE (rate or headcount missing; shown as "—" in the app).
-- Row 1 is a SUMMARY. Annual (AMC) terms: the monthly amount is the yearly price / 12, as in the app.

WITH cur AS (SELECT date_trunc('month', (now() AT TIME ZONE 'Asia/Dhaka'))::date AS this_month),
base AS (
  SELECT c.org_id, c.id AS client_id, c.name AS client, c.pricing_model, c.currency,
         c.headcount AS clients_headcount, c.monthly_override, c.fixed_fee,
         k.pricing_mode AS terms_mode, k.headcount AS terms_headcount, k.recurring_type,
         CASE WHEN k.pricing_mode = 'per_employee' THEN k.rate_per_employee ELSE c.rate_per_employee END AS rate
    FROM public.clients c
    LEFT JOIN public.client_commercial_terms k ON k.client_id = c.id AND k.status = 'active'
   WHERE c.pricing_model = 'per_employee' OR k.pricing_mode = 'per_employee'
),
calc AS (
  SELECT b.*,
         CASE WHEN monthly_override IS NOT NULL THEN monthly_override
              WHEN pricing_model = 'fixed' THEN fixed_fee
              WHEN pricing_model = 'per_employee' AND rate IS NOT NULL AND clients_headcount IS NOT NULL THEN rate * clients_headcount
         END AS today_shown_by_app,
         CASE WHEN rate IS NOT NULL AND clients_headcount IS NOT NULL THEN rate * clients_headcount END AS rate_x_headcount,
         CASE WHEN monthly_override IS NOT NULL THEN monthly_override
              WHEN rate IS NOT NULL AND clients_headcount IS NOT NULL THEN rate * clients_headcount
         END AS new_rule_amount
    FROM base b
),
g AS (
  SELECT calc.*, calc.new_rule_amount - calc.today_shown_by_app AS difference,
         CASE WHEN new_rule_amount IS NULL THEN 'CANNOT_COMPUTE'
              WHEN today_shown_by_app IS NULL OR round(new_rule_amount, 2) <> round(today_shown_by_app, 2) THEN 'DIFFERENT'
              ELSE 'SAME' END AS status
    FROM calc
),
rows_out AS (
  SELECT 0 AS ord, 'SUMMARY'::text AS row_type, NULL::uuid AS org_id, NULL::text AS organization,
         NULL::uuid AS client_id, NULL::text AS client, NULL::text AS currency, NULL::text AS pricing_model,
         NULL::text AS terms_mode, NULL::numeric AS rate, NULL::integer AS clients_headcount, NULL::integer AS terms_headcount,
         NULL::numeric AS monthly_override, NULL::numeric AS today_shown_by_app, NULL::numeric AS rate_x_headcount,
         NULL::numeric AS new_rule_amount, NULL::numeric AS difference,
         format('%s per-employee clients; same %s; different %s; cannot compute %s; total today %s; total new rule %s (amounts of different currencies are added here, check the currency column)',
                count(*), count(*) FILTER (WHERE status = 'SAME'), count(*) FILTER (WHERE status = 'DIFFERENT'),
                count(*) FILTER (WHERE status = 'CANNOT_COMPUTE'),
                COALESCE(sum(today_shown_by_app), 0), COALESCE(sum(new_rule_amount), 0)) AS status
    FROM g
  UNION ALL
  SELECT 1, 'CLIENT', g.org_id, o.name, g.client_id, g.client, g.currency, g.pricing_model, g.terms_mode, g.rate,
         g.clients_headcount, g.terms_headcount, g.monthly_override, g.today_shown_by_app, g.rate_x_headcount,
         g.new_rule_amount, g.difference, g.status
    FROM g LEFT JOIN public.organizations o ON o.id = g.org_id
)
SELECT row_type, org_id, organization, client_id, client, currency, pricing_model, terms_mode, rate,
       clients_headcount, terms_headcount, monthly_override, today_shown_by_app, rate_x_headcount,
       new_rule_amount, difference, status,
       (SELECT this_month FROM cur) AS month_used
  FROM rows_out
 ORDER BY ord, (CASE status WHEN 'DIFFERENT' THEN 0 WHEN 'CANNOT_COMPUTE' THEN 1 ELSE 2 END), organization, client, client_id;
