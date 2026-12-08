-- ═══════════════════════════════════════════════════════════════════════════
-- 106 — PROSPECT COMMENTS: company of the comment vs company of its prospect  (READ ONLY)
-- ═══════════════════════════════════════════════════════════════════════════
-- Paste into Supabase → SQL Editor and run. One SELECT: changes nothing.
-- A row with flag = 'MISMATCH' is a comment saved under a different company than its
-- prospect: it can be saved but never shown. No rows flagged = this is NOT the cause.
-- Send back the first 20 rows (newest first) and the count of MISMATCH rows.
SELECT
  c.id                                    AS comment_id,
  c.created_at,
  c.org_id                                AS comment_org_id,
  p.org_id                                AS prospect_org_id,
  c.prospect_id,
  c.created_by,
  CASE WHEN c.org_id IS DISTINCT FROM p.org_id THEN 'MISMATCH' ELSE 'ok' END AS flag
FROM public.prospect_comments c
LEFT JOIN public.prospects p ON p.id = c.prospect_id
ORDER BY (c.org_id IS DISTINCT FROM p.org_id) DESC, c.created_at DESC
LIMIT 200;
