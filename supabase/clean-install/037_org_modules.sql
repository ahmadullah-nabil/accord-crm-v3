-- ═══════════════════════════════════════════════════════════════════════════
-- 037 · org_modules — managed list of AccordHRM modules per company (step077)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 036. Then run 038 (functions). Safe to re-run.
--
-- One row per module per organization. leads.modules / clients.modules stay
-- plain TEXT[] of NAMES (no FK) — the 038 functions keep them in step on rename.
--
-- RLS: RESTRICTIVE org_modules_tenant_isolation (same shape as 028/032) +
-- PERMISSIVE SELECT for org members, INSERT/UPDATE/DELETE for Admin only
-- (the /users and /settings routes are Admin-only too).
--
-- Seed: the built-in list (src/lib/modules.js, in display order, plus
-- 'Managed Service') for every existing organization, without duplicates, and an
-- AFTER INSERT trigger on organizations seeds new ones (provision_organization
-- in 024 is NOT edited — the trigger covers every creation path).
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regprocedure('public.current_org_id()')    IS NULL THEN missing := array_append(missing, 'function current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)') IS NULL THEN missing := array_append(missing, 'function is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')  IS NULL THEN missing := array_append(missing, 'function current_org_role() (022)'); END IF;
  IF to_regprocedure('public.fill_org_id()')       IS NULL THEN missing := array_append(missing, 'function fill_org_id() (022a)'); END IF;
  IF to_regclass('public.organizations') IS NULL THEN missing := array_append(missing, 'table organizations (022)'); END IF;
  IF to_regclass('public.leads')         IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.clients')       IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '037 cannot run: missing prerequisite(s): %. Run 022, 022a, 030, 032 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
  IF 'org_modules' = ANY (public.tenant_isolation_excluded()) THEN
    RAISE EXCEPTION '037: org_modules is in tenant_isolation_excluded(); it must not be. Nothing was changed.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.org_modules (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id()
                          REFERENCES public.organizations(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL CHECK (btrim(name) <> ''),
  description TEXT,
  status      TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID        DEFAULT auth.uid()
);

CREATE UNIQUE INDEX IF NOT EXISTS org_modules_org_name_uq
  ON public.org_modules (org_id, lower(name));
CREATE INDEX IF NOT EXISTS org_modules_org_status_sort_idx
  ON public.org_modules (org_id, status, sort_order);

CREATE OR REPLACE FUNCTION public.org_modules_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS org_modules_updated_at ON public.org_modules;
CREATE TRIGGER org_modules_updated_at
  BEFORE UPDATE ON public.org_modules
  FOR EACH ROW EXECUTE FUNCTION public.org_modules_set_updated_at();

-- fill_org_id needs a user column name; org_id has a DEFAULT so it is normally
-- already set. created_by is the only user-ish column here.
DROP TRIGGER IF EXISTS org_modules_fill_org ON public.org_modules;
CREATE TRIGGER org_modules_fill_org
  BEFORE INSERT ON public.org_modules
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

ALTER TABLE public.org_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_modules_tenant_isolation ON public.org_modules;
CREATE POLICY org_modules_tenant_isolation
  ON public.org_modules
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Org modules SELECT — org members" ON public.org_modules;
CREATE POLICY "Org modules SELECT — org members"
  ON public.org_modules FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Org modules INSERT — admin" ON public.org_modules;
CREATE POLICY "Org modules INSERT — admin"
  ON public.org_modules FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin');

DROP POLICY IF EXISTS "Org modules UPDATE — admin" ON public.org_modules;
CREATE POLICY "Org modules UPDATE — admin"
  ON public.org_modules FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin')
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin');

DROP POLICY IF EXISTS "Org modules DELETE — admin" ON public.org_modules;
CREATE POLICY "Org modules DELETE — admin"
  ON public.org_modules FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND public.current_org_role() = 'Admin');

-- ── Seed ────────────────────────────────────────────────────────────────────
-- Same order as HRM_MODULES in src/lib/modules.js. The default list lives in
-- ONE function so the existing-orgs seed and the new-org trigger cannot drift.
CREATE OR REPLACE FUNCTION public.default_org_module_names()
RETURNS TEXT[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['HR & Admin Portal','ESS','Attendance','Leave','Shift','Roster','Payroll',
               'Chalan','Provident Fund','Gratuity','WPPF','Regulatory Filing',
               'Expense Management','FMS','Reporting','Managed Service']
$$;

CREATE OR REPLACE FUNCTION public.seed_org_modules(p_org UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n INTEGER;
BEGIN
  INSERT INTO public.org_modules (org_id, name, sort_order, status)
  SELECT p_org, d.name, (d.ord - 1) * 10, 'active'
  FROM   unnest(public.default_org_module_names()) WITH ORDINALITY AS d(name, ord)
  ON CONFLICT (org_id, lower(name)) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seed_org_modules(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.organizations_seed_modules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_org_modules(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS organizations_seed_modules ON public.organizations;
CREATE TRIGGER organizations_seed_modules
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.organizations_seed_modules();

-- Existing organizations (re-run adds only what is missing; never reorders).
DO $$
DECLARE o UUID;
BEGIN
  FOR o IN SELECT id FROM public.organizations LOOP
    PERFORM public.seed_org_modules(o);
  END LOOP;
END $$;

COMMIT;
