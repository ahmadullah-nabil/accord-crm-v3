-- ═══════════════════════════════════════════════════════════════════════════
-- 058 — PREVIEW (READ ONLY). Run BEFORE 058_client_offboarding.sql. Changes nothing.
-- Which clients have a contract end date, which already ended, which the app would flag
-- "Contract ended on <date>, renewal not recorded", and which end in the next 30/60/90 days.
-- "Effective end" = the later of clients.contract_end_date and (active terms start + lock months − 1 day).
-- ═══════════════════════════════════════════════════════════════════════════
WITH t AS (
  SELECT c.id, c.name, c.status, c.contract_end_date,
         (SELECT (x.start_date + make_interval(months => x.lock_months))::date - 1
            FROM public.client_commercial_terms x WHERE x.client_id = c.id AND x.status = 'active' LIMIT 1) AS terms_end,
         (SELECT x.start_date FROM public.client_commercial_terms x WHERE x.client_id = c.id AND x.status = 'active' LIMIT 1) AS terms_start
    FROM public.clients c
), e AS (
  SELECT t.*,
         CASE WHEN t.terms_start IS NOT NULL AND t.contract_end_date IS NOT NULL AND t.terms_start > t.contract_end_date
              THEN GREATEST(t.contract_end_date, t.terms_end) ELSE t.contract_end_date END AS eff_end,
         (t.terms_start IS NOT NULL AND t.contract_end_date IS NOT NULL AND t.terms_start > t.contract_end_date) AS renewed
    FROM t
), d AS (SELECT e.*, (now() AT TIME ZONE 'Asia/Dhaka')::date AS today FROM e)
SELECT * FROM (
  SELECT 1 AS ord, 'clients in total' AS item, count(*)::text AS n, '' AS names FROM d
  UNION ALL SELECT 2, 'with a contract end date', count(*)::text, '' FROM d WHERE eff_end IS NOT NULL
  UNION ALL SELECT 3, 'without a contract end date (never listed as ending soon)', count(*)::text, '' FROM d WHERE eff_end IS NULL
  UNION ALL SELECT 4, 'contract already ended', count(*)::text, '' FROM d WHERE eff_end < today
  UNION ALL SELECT 5, 'WOULD BE FLAGGED "renewal not recorded" (ended, not offboarded, no newer terms)', count(*)::text,
         COALESCE(string_agg(name, ', ' ORDER BY eff_end), '') FROM d WHERE eff_end < today AND status IS DISTINCT FROM 'Offboarded' AND NOT renewed
  UNION ALL SELECT 6, 'ending in the next 30 days', count(*)::text, COALESCE(string_agg(name, ', ' ORDER BY eff_end), '') FROM d WHERE eff_end BETWEEN today AND today + 30
  UNION ALL SELECT 7, 'ending in 31 to 60 days', count(*)::text, COALESCE(string_agg(name, ', ' ORDER BY eff_end), '') FROM d WHERE eff_end BETWEEN today + 31 AND today + 60
  UNION ALL SELECT 8, 'ending in 61 to 90 days', count(*)::text, COALESCE(string_agg(name, ', ' ORDER BY eff_end), '') FROM d WHERE eff_end BETWEEN today + 61 AND today + 90
  UNION ALL SELECT 9, 'already marked Offboarded (before this migration)', count(*)::text, COALESCE(string_agg(name, ', '), '') FROM d WHERE status = 'Offboarded'
  UNION ALL SELECT 10, 'clients that would be allowed to be deleted today (created < 14 days ago)', count(*)::text, COALESCE(string_agg(name, ', '), '')
         FROM public.clients WHERE created_at > now() - interval '14 days'
) r ORDER BY ord;
