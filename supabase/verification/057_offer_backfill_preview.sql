-- ═══════════════════════════════════════════════════════════════════════════
-- 057 — OFFER BACKFILL PREVIEW   (READ ONLY — run BEFORE 057_offer_versions_headcount.sql)
-- Accord CRM · step117a
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Shows which leads will get a version 1 from their old offer / proposal columns, and the exact
-- numbers v1 will carry (nothing is recalculated). ONE SELECT: no INSERT, UPDATE, DELETE, CREATE or ALTER.
-- Paste the whole file into Supabase → SQL Editor.
--
-- Row 1 is a SUMMARY (the counts are in "note"). Then one row per lead, row_type:
--   BOTH      offer data and proposal data
--   OFFER     offer data only
--   PROPOSAL  proposal data only (proposal date / version text, no prices)
-- A lead with neither gets no version.
-- "Offer data" = otc, mmc or amc above 0, or a pricing mode, or a rate per employee.
-- "Proposal data" = a proposal sent date, or a proposal version text.
-- Check the AMC rows: a lead on annual pricing stores its yearly fee in amc (mmc may be 0).

WITH l AS (
  SELECT x.*, o.name AS org_name,
         (COALESCE(x.otc, 0) > 0 OR COALESCE(x.mmc, 0) > 0 OR COALESCE(x.amc, 0) > 0
          OR x.pricing_mode IS NOT NULL OR x.rate_per_employee IS NOT NULL) AS has_offer,
         (x.proposal_sent_date IS NOT NULL OR NULLIF(btrim(x.proposal_version), '') IS NOT NULL) AS has_proposal
    FROM public.leads x
    LEFT JOIN public.organizations o ON o.id = x.org_id
),
rows_out AS (
  SELECT 0 AS ord, 'SUMMARY'::text AS row_type, NULL::uuid AS lead_id, NULL::uuid AS org_id,
         NULL::text AS organization, NULL::text AS company, NULL::text AS status,
         NULL::numeric AS otc, NULL::numeric AS mmc, NULL::numeric AS amc, NULL::text AS recurring_type,
         NULL::text AS pricing_mode, NULL::numeric AS rate_per_employee,
         NULL::integer AS billing_start_offset_months, NULL::integer AS headcount,
         NULL::date AS proposal_sent_date, NULL::text AS proposal_version,
         format('%s leads in total; will get v1: %s (both %s, offer only %s, proposal only %s); no version: %s; annual (AMC) leads among them: %s; per-employee leads among them: %s',
                count(*),
                count(*) FILTER (WHERE has_offer OR has_proposal),
                count(*) FILTER (WHERE has_offer AND has_proposal),
                count(*) FILTER (WHERE has_offer AND NOT has_proposal),
                count(*) FILTER (WHERE has_proposal AND NOT has_offer),
                count(*) FILTER (WHERE NOT has_offer AND NOT has_proposal),
                count(*) FILTER (WHERE (has_offer OR has_proposal) AND recurring_type = 'amc'),
                count(*) FILTER (WHERE (has_offer OR has_proposal) AND pricing_mode = 'per_employee')) AS note
    FROM l
  UNION ALL
  SELECT 1,
         CASE WHEN has_offer AND has_proposal THEN 'BOTH' WHEN has_offer THEN 'OFFER' ELSE 'PROPOSAL' END,
         id, org_id, org_name, company, status,
         otc, mmc, amc, recurring_type, pricing_mode, rate_per_employee,
         billing_start_offset_months, headcount, proposal_sent_date, proposal_version,
         NULL::text
    FROM l
   WHERE has_offer OR has_proposal
)
SELECT row_type, lead_id, org_id, organization, company, status, otc, mmc, amc, recurring_type,
       pricing_mode, rate_per_employee, billing_start_offset_months, headcount,
       proposal_sent_date, proposal_version, note
  FROM rows_out
 ORDER BY ord, organization, company, lead_id;
