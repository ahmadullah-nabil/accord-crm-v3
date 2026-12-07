-- ═══════════════════════════════════════════════════════════════════════════
-- 034 — LEADS: AMC OR MMC, SCOPE OF CUSTOMIZATION, "OTHER" SOURCE
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
-- RUN IN THE SUPABASE SQL EDITOR. RUN AFTER: 031 and 033.
-- One transaction; safe to re-run. Does not touch RLS, policies or auth.
--
--   leads.recurring_type          'mmc' (monthly, default) | 'amc' (annual)
--   leads.amc                     annual maintenance fee, default 0 (mmc is kept)
--   leads.scope_of_customization  free text, nullable
--   leads.source_other            free text for source = 'Other', nullable
--   leads_sync_value()            replaced (033's version): value = otc + 12*mmc
--                                 for 'mmc', otc + amc for 'amc'
-- No CHECK on source: the list lives in the app and has changed before.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.leads') IS NULL THEN missing := array_append(missing, 'table public.leads'); END IF;
  IF to_regprocedure('public.leads_sync_value()') IS NULL THEN missing := array_append(missing, 'function leads_sync_value() (033 not applied)'); END IF;
  IF to_regclass('public.leads') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='leads' AND column_name='mmc') THEN
    missing := array_append(missing, 'column leads.mmc (031 not applied)');
  END IF;
  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION '034 cannot run — missing: %. Apply 031 and 033 first. Nothing was changed.', array_to_string(missing, '; ');
  END IF;
END $$;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS recurring_type TEXT    NOT NULL DEFAULT 'mmc';
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS amc            NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS scope_of_customization TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS source_other   TEXT;

-- recurring_type is constrained: the formula depends on it. Added only if absent.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.leads'::regclass AND conname = 'leads_recurring_type_check') THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT leads_recurring_type_check CHECK (recurring_type IN ('mmc','amc'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.leads_sync_value()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE derived NUMERIC;
BEGIN
  derived := COALESCE(NEW.otc, 0) + CASE WHEN NEW.recurring_type = 'amc'
                                         THEN COALESCE(NEW.amc, 0)
                                         ELSE 12 * COALESCE(NEW.mmc, 0) END;
  -- Only when pricing exists: a lead with none keeps its stored (legacy) value.
  IF derived > 0 THEN NEW.value := derived; END IF;
  RETURN NEW;
END;
$$;

-- Trigger from 033 already points at this function name; re-create to be safe.
DROP TRIGGER IF EXISTS leads_sync_value ON public.leads;
CREATE TRIGGER leads_sync_value
  BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.leads_sync_value();

COMMIT;
