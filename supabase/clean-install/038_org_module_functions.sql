-- ═══════════════════════════════════════════════════════════════════════════
-- 038 · org_module_usage / rename_org_module / remove_org_module   (step077)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 037. Safe to re-run.
--
--   org_module_usage(org)          SECURITY INVOKER — runs under the caller's RLS,
--                                  so it can only count what the caller can see.
--   rename_org_module(id, name)    SECURITY DEFINER, search_path locked, explicit
--                                  Admin + same-org check. Needed because an Admin
--                                  must be able to rewrite leads/clients rows they
--                                  do not own, which the row-level UPDATE policies
--                                  would otherwise refuse.
--   remove_org_module(id)          SECURITY DEFINER for the same reason (counts
--                                  usage across ALL leads/clients of the org, not
--                                  only the ones the caller may read).
-- Arrays are built with array_append / unnest, never `array || 'text'`.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.org_modules') IS NULL THEN
    RAISE EXCEPTION '038 cannot run: table org_modules is missing. Run 037 first. Nothing was changed.';
  END IF;
  IF to_regclass('public.leads') IS NULL OR to_regclass('public.clients') IS NULL THEN
    RAISE EXCEPTION '038 cannot run: leads / clients missing. Nothing was changed.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.org_module_usage(org UUID DEFAULT public.current_org_id())
RETURNS TABLE (module_id UUID, lead_count BIGINT, client_count BIGINT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT m.id,
         (SELECT count(*) FROM public.leads l
           WHERE l.org_id = m.org_id AND l.modules IS NOT NULL
             AND EXISTS (SELECT 1 FROM unnest(l.modules) x WHERE lower(btrim(x)) = lower(m.name))),
         (SELECT count(*) FROM public.clients c
           WHERE c.org_id = m.org_id AND c.modules IS NOT NULL
             AND EXISTS (SELECT 1 FROM unnest(c.modules) x WHERE lower(btrim(x)) = lower(m.name)))
  FROM   public.org_modules m
  WHERE  m.org_id = org
$$;

-- Rewrites one array: replaces entries equal (case-insensitive) to old_name by
-- new_name, then removes duplicates (case-insensitive) keeping first position.
CREATE OR REPLACE FUNCTION public._rename_in_modules(arr TEXT[], old_name TEXT, new_name TEXT)
RETURNS TEXT[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  result TEXT[] := ARRAY[]::TEXT[];
  seen   TEXT[] := ARRAY[]::TEXT[];
  x      TEXT;
  v      TEXT;
BEGIN
  FOREACH x IN ARRAY COALESCE(arr, ARRAY[]::TEXT[]) LOOP
    v := CASE WHEN lower(btrim(x)) = lower(old_name) THEN new_name ELSE x END;
    IF NOT (lower(btrim(v)) = ANY (seen)) THEN
      seen   := array_append(seen, lower(btrim(v)));
      result := array_append(result, v);
    END IF;
  END LOOP;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.rename_org_module(module_id UUID, new_name TEXT)
RETURNS TABLE (leads_updated BIGINT, clients_updated BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m_org UUID; m_old TEXT; nn TEXT := btrim(COALESCE(new_name, ''));
  nl BIGINT := 0; nc BIGINT := 0;
BEGIN
  IF public.current_org_role() IS DISTINCT FROM 'Admin' THEN
    RAISE EXCEPTION 'Only an admin can rename modules' USING ERRCODE = '42501';
  END IF;
  SELECT org_id, name INTO m_org, m_old FROM public.org_modules WHERE id = module_id;
  IF m_org IS NULL OR m_org IS DISTINCT FROM public.current_org_id() THEN
    RAISE EXCEPTION 'Module not found' USING ERRCODE = 'P0002';
  END IF;
  IF nn = '' THEN
    RAISE EXCEPTION 'Module name is required' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.org_modules
             WHERE org_id = m_org AND id <> module_id AND lower(name) = lower(nn)) THEN
    RAISE EXCEPTION 'A module named "%" already exists', nn USING ERRCODE = '23505';
  END IF;

  UPDATE public.org_modules SET name = nn WHERE id = module_id;

  UPDATE public.leads l
     SET modules = public._rename_in_modules(l.modules, m_old, nn)
   WHERE l.org_id = m_org AND l.modules IS NOT NULL
     AND EXISTS (SELECT 1 FROM unnest(l.modules) x WHERE lower(btrim(x)) = lower(m_old));
  GET DIAGNOSTICS nl = ROW_COUNT;

  UPDATE public.clients c
     SET modules = public._rename_in_modules(c.modules, m_old, nn)
   WHERE c.org_id = m_org AND c.modules IS NOT NULL
     AND EXISTS (SELECT 1 FROM unnest(c.modules) x WHERE lower(btrim(x)) = lower(m_old));
  GET DIAGNOSTICS nc = ROW_COUNT;

  RETURN QUERY SELECT nl, nc;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_org_module(module_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m_org UUID; m_name TEXT; used BIGINT;
BEGIN
  IF public.current_org_role() IS DISTINCT FROM 'Admin' THEN
    RAISE EXCEPTION 'Only an admin can remove modules' USING ERRCODE = '42501';
  END IF;
  SELECT org_id, name INTO m_org, m_name FROM public.org_modules WHERE id = module_id;
  IF m_org IS NULL OR m_org IS DISTINCT FROM public.current_org_id() THEN
    RAISE EXCEPTION 'Module not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT (SELECT count(*) FROM public.leads l WHERE l.org_id = m_org AND l.modules IS NOT NULL
            AND EXISTS (SELECT 1 FROM unnest(l.modules) x WHERE lower(btrim(x)) = lower(m_name)))
       + (SELECT count(*) FROM public.clients c WHERE c.org_id = m_org AND c.modules IS NOT NULL
            AND EXISTS (SELECT 1 FROM unnest(c.modules) x WHERE lower(btrim(x)) = lower(m_name)))
    INTO used;

  IF used = 0 THEN
    DELETE FROM public.org_modules WHERE id = module_id;
    RETURN 'deleted';
  END IF;
  UPDATE public.org_modules SET status = 'archived' WHERE id = module_id;
  RETURN 'archived';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rename_org_module(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.remove_org_module(UUID)       FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public._rename_in_modules(TEXT[], TEXT, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.org_module_usage(UUID)        TO authenticated;
GRANT  EXECUTE ON FUNCTION public.rename_org_module(UUID, TEXT) TO authenticated;
GRANT  EXECUTE ON FUNCTION public.remove_org_module(UUID)       TO authenticated;

COMMIT;
