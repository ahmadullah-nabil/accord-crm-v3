-- ═══════════════════════════════════════════════════════════════════════════
-- 044 · Prospect comments + comment stats in prospects_with_status    (step089)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 042 and 043. Safe to re-run. One transaction.
--
-- prospect_comments   a comment history per prospect (newest first in the UI).
--   · any member of the company reads and adds comments
--   · only the AUTHOR edits a comment (body only); the author OR an Admin deletes
--   · a comment can never move to another prospect, company or author
--   · body is trimmed, 1..2000 characters
--   · deleting a prospect deletes its comments (ON DELETE CASCADE)
--   · tenant pattern of 042: org_id DEFAULT current_org_id(), fill_org_id(),
--     RESTRICTIVE prospect_comments_tenant_isolation, PERMISSIVE policies that use
--     current_org_role() / auth.uid() — never profiles.role / auth.role().
--
-- prospects_with_status()   REPLACED (043's version cannot gain columns in place):
--   same parameters, same filters, same status logic, same ordering for every
--   existing sort. Added:  comment_count BIGINT, last_comment_at TIMESTAMPTZ and the
--   sort key 'activity' (last_comment_at, then created_at, newest first).
--   Both are computed in ONE grouped pass over this company's comments (no per-row
--   queries). Still SECURITY INVOKER. Do NOT re-run 043 after this file: it would
--   put the old function back (the page would then show no counts).
--   An old client that ignores the two new columns keeps working.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.prospects')           IS NULL THEN missing := array_append(missing, 'table prospects (042)'); END IF;
  IF to_regprocedure('public.prospects_set_updated_at()') IS NULL THEN missing := array_append(missing, 'function prospects_set_updated_at() (042)'); END IF;
  IF to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])') IS NULL
                                               THEN missing := array_append(missing, 'function prospects_with_status (043)'); END IF;
  IF to_regclass('public.profiles')            IS NULL THEN missing := array_append(missing, 'table profiles'); END IF;
  IF to_regprocedure('public.current_org_id()')    IS NULL THEN missing := array_append(missing, 'function current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)') IS NULL THEN missing := array_append(missing, 'function is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')  IS NULL THEN missing := array_append(missing, 'function current_org_role() (022)'); END IF;
  IF to_regprocedure('public.fill_org_id()')       IS NULL THEN missing := array_append(missing, 'function fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.tenant_isolation_excluded()') IS NULL THEN missing := array_append(missing, 'function tenant_isolation_excluded() (030)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '044 cannot run: missing prerequisite(s): %. Run 042 and 043 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
  IF 'prospect_comments' = ANY (public.tenant_isolation_excluded()) THEN
    RAISE EXCEPTION '044: prospect_comments must not be in tenant_isolation_excluded(). Nothing was changed.';
  END IF;
END $$;


-- ── table ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.prospect_comments (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id()
                          REFERENCES public.organizations(id) ON DELETE CASCADE,
  prospect_id UUID        NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  body        TEXT        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_by  UUID        DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prospect_comments_prospect_idx ON public.prospect_comments (prospect_id, created_at DESC);
CREATE INDEX IF NOT EXISTS prospect_comments_org_idx      ON public.prospect_comments (org_id);

-- Trim before the CHECK runs; freeze identity columns on update.
CREATE OR REPLACE FUNCTION public.prospect_comments_before_write()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.body := btrim(NEW.body);
  IF TG_OP = 'UPDATE' THEN
    IF NEW.prospect_id IS DISTINCT FROM OLD.prospect_id
       OR NEW.org_id     IS DISTINCT FROM OLD.org_id
       -- the author may only go to NULL, and only through the FK (profile deleted);
       -- RLS WITH CHECK (created_by = auth.uid()) stops a user doing it themselves
       OR (NEW.created_by IS DISTINCT FROM OLD.created_by AND NEW.created_by IS NOT NULL)
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'A comment cannot be moved to another prospect, company or author.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prospect_comments_before_write ON public.prospect_comments;
CREATE TRIGGER prospect_comments_before_write
  BEFORE INSERT OR UPDATE ON public.prospect_comments
  FOR EACH ROW EXECUTE FUNCTION public.prospect_comments_before_write();

DROP TRIGGER IF EXISTS prospect_comments_updated_at ON public.prospect_comments;
CREATE TRIGGER prospect_comments_updated_at
  BEFORE UPDATE ON public.prospect_comments
  FOR EACH ROW EXECUTE FUNCTION public.prospects_set_updated_at();

DROP TRIGGER IF EXISTS prospect_comments_fill_org ON public.prospect_comments;
CREATE TRIGGER prospect_comments_fill_org
  BEFORE INSERT ON public.prospect_comments
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

-- The prospect must belong to the comment's own company (a plain FK would accept
-- another company's prospect). SECURITY DEFINER: yes/no only, discloses nothing.
CREATE OR REPLACE FUNCTION public.prospect_comments_check_parent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.prospects p WHERE p.id = NEW.prospect_id AND p.org_id = NEW.org_id) THEN
    RAISE EXCEPTION 'That prospect does not belong to this company.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prospect_comments_check_parent() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospect_comments_check_parent ON public.prospect_comments;
CREATE TRIGGER prospect_comments_check_parent
  BEFORE INSERT ON public.prospect_comments
  FOR EACH ROW EXECUTE FUNCTION public.prospect_comments_check_parent();


-- ── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.prospect_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospect_comments_tenant_isolation ON public.prospect_comments;
CREATE POLICY prospect_comments_tenant_isolation
  ON public.prospect_comments
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Prospect comments SELECT — org members" ON public.prospect_comments;
CREATE POLICY "Prospect comments SELECT — org members"
  ON public.prospect_comments FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));

-- The author is always the signed-in user (nobody can post "as" someone else).
DROP POLICY IF EXISTS "Prospect comments INSERT — org members" ON public.prospect_comments;
CREATE POLICY "Prospect comments INSERT — org members"
  ON public.prospect_comments FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL
              AND created_by = auth.uid());

DROP POLICY IF EXISTS "Prospect comments UPDATE — author" ON public.prospect_comments;
CREATE POLICY "Prospect comments UPDATE — author"
  ON public.prospect_comments FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL AND created_by = auth.uid())
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL AND created_by = auth.uid());

DROP POLICY IF EXISTS "Prospect comments DELETE — author or admin" ON public.prospect_comments;
CREATE POLICY "Prospect comments DELETE — author or admin"
  ON public.prospect_comments FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND (created_by = auth.uid() OR public.current_org_role() = 'Admin'));

REVOKE ALL ON public.prospect_comments FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prospect_comments TO authenticated;


-- ── prospects_with_status: + comment_count, last_comment_at, sort 'activity' ──
DROP FUNCTION IF EXISTS public.prospects_with_status(text, uuid[], text, text, text, integer, integer, uuid[]);

CREATE FUNCTION public.prospects_with_status(
  p_search       TEXT    DEFAULT NULL,
  p_category_ids UUID[]  DEFAULT NULL,
  p_status       TEXT    DEFAULT NULL,      -- 'prospect' | 'lead' | 'client' | NULL = all
  p_sort         TEXT    DEFAULT 'company', -- company | category | status | comment | headcount | created | activity
  p_dir          TEXT    DEFAULT 'asc',
  p_limit        INTEGER DEFAULT 50,
  p_offset       INTEGER DEFAULT 0,
  p_ids          UUID[]  DEFAULT NULL       -- optional: only these prospects
)
RETURNS TABLE (
  id            UUID,
  org_id        UUID,
  category_id   UUID,
  category_name TEXT,
  category_status TEXT,
  company_name  TEXT,
  "comment"     TEXT,
  contact_name  TEXT,
  contact_phone TEXT,
  designation   TEXT,
  headcount     INTEGER,
  name_key      TEXT,
  created_at    TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ,
  status        TEXT,
  client_id     UUID,
  lead_id       UUID,
  client_match  TEXT,
  lead_match    TEXT,
  total_count   BIGINT,
  comment_count   BIGINT,
  last_comment_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH prm AS (
    SELECT CASE WHEN btrim(coalesce(p_search, '')) = '' THEN NULL
                ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           END AS pat
  ),
  ck AS MATERIALIZED (
    SELECT DISTINCT ON (x.k) x.k, x.id
    FROM (SELECT public.normalize_company_name(c.name) AS k, c.id, c.created_at
          FROM public.clients c WHERE c.org_id = public.current_org_id()) x
    WHERE x.k <> ''
    ORDER BY x.k, x.created_at, x.id
  ),
  lk AS MATERIALIZED (
    SELECT DISTINCT ON (x.k) x.k, x.id
    FROM (SELECT public.normalize_company_name(l.company) AS k, l.id, l.created_at
          FROM public.leads l WHERE l.org_id = public.current_org_id()) x
    WHERE x.k <> ''
    ORDER BY x.k, x.created_at, x.id
  ),
  -- Comment stats: ONE grouped pass over this company's comments.
  cs AS (
    SELECT pc.prospect_id, count(*) AS n, max(pc.created_at) AS last_at
    FROM public.prospect_comments pc
    WHERE pc.org_id = public.current_org_id()
      AND (p_ids IS NULL OR pc.prospect_id = ANY (p_ids))
    GROUP BY pc.prospect_id
  ),
  s AS (
    SELECT p.id, p.org_id, p.category_id, cat.name AS category_name, cat.status AS category_status,
           p.company_name, p."comment" AS cmt, p.contact_name, p.contact_phone, p.designation,
           p.headcount, p.name_key, p.created_at, p.updated_at,
           coalesce(p.client_id, cm.id) AS cid,
           coalesce(p.lead_id,   lm.id) AS lid,
           CASE WHEN p.client_id IS NOT NULL THEN 'linked' WHEN cm.id IS NOT NULL THEN 'name' END AS cmatch,
           CASE WHEN p.lead_id   IS NOT NULL THEN 'linked' WHEN lm.id IS NOT NULL THEN 'name' END AS lmatch,
           coalesce(cs.n, 0) AS ccount,
           cs.last_at        AS clast
    FROM public.prospects p
    JOIN public.prospect_categories cat ON cat.id = p.category_id
    CROSS JOIN prm
    LEFT JOIN ck cm ON cm.k = p.name_key AND p.client_id IS NULL
    LEFT JOIN lk lm ON lm.k = p.name_key AND p.lead_id   IS NULL
    LEFT JOIN cs    ON cs.prospect_id = p.id
    WHERE p.org_id = public.current_org_id()
      AND (p_ids IS NULL OR p.id = ANY (p_ids))
      AND (p_category_ids IS NULL OR cardinality(p_category_ids) = 0 OR p.category_id = ANY (p_category_ids))
      AND (prm.pat IS NULL
           OR p.company_name  ILIKE prm.pat
           OR p."comment"     ILIKE prm.pat
           OR p.contact_name  ILIKE prm.pat
           OR p.contact_phone ILIKE prm.pat)
  ),
  t AS (
    SELECT s.*,
           CASE WHEN s.cid IS NOT NULL THEN 'client' WHEN s.lid IS NOT NULL THEN 'lead' ELSE 'prospect' END AS st
    FROM s
  ),
  f AS (
    SELECT t.*, count(*) OVER () AS total
    FROM t
    WHERE p_status IS NULL OR p_status = '' OR p_status = 'All' OR t.st = lower(p_status)
  )
  SELECT f.id, f.org_id, f.category_id, f.category_name, f.category_status,
         f.company_name, f.cmt, f.contact_name, f.contact_phone, f.designation,
         f.headcount, f.name_key, f.created_at, f.updated_at,
         f.st, f.cid, f.lid, f.cmatch, f.lmatch, f.total, f.ccount, f.clast
  FROM f
  ORDER BY
    CASE WHEN p_sort = 'company'   AND p_dir = 'asc'  THEN lower(f.company_name) END ASC,
    CASE WHEN p_sort = 'company'   AND p_dir = 'desc' THEN lower(f.company_name) END DESC,
    CASE WHEN p_sort = 'category'  AND p_dir = 'asc'  THEN lower(f.category_name) END ASC,
    CASE WHEN p_sort = 'category'  AND p_dir = 'desc' THEN lower(f.category_name) END DESC,
    CASE WHEN p_sort = 'status'    AND p_dir = 'asc'  THEN f.st END ASC,
    CASE WHEN p_sort = 'status'    AND p_dir = 'desc' THEN f.st END DESC,
    CASE WHEN p_sort = 'comment'   AND p_dir = 'asc'  THEN lower(f.cmt) END ASC NULLS LAST,
    CASE WHEN p_sort = 'comment'   AND p_dir = 'desc' THEN lower(f.cmt) END DESC NULLS LAST,
    CASE WHEN p_sort = 'headcount' AND p_dir = 'asc'  THEN f.headcount END ASC NULLS LAST,
    CASE WHEN p_sort = 'headcount' AND p_dir = 'desc' THEN f.headcount END DESC NULLS LAST,
    CASE WHEN p_sort = 'created'   AND p_dir = 'asc'  THEN f.created_at END ASC,
    CASE WHEN p_sort = 'created'   AND p_dir = 'desc' THEN f.created_at END DESC,
    -- 'activity': commented prospects first (newest comment first), then by creation
    CASE WHEN p_sort = 'activity'  AND p_dir = 'desc' THEN f.clast END DESC NULLS LAST,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'desc' THEN f.created_at END DESC,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'asc'  THEN f.clast END ASC NULLS LAST,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'asc'  THEN f.created_at END ASC,
    lower(f.company_name), f.id
  LIMIT  LEAST(GREATEST(coalesce(p_limit, 50), 1), 1000)
  OFFSET GREATEST(coalesce(p_offset, 0), 0)
$$;

COMMENT ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) IS
  '044 (replaces 043): one page of prospects with computed status, comment_count and last_comment_at, SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) TO authenticated;


-- ── verify inside the transaction (read-only) ──────────────────────────────
DO $$
BEGIN
  IF NOT COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.prospect_comments')), false)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospect_comments'
                    AND policyname = 'prospect_comments_tenant_isolation' AND permissive = 'RESTRICTIVE') THEN
    RAISE EXCEPTION '044 verify FAILED: RLS / tenant policy missing on prospect_comments. Rolled back.';
  END IF;
  IF pg_get_function_result(to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])'))
     NOT LIKE '%comment_count%last_comment_at%' THEN
    RAISE EXCEPTION '044 verify FAILED: prospects_with_status lacks comment_count / last_comment_at. Rolled back.';
  END IF;
  RAISE NOTICE '044 VERIFY: PASS — prospect_comments installed; prospects_with_status now returns comment_count and last_comment_at.';
END $$;

COMMIT;
