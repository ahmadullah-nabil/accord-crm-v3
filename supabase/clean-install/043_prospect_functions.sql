-- ═══════════════════════════════════════════════════════════════════════════
-- 043 · Prospects — status/search function, category usage           (step087)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 042. Safe to re-run. One transaction.
--
-- prospects_with_status(...)   SECURITY INVOKER (RLS applies as the caller).
--   One page of prospects plus a computed status, server-side search, filter,
--   sort and pagination. total_count = rows matching the filters (all pages).
--     status 'client'   client_id is set, OR normalize_company_name(client.name)
--                       equals the prospect's name_key (same company)
--            'lead'     else lead_id is set, OR a lead's normalised company matches
--            'prospect' otherwise
--     client_match / lead_match = 'linked' (explicit id) | 'name' | NULL
--   Visibility: the lead side follows the caller's own lead visibility (leads
--   SELECT is role-scoped), so a Manager/Employee sees "lead" by NAME only for
--   leads they can see. An explicit lead_id always counts.
--
-- prospect_category_usage()    prospects per category (Manage categories).
-- prospect_name_check(text)    clients / leads with the same normalised name (form hint).
--
-- Performance: the client / lead names are normalised ONCE per call (two CTEs) and
-- hash-joined to the prospects, so a page costs O(prospects + leads + clients)
-- instead of one policy-checked lookup per prospect. No index is added to leads
-- or clients (a plain index cannot be used through their RLS, because
-- normalize_company_name is not LEAKPROOF and only a superuser can mark it so).
--
-- convert_prospect_to_lead is NOT a SQL function: the app's lead rules (owner and
-- created-by stamp, activity log, assignee notification, list refresh) live in
-- the frontend lead service, and an INSERT from SQL would skip all of them. The
-- frontend creates the lead through that service and then links the prospect.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regprocedure('public.normalize_company_name(text)') IS NULL THEN missing := array_append(missing, 'function normalize_company_name(text) (042)'); END IF;
  IF to_regclass('public.prospects')           IS NULL THEN missing := array_append(missing, 'table prospects (042)'); END IF;
  IF to_regclass('public.prospect_categories') IS NULL THEN missing := array_append(missing, 'table prospect_categories (042)'); END IF;
  IF to_regprocedure('public.current_org_id()') IS NULL THEN missing := array_append(missing, 'function current_org_id() (030)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '043 cannot run: missing prerequisite(s): %. Run 042 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

-- A return-type change needs a drop; harmless on first run.
DROP FUNCTION IF EXISTS public.prospects_with_status(text, uuid[], text, text, text, integer, integer, uuid[]);

CREATE FUNCTION public.prospects_with_status(
  p_search       TEXT    DEFAULT NULL,
  p_category_ids UUID[]  DEFAULT NULL,
  p_status       TEXT    DEFAULT NULL,      -- 'prospect' | 'lead' | 'client' | NULL = all
  p_sort         TEXT    DEFAULT 'company', -- company | category | status | comment | headcount | created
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
  total_count   BIGINT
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
  -- One normalised key per client / lead (oldest wins), computed ONCE and hash-joined
  -- below. A per-prospect lookup would re-run the leads RLS policy and the
  -- normalisation for every prospect; this is O(prospects + leads + clients).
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
  s AS (
    SELECT p.id, p.org_id, p.category_id, cat.name AS category_name, cat.status AS category_status,
           p.company_name, p."comment" AS cmt, p.contact_name, p.contact_phone, p.designation,
           p.headcount, p.name_key, p.created_at, p.updated_at,
           coalesce(p.client_id, cm.id) AS cid,
           coalesce(p.lead_id,   lm.id) AS lid,
           CASE WHEN p.client_id IS NOT NULL THEN 'linked' WHEN cm.id IS NOT NULL THEN 'name' END AS cmatch,
           CASE WHEN p.lead_id   IS NOT NULL THEN 'linked' WHEN lm.id IS NOT NULL THEN 'name' END AS lmatch
    FROM public.prospects p
    JOIN public.prospect_categories cat ON cat.id = p.category_id
    CROSS JOIN prm
    LEFT JOIN ck cm ON cm.k = p.name_key AND p.client_id IS NULL
    LEFT JOIN lk lm ON lm.k = p.name_key AND p.lead_id   IS NULL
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
         f.st, f.cid, f.lid, f.cmatch, f.lmatch, f.total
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
    lower(f.company_name), f.id
  LIMIT  LEAST(GREATEST(coalesce(p_limit, 50), 1), 1000)
  OFFSET GREATEST(coalesce(p_offset, 0), 0)
$$;

COMMENT ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) IS
  '043: one page of prospects with computed status (client / lead / prospect), SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) TO authenticated;


CREATE OR REPLACE FUNCTION public.prospect_category_usage()
RETURNS TABLE (category_id UUID, prospects BIGINT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT p.category_id, count(*)
  FROM public.prospects p
  WHERE p.org_id = public.current_org_id()
  GROUP BY p.category_id
$$;
REVOKE ALL ON FUNCTION public.prospect_category_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospect_category_usage() TO authenticated;


-- Duplicate hint for the New/Edit prospect dialog: the clients / leads (that the
-- caller can see) whose normalised name equals this one.
CREATE OR REPLACE FUNCTION public.prospect_name_check(p_name TEXT)
RETURNS TABLE (kind TEXT, id UUID, label TEXT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT 'client'::text, c.id, c.name
  FROM public.clients c
  WHERE btrim(coalesce(p_name, '')) <> ''
    AND c.org_id = public.current_org_id()
    AND public.normalize_company_name(c.name) = public.normalize_company_name(p_name)
  UNION ALL
  SELECT 'lead'::text, l.id, l.company
  FROM public.leads l
  WHERE btrim(coalesce(p_name, '')) <> ''
    AND l.org_id = public.current_org_id()
    AND public.normalize_company_name(l.company) = public.normalize_company_name(p_name)
$$;
REVOKE ALL ON FUNCTION public.prospect_name_check(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospect_name_check(TEXT) TO authenticated;


DO $$
BEGIN
  IF to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])') IS NULL
     OR to_regprocedure('public.prospect_category_usage()') IS NULL
     OR to_regprocedure('public.prospect_name_check(text)') IS NULL THEN
    RAISE EXCEPTION '043 verify FAILED: functions missing. Rolled back.';
  END IF;
  RAISE NOTICE '043 VERIFY: PASS — prospects_with_status + prospect_category_usage installed.';
END $$;

COMMIT;
