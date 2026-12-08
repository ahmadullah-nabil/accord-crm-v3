-- ═══════════════════════════════════════════════════════════════════════════
-- 048 · REPAIR: move prospect comments to their prospect's company          (step106)
-- ═══════════════════════════════════════════════════════════════════════════
-- ⚠ THIS CHANGES DATA. Do NOT run it blind.
--   1. Run supabase/verification/106_prospect_comment_orgs.sql first (read only).
--   2. Run this ONLY if that listing shows rows flagged MISMATCH.
-- It does nothing (0 rows) when there are none. One transaction, safe to re-run.
--
-- It sets prospect_comments.org_id := the prospect's org_id for exactly the flagged rows.
-- Comments are never deleted, text and authors are untouched. A comment that was hidden
-- because it sat under another company reappears on its prospect.
-- The "frozen identity" trigger of 044 forbids changing org_id on UPDATE, so it is switched
-- off for this one statement only, inside the transaction, and switched back on.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.prospect_comments') IS NULL OR to_regclass('public.prospects') IS NULL THEN
    RAISE EXCEPTION '048 cannot run: prospect_comments / prospects missing (042, 044). Nothing was changed.';
  END IF;
END $$;

ALTER TABLE public.prospect_comments DISABLE TRIGGER prospect_comments_before_write;

WITH moved AS (
  UPDATE public.prospect_comments c
     SET org_id = p.org_id
    FROM public.prospects p
   WHERE p.id = c.prospect_id AND c.org_id IS DISTINCT FROM p.org_id
  RETURNING c.id
)
SELECT count(*) AS comments_moved FROM moved;

ALTER TABLE public.prospect_comments ENABLE TRIGGER prospect_comments_before_write;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.prospect_comments c JOIN public.prospects p ON p.id = c.prospect_id
              WHERE c.org_id IS DISTINCT FROM p.org_id) THEN
    RAISE EXCEPTION '048 verify FAILED: mismatched comments remain. Rolled back.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.prospect_comments'::regclass
                  AND tgname = 'prospect_comments_before_write' AND tgenabled = 'O') THEN
    RAISE EXCEPTION '048 verify FAILED: the identity trigger is not enabled again. Rolled back.';
  END IF;
  RAISE NOTICE '048 VERIFY: PASS — every comment sits in its prospect''s company.';
END $$;

COMMIT;
