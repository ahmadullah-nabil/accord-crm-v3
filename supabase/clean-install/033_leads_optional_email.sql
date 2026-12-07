-- ═══════════════════════════════════════════════════════════════════════════
-- 033 — LEADS: OPTIONAL EMAIL + DERIVED VALUE
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
--
-- RUN THIS IN THE SUPABASE SQL EDITOR. It does NOT arrive via git push.
-- Project: gopcrwrprpfcieljdyjt  ("Accord CRM (Clone)")
-- RUN AFTER: 031 (needs leads.otc / leads.mmc). Independent of 030 and 032.
-- ALL-OR-NOTHING (one BEGIN … COMMIT) and safe to re-run.
--
-- WHAT THE AUDIT FOUND (003, 027, 031 and every later migration touching leads)
--   • leads.email was ALREADY nullable: no NOT NULL, no CHECK, no UNIQUE index,
--     no trigger, no index. Nothing in the database required an email.
--   • leads.email has DEFAULT '' — so an insert that omits email stores an empty
--     STRING. The app now sends NULL for a blank email; this file makes the
--     database agree, so a blank is NULL no matter who writes it.
--   • leads.value is nullable with DEFAULT 0. Nothing requires a value on insert.
--
-- WHAT THIS FILE DOES
--   1. email: DROP DEFAULT, and turn existing '' / whitespace-only values into
--      NULL, so "no email" has exactly one representation.
--   2. value is now DERIVED: value = otc + 12 × mmc whenever either is > 0.
--      The app computes it (src/lib/leadValue.js); this trigger makes the same
--      rule true for any other writer (SQL editor, imports, future services),
--      so the column cannot drift. A lead with NO otc/mmc keeps whatever value
--      it already has — pre-step067 leads are not zeroed.
--   3. Backfill: leads that already have otc/mmc get value recomputed once.
--
-- It does not touch RLS, policies, tenant isolation, auth or any other table.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. pre-check ───────────────────────────────────────────────────────────
DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[]; c TEXT;
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    missing := array_append(missing, 'table public.leads');
  ELSE
    FOREACH c IN ARRAY ARRAY['email','value','otc','mmc'] LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = c) THEN
        missing := array_append(missing, ('column leads.' || c || CASE WHEN c IN ('otc','mmc') THEN ' (031 not applied)' ELSE '' END));
      END IF;
    END LOOP;
  END IF;

  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION '033 cannot run — missing: %. Apply 003 and 031 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;


-- ── 1. optional email ──────────────────────────────────────────────────────
ALTER TABLE public.leads ALTER COLUMN email DROP NOT NULL;   -- already true; idempotent
ALTER TABLE public.leads ALTER COLUMN email DROP DEFAULT;    -- omitted email → NULL, not ''

UPDATE public.leads
   SET email = NULL
 WHERE email IS NOT NULL AND btrim(email) = '';

COMMENT ON COLUMN public.leads.email IS
  'Optional. NULL = no email. Never an empty string (033). Format is validated by the app, not the database.';


-- ── 2. value is derived from otc / mmc ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.leads_sync_value()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only when pricing exists. A lead with neither keeps its stored value, so
  -- leads created before otc/mmc existed are not reset to zero.
  IF COALESCE(NEW.otc, 0) > 0 OR COALESCE(NEW.mmc, 0) > 0 THEN
    NEW.value := COALESCE(NEW.otc, 0) + 12 * COALESCE(NEW.mmc, 0);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS leads_sync_value ON public.leads;
CREATE TRIGGER leads_sync_value
  BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.leads_sync_value();

COMMENT ON COLUMN public.leads.value IS
  'Derived: otc + 12 × mmc when either is > 0 (trigger leads_sync_value, 033); otherwise the legacy stored value. The app never lets users type it.';


-- ── 3. one-off backfill (the trigger now fires on this UPDATE) ─────────────
UPDATE public.leads
   SET value = COALESCE(otc, 0) + 12 * COALESCE(mmc, 0)
 WHERE (COALESCE(otc, 0) > 0 OR COALESCE(mmc, 0) > 0)
   AND value IS DISTINCT FROM COALESCE(otc, 0) + 12 * COALESCE(mmc, 0);


-- ── 4. verify, then commit ─────────────────────────────────────────────────
DO $$
DECLARE bad INT;
BEGIN
  SELECT COUNT(*) INTO bad FROM public.leads WHERE email IS NOT NULL AND btrim(email) = '';
  IF bad > 0 THEN RAISE EXCEPTION '033: % lead(s) still have an empty-string email', bad; END IF;

  SELECT COUNT(*) INTO bad FROM public.leads
   WHERE (COALESCE(otc,0) > 0 OR COALESCE(mmc,0) > 0)
     AND value IS DISTINCT FROM COALESCE(otc,0) + 12 * COALESCE(mmc,0);
  IF bad > 0 THEN RAISE EXCEPTION '033: % lead(s) have value <> otc + 12*mmc', bad; END IF;

  RAISE NOTICE '033: ok — email optional, value derived.';
END $$;

COMMIT;
