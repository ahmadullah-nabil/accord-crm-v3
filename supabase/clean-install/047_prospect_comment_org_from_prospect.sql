-- ═══════════════════════════════════════════════════════════════════════════
-- 047 · A prospect comment always takes its company from its PROSPECT      (step106)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 044. Safe to re-run. One transaction. Changes NO policy, grant or
-- existing trigger: it adds one trigger and one function.
--
-- WHY
--   org_id on a comment used to come from the sign-in token (DEFAULT current_org_id()),
--   not from the prospect it belongs to. 044's check_parent trigger refuses a mismatch, but
--   the rule "the prospect is the single source of truth for the company" was only implied.
--
-- WHAT
--   BEFORE INSERT trigger  prospect_comments_a_org_from_prospect  (named "a_" so it runs
--   FIRST, before 044's triggers): sets NEW.org_id := the prospect's own org_id.
--   Row level security is unchanged and still decides who may write: WITH CHECK still
--   requires org_id = current_org_id(), so a session on another company is still refused,
--   never allowed. The client does not send org_id.
--
-- SECURITY IMPACT   none that loosens anything. SECURITY DEFINER only to read the prospect's
--   org_id (yes/no style: it returns nothing to the caller); EXECUTE is revoked from everyone.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.prospect_comments') IS NULL THEN missing := array_append(missing, 'table prospect_comments (044)'); END IF;
  IF to_regclass('public.prospects')         IS NULL THEN missing := array_append(missing, 'table prospects (042)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '047 cannot run: missing prerequisite(s): %. Run 042 and 044 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.prospect_comments_org_from_prospect()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_org UUID;
BEGIN
  SELECT p.org_id INTO v_org FROM public.prospects p WHERE p.id = NEW.prospect_id;
  IF v_org IS NOT NULL THEN
    NEW.org_id := v_org;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prospect_comments_org_from_prospect() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospect_comments_a_org_from_prospect ON public.prospect_comments;
CREATE TRIGGER prospect_comments_a_org_from_prospect
  BEFORE INSERT ON public.prospect_comments
  FOR EACH ROW EXECUTE FUNCTION public.prospect_comments_org_from_prospect();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.prospect_comments'::regclass
                  AND tgname = 'prospect_comments_a_org_from_prospect' AND NOT tgisinternal) THEN
    RAISE EXCEPTION '047 verify FAILED: trigger missing. Rolled back.';
  END IF;
  RAISE NOTICE '047 VERIFY: PASS — comments take their company from their prospect.';
END $$;

COMMIT;
