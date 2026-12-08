-- ═══════════════════════════════════════════════════════════════════════════
-- 046 · leads.status                                             (step099)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 045 (and everything before it). Safe to run twice.
--
-- A simple "where does this lead stand" field, separate from the (hidden) pipeline
-- stage: active | paused | onboarded | unlikely | lost.
--   * NOT NULL DEFAULT 'active' → every existing lead becomes Active by the
--     default itself; there is no UPDATE and no backfill loop.
--   * CHECK on the five keys.
--   * Index on (org_id, status) for the Leads filter and the counts.
--   * No policy changes: the existing leads RLS (tenant + role rules) governs it.
-- The labels shown to users live in src/lib/leadStatus.js (one file).
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.leads') IS NULL THEN
    missing := array_append(missing, 'table public.leads');
  ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'leads'
                       AND column_name = 'org_id') THEN
    missing := array_append(missing, 'column leads.org_id (multi-tenant migrations not applied)');
  END IF;
  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION '046 cannot run — missing: %. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.leads'::regclass
                    AND conname  = 'leads_status_check') THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT leads_status_check
      CHECK (status IN ('active', 'paused', 'onboarded', 'unlikely', 'lost'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS leads_org_status_idx ON public.leads (org_id, status);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='leads'
                    AND column_name='status' AND is_nullable = 'NO') THEN
    RAISE EXCEPTION '046 verify failed: leads.status (NOT NULL) is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.leads'::regclass AND conname = 'leads_status_check') THEN
    RAISE EXCEPTION '046 verify failed: leads_status_check is missing';
  END IF;
END $$;

COMMIT;
