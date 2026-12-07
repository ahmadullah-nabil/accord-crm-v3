-- ═══════════════════════════════════════════════════════════════════════════
-- 036 · leads.headcount                                          (step078)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 035 (and everything before it). Safe to re-run.
--
-- leads had no headcount / employees column (checked 003 .. 035), so one is
-- added: INTEGER, nullable, CHECK >= 0 — the same shape as clients.headcount
-- (032). Existing rows stay NULL.
--
-- Convert-to-client copies it into clients.headcount in the app.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    missing := array_append(missing, 'table public.leads');
  ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'leads'
                       AND column_name = 'designation') THEN
    missing := array_append(missing, 'column leads.designation (035 not applied)');
  END IF;
  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION '036 cannot run — missing: %. Apply 035 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS headcount INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.leads'::regclass
                    AND conname  = 'leads_headcount_nonneg') THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT leads_headcount_nonneg CHECK (headcount IS NULL OR headcount >= 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='leads'
                    AND column_name='headcount' AND data_type='integer') THEN
    RAISE EXCEPTION '036 verify failed: leads.headcount (integer) is missing';
  END IF;
END $$;

COMMIT;
