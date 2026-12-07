-- ═══════════════════════════════════════════════════════════════════════════
-- 042 · Prospects — categories, prospects, name normalisation        (step087)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 041. Then run 043 (the status/search functions). Safe to
-- re-run. One transaction.
--
-- WHAT THIS CREATES (nothing existing is altered)
--   normalize_company_name(text)   the ONE normalisation rule (mirrored in
--                                  src/lib/companyName.js; Node test compares them)
--   prospect_categories            per-company list of categories (like org_modules)
--   prospects                      companies you might sell to, one row each,
--                                  in exactly one category
--   seed: BASIS, BACCO, JCIAD, MNC Bangladesh, Airlines, HR Consultancy for every
--         organization, plus an AFTER INSERT trigger on organizations (like 037)
--
-- RLS (matches what already exists; no other table's policy is touched)
--   both tables  RESTRICTIVE <table>_tenant_isolation (same shape as 028/032/037)
--   categories   SELECT org members · INSERT/UPDATE/DELETE Admin only (= org_modules)
--   prospects    SELECT org members
--                INSERT / UPDATE any org member  (= "Contacts INSERT/UPDATE —
--                  authenticated", the only rule Contacts has; Contacts has no owner)
--                DELETE Admin only (Contacts allows every member; the brief says
--                  "Admin only" when Contacts has no creator rule, so the stricter one)
--   every policy uses current_org_role() / is_org_member(); none reads
--   profiles.role or auth.role(), and no person is matched by name.
--
-- NORMALISATION (normalize_company_name)
--   1. NFC, lower-case          2. "&" -> " and "
--   3. delete . ' ’ ‘ `         4. other ASCII punctuation and “ ” – — … · ، । -> space
--   5. collapse whitespace, trim
--   6. drop TRAILING suffix words, repeatedly: ltd limited plc pvt private inc co
--      company bd bangladesh      (only trailing, only after a space: "Company X"
--      and a name that is only "Ltd" keep their word)
--   7. if nothing is left, fall back to lower(trim(input))
--
-- prospects.lead_id / client_id link a prospect to a lead / client; the trigger
-- prospects_check_links() refuses a category / lead / client from another company
-- (a plain foreign key would accept it).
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
  IF to_regprocedure('public.tenant_isolation_excluded()') IS NULL THEN missing := array_append(missing, 'function tenant_isolation_excluded() (030)'); END IF;
  IF to_regclass('public.organizations') IS NULL THEN missing := array_append(missing, 'table organizations (022)'); END IF;
  IF to_regclass('public.leads')         IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.clients')       IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '042 cannot run: missing prerequisite(s): %. Run 022, 022a, 030, 032 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
  IF 'prospects' = ANY (public.tenant_isolation_excluded())
     OR 'prospect_categories' = ANY (public.tenant_isolation_excluded()) THEN
    RAISE EXCEPTION '042: prospects / prospect_categories must not be in tenant_isolation_excluded(). Nothing was changed.';
  END IF;
END $$;


-- ── normalize_company_name ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.normalize_company_name(p_name TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT CASE WHEN k.s = '' THEN lower(btrim(coalesce(p_name, ''))) ELSE k.s END
  FROM (
    SELECT regexp_replace(
             btrim(regexp_replace(
               regexp_replace(
                 regexp_replace(
                   replace(lower(normalize(coalesce(p_name, ''), NFC)), '&', ' and '),
                   '[.''’‘`]', '', 'g'),
                 '[!-/:-@\[-`{-~“”–—…·،।]', ' ', 'g'),
               '[ \t\r\n\f\v  　]+', ' ', 'g')),
             '(\s(ltd|limited|plc|pvt|private|inc|co|company|bd|bangladesh))+$', '') AS s
  ) k
$$;

COMMENT ON FUNCTION public.normalize_company_name(TEXT) IS
  '042: the one company-name key. Mirrors src/lib/companyName.js (checked by a Node test).';


-- ── prospect_categories ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.prospect_categories (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id()
                          REFERENCES public.organizations(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL CHECK (btrim(name) <> ''),
  status      TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID        DEFAULT auth.uid()
);

CREATE UNIQUE INDEX IF NOT EXISTS prospect_categories_org_name_uq
  ON public.prospect_categories (org_id, lower(name));
CREATE INDEX IF NOT EXISTS prospect_categories_org_status_sort_idx
  ON public.prospect_categories (org_id, status, sort_order);

CREATE OR REPLACE FUNCTION public.prospects_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prospect_categories_updated_at ON public.prospect_categories;
CREATE TRIGGER prospect_categories_updated_at
  BEFORE UPDATE ON public.prospect_categories
  FOR EACH ROW EXECUTE FUNCTION public.prospects_set_updated_at();

DROP TRIGGER IF EXISTS prospect_categories_fill_org ON public.prospect_categories;
CREATE TRIGGER prospect_categories_fill_org
  BEFORE INSERT ON public.prospect_categories
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

ALTER TABLE public.prospect_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospect_categories_tenant_isolation ON public.prospect_categories;
CREATE POLICY prospect_categories_tenant_isolation
  ON public.prospect_categories
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Prospect categories SELECT — org members" ON public.prospect_categories;
CREATE POLICY "Prospect categories SELECT — org members"
  ON public.prospect_categories FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Prospect categories INSERT — admin" ON public.prospect_categories;
CREATE POLICY "Prospect categories INSERT — admin"
  ON public.prospect_categories FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin');

DROP POLICY IF EXISTS "Prospect categories UPDATE — admin" ON public.prospect_categories;
CREATE POLICY "Prospect categories UPDATE — admin"
  ON public.prospect_categories FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin')
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() = 'Admin');

DROP POLICY IF EXISTS "Prospect categories DELETE — admin" ON public.prospect_categories;
CREATE POLICY "Prospect categories DELETE — admin"
  ON public.prospect_categories FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND public.current_org_role() = 'Admin');


-- ── prospects ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.prospects (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID        NOT NULL DEFAULT public.current_org_id()
                            REFERENCES public.organizations(id) ON DELETE CASCADE,
  category_id   UUID        NOT NULL REFERENCES public.prospect_categories(id) ON DELETE RESTRICT,
  company_name  TEXT        NOT NULL CHECK (btrim(company_name) <> ''),
  comment       TEXT,
  contact_name  TEXT,
  contact_phone TEXT,
  designation   TEXT,
  headcount     INTEGER     CHECK (headcount IS NULL OR headcount >= 0),
  lead_id       UUID        REFERENCES public.leads(id)   ON DELETE SET NULL,
  client_id     UUID        REFERENCES public.clients(id) ON DELETE SET NULL,
  name_key      TEXT        NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by    UUID        DEFAULT auth.uid()
);

-- The same company may sit in different categories, never twice in one.
CREATE UNIQUE INDEX IF NOT EXISTS prospects_org_category_key_uq
  ON public.prospects (org_id, category_id, name_key);
CREATE INDEX IF NOT EXISTS prospects_org_category_idx   ON public.prospects (org_id, category_id);
CREATE INDEX IF NOT EXISTS prospects_org_name_key_idx   ON public.prospects (org_id, name_key);
CREATE INDEX IF NOT EXISTS prospects_org_created_idx    ON public.prospects (org_id, created_at);
CREATE INDEX IF NOT EXISTS prospects_lead_idx           ON public.prospects (lead_id)   WHERE lead_id   IS NOT NULL;
CREATE INDEX IF NOT EXISTS prospects_client_idx         ON public.prospects (client_id) WHERE client_id IS NOT NULL;

-- Search index: trigram when pg_trgm is installed, otherwise a plain lower().
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    BEGIN
      EXECUTE 'CREATE INDEX IF NOT EXISTS prospects_company_trgm_idx
               ON public.prospects USING gin (lower(company_name) gin_trgm_ops)';
      RETURN;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE '042: pg_trgm is installed but its operator class is not on the search_path (%). Using a plain lower() index.', SQLERRM;
    END;
  END IF;
  EXECUTE 'CREATE INDEX IF NOT EXISTS prospects_company_lower_idx
           ON public.prospects (org_id, lower(company_name))';
END $$;

-- name_key is maintained here, never trusted from the client.
CREATE OR REPLACE FUNCTION public.prospects_before_write()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.company_name  := btrim(NEW.company_name);
  NEW.comment       := NULLIF(btrim(NEW.comment), '');
  NEW.contact_name  := NULLIF(btrim(NEW.contact_name), '');
  NEW.contact_phone := NULLIF(btrim(NEW.contact_phone), '');
  NEW.designation   := NULLIF(btrim(NEW.designation), '');
  NEW.name_key      := public.normalize_company_name(NEW.company_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prospects_before_write ON public.prospects;
CREATE TRIGGER prospects_before_write
  BEFORE INSERT OR UPDATE ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.prospects_before_write();

DROP TRIGGER IF EXISTS prospects_updated_at ON public.prospects;
CREATE TRIGGER prospects_updated_at
  BEFORE UPDATE ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.prospects_set_updated_at();

DROP TRIGGER IF EXISTS prospects_fill_org ON public.prospects;
CREATE TRIGGER prospects_fill_org
  BEFORE INSERT ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

-- Category / lead / client must belong to the prospect's own company. SECURITY
-- DEFINER only so the check sees the row whatever the caller's lead visibility
-- is; it answers yes/no and discloses nothing.
CREATE OR REPLACE FUNCTION public.prospects_check_links()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.prospect_categories c WHERE c.id = NEW.category_id AND c.org_id = NEW.org_id) THEN
    RAISE EXCEPTION 'That category does not belong to this company.' USING ERRCODE = '23514';
  END IF;
  IF NEW.lead_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.leads l WHERE l.id = NEW.lead_id AND l.org_id = NEW.org_id) THEN
    RAISE EXCEPTION 'That lead does not belong to this company.' USING ERRCODE = '23514';
  END IF;
  IF NEW.client_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.org_id = NEW.org_id) THEN
    RAISE EXCEPTION 'That client does not belong to this company.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prospects_check_links() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_check_links ON public.prospects;
CREATE TRIGGER prospects_check_links
  BEFORE INSERT OR UPDATE OF category_id, lead_id, client_id, org_id ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.prospects_check_links();

ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospects_tenant_isolation ON public.prospects;
CREATE POLICY prospects_tenant_isolation
  ON public.prospects
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Prospects SELECT — org members" ON public.prospects;
CREATE POLICY "Prospects SELECT — org members"
  ON public.prospects FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Prospects INSERT — org members" ON public.prospects;
CREATE POLICY "Prospects INSERT — org members"
  ON public.prospects FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL);

DROP POLICY IF EXISTS "Prospects UPDATE — org members" ON public.prospects;
CREATE POLICY "Prospects UPDATE — org members"
  ON public.prospects FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL)
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL);

DROP POLICY IF EXISTS "Prospects DELETE — admin" ON public.prospects;
CREATE POLICY "Prospects DELETE — admin"
  ON public.prospects FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND public.current_org_role() = 'Admin');


-- ── Seed categories (037's pattern) ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.default_prospect_category_names()
RETURNS TEXT[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['BASIS','BACCO','JCIAD','MNC Bangladesh','Airlines','HR Consultancy']
$$;

CREATE OR REPLACE FUNCTION public.seed_prospect_categories(p_org UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n INTEGER;
BEGIN
  INSERT INTO public.prospect_categories (org_id, name, sort_order, status)
  SELECT p_org, d.name, (d.ord - 1) * 10, 'active'
  FROM   unnest(public.default_prospect_category_names()) WITH ORDINALITY AS d(name, ord)
  ON CONFLICT (org_id, lower(name)) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.seed_prospect_categories(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.organizations_seed_prospect_categories()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_prospect_categories(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS organizations_seed_prospect_categories ON public.organizations;
CREATE TRIGGER organizations_seed_prospect_categories
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.organizations_seed_prospect_categories();

DO $$
DECLARE o UUID;
BEGIN
  FOR o IN SELECT id FROM public.organizations LOOP
    PERFORM public.seed_prospect_categories(o);
  END LOOP;
END $$;


-- ── verify inside the transaction (read-only) ──────────────────────────────
DO $$
DECLARE bad TEXT;
BEGIN
  SELECT string_agg(t, ', ') INTO bad
  FROM (VALUES ('prospects'), ('prospect_categories')) v(t)
  WHERE NOT COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.' || v.t)), false)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v.t
                    AND policyname = v.t || '_tenant_isolation' AND permissive = 'RESTRICTIVE');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION '042 verify FAILED: RLS / tenant policy missing on %. Rolled back.', bad;
  END IF;
  IF public.normalize_company_name('Acme (Pvt.) Ltd.') <> 'acme' THEN
    RAISE EXCEPTION '042 verify FAILED: normalize_company_name. Rolled back.';
  END IF;
  RAISE NOTICE '042 VERIFY: PASS — prospect_categories + prospects installed; % categories seeded.',
    (SELECT count(*) FROM public.prospect_categories);
END $$;

COMMIT;
