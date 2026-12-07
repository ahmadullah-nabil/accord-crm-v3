-- ═══════════════════════════════════════════════════════════════════════════
-- 035 — LEADS: DESIGNATION + NEW SOURCE LIST
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
-- RUN IN THE SUPABASE SQL EDITOR. RUN AFTER: 034 (needs leads.source_other).
-- One transaction; safe to re-run. Does not touch RLS, policies, auth, or stage.
--
--   leads.designation   NEW, text, nullable. (contacts.designation already
--                       exists; leads had no equivalent, so this mirrors it.)
--
--   leads.source        remapped to exactly:
--                         Web Search, Social Media, Outreach, Recommendation,
--                         Tender, Other
--                       Nothing is lost: where the old value carried meaning the
--                       old text moves into leads.source_other (the detail box).
--     Referral   -> Recommendation
--     Website    -> Web Search
--     Cold Call  -> Outreach
--     LinkedIn   -> Social Media
--     Partner    -> Recommendation, detail "Partner"   (if no detail yet)
--     Trade Show -> Other,          detail "Trade Show" (if no detail yet)
--     Tender / Other stay
--     anything else (non-blank) -> Other, detail = the old text (if no detail yet)
--     NULL / '' stay as they are (a lead with no source).
--   There is no CHECK or enum on leads.source (003 .. 034), so none to change.
--   The column is kept as source_other; only the label in the app changed.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    missing := array_append(missing, 'table public.leads');
  ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'leads'
                       AND column_name = 'source_other') THEN
    missing := array_append(missing, 'column leads.source_other (034 not applied)');
  END IF;
  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION '035 cannot run — missing: %. Apply 034 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS designation TEXT;

-- Idempotent: after one run every source is one of the six, so the WHERE
-- matches nothing the second time.
UPDATE public.leads
   SET source_other = CASE
         WHEN lower(btrim(source)) = 'partner'    THEN COALESCE(NULLIF(btrim(source_other), ''), 'Partner')
         WHEN lower(btrim(source)) = 'trade show' THEN COALESCE(NULLIF(btrim(source_other), ''), 'Trade Show')
         WHEN lower(btrim(source)) IN ('referral','website','cold call','linkedin',
                                       'web search','social media','outreach',
                                       'recommendation','tender','other')
                                                  THEN source_other
         ELSE COALESCE(NULLIF(btrim(source_other), ''), btrim(source))
       END,
       source = CASE lower(btrim(source))
         WHEN 'referral'       THEN 'Recommendation'
         WHEN 'website'        THEN 'Web Search'
         WHEN 'cold call'      THEN 'Outreach'
         WHEN 'linkedin'       THEN 'Social Media'
         WHEN 'partner'        THEN 'Recommendation'
         WHEN 'trade show'     THEN 'Other'
         WHEN 'web search'     THEN 'Web Search'
         WHEN 'social media'   THEN 'Social Media'
         WHEN 'outreach'       THEN 'Outreach'
         WHEN 'recommendation' THEN 'Recommendation'
         WHEN 'tender'         THEN 'Tender'
         WHEN 'other'          THEN 'Other'
         ELSE 'Other'
       END
 WHERE source IS NOT NULL
   AND btrim(source) <> ''
   AND source NOT IN ('Web Search','Social Media','Outreach','Recommendation','Tender','Other');

-- Verify, then commit.
DO $$
DECLARE bad INT;
BEGIN
  SELECT COUNT(*) INTO bad FROM public.leads
   WHERE source IS NOT NULL AND btrim(source) <> ''
     AND source NOT IN ('Web Search','Social Media','Outreach','Recommendation','Tender','Other');
  IF bad > 0 THEN RAISE EXCEPTION '035: % lead(s) still have a source outside the six', bad; END IF;
  RAISE NOTICE '035: ok — designation added, sources remapped.';
END $$;

COMMIT;
