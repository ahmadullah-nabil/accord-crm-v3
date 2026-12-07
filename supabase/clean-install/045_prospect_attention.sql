-- ═══════════════════════════════════════════════════════════════════════════
-- 045 · Prospects: real "last activity" + "Needs attention" sort    (step090/092)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 042, 043 and 044. Safe to re-run. One transaction.
-- NEVER re-run 043 or 044 after this file: each would put an older version of
-- prospects_with_status() back (the page would lose follow-up awareness). If that
-- happens, re-run 045 and the 069 "045" rows go PASS again.
--
-- WHY A HELPER
--   A "follow-up" is a task whose related_type = 'Prospect' and related_id = the
--   prospect id (025). The tasks SELECT policy is role-scoped, so a plain INVOKER
--   join would give different people different "untouched" lists. The helper
--   prospect_task_stats() is SECURITY DEFINER but narrow: it takes prospect ids,
--   is limited to the CALLER'S ACTIVE COMPANY (current_org_id()), and returns only
--   (prospect_id, count, latest created_at). It exposes no task title, assignee or
--   status. Security impact: a member can learn THAT a follow-up exists on a
--   prospect, and when it was created, even if the task itself is not visible to
--   them. No policy is changed.
--
-- prospects_with_status()  REPLACED (same parameters, filters, status logic and
--   every existing sort). Added columns: follow_up_count, last_activity_at
--   (latest comment OR follow-up task; NULL = never touched), touched (boolean).
--   New sort key 'attention'. 'activity' now uses last_activity_at and keeps
--   never-touched rows last in both directions. Still SECURITY INVOKER.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.prospects')          IS NULL THEN missing := array_append(missing, 'table prospects (042)'); END IF;
  IF to_regclass('public.prospect_comments')  IS NULL THEN missing := array_append(missing, 'table prospect_comments (044)'); END IF;
  IF to_regclass('public.tasks')              IS NULL THEN missing := array_append(missing, 'table tasks'); END IF;
  IF to_regprocedure('public.current_org_id()') IS NULL THEN missing := array_append(missing, 'function current_org_id()'); END IF;
  IF to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])') IS NULL
     OR COALESCE(pg_get_function_result(to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])')), '') NOT LIKE '%comment_count%'
                                              THEN missing := array_append(missing, 'prospects_with_status with comment_count (044)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '045 cannot run: missing prerequisite(s): %. Run 042, 043 and 044 first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

-- ── narrow helper: follow-up tasks per prospect, caller's company only ────────
CREATE OR REPLACE FUNCTION public.prospect_task_stats(p_ids UUID[] DEFAULT NULL)
RETURNS TABLE (prospect_id UUID, n BIGINT, last_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT pr.id, count(*), max(t.created_at)
  FROM public.tasks t
  JOIN public.prospects pr
    ON pr.id::text = t.related_id
   AND pr.org_id = public.current_org_id()
  WHERE t.org_id = public.current_org_id()
    AND public.current_org_id() IS NOT NULL
    AND t.related_type = 'Prospect'
    AND (p_ids IS NULL OR pr.id = ANY (p_ids))
  GROUP BY pr.id
$$;

COMMENT ON FUNCTION public.prospect_task_stats(UUID[]) IS
  '045: per prospect of the caller''s active company: number of linked follow-up tasks and the latest created_at. No task content is returned.';

REVOKE ALL ON FUNCTION public.prospect_task_stats(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospect_task_stats(UUID[]) TO authenticated;


-- ── prospects_with_status: + follow_up_count, last_activity_at, touched, 'attention' ──
DROP FUNCTION IF EXISTS public.prospects_with_status(text, uuid[], text, text, text, integer, integer, uuid[]);

CREATE FUNCTION public.prospects_with_status(
  p_search       TEXT    DEFAULT NULL,
  p_category_ids UUID[]  DEFAULT NULL,
  p_status       TEXT    DEFAULT NULL,      -- 'prospect' | 'lead' | 'client' | NULL = all
  p_sort         TEXT    DEFAULT 'company', -- company | category | status | comment | headcount | created | activity | attention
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
  last_comment_at TIMESTAMPTZ,
  follow_up_count BIGINT,
  last_activity_at TIMESTAMPTZ,
  touched         BOOLEAN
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
  -- 045: linked follow-up tasks, via the org-scoped DEFINER helper (see above).
  ts AS (
    SELECT x.prospect_id, x.n, x.last_at FROM public.prospect_task_stats(p_ids) x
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
           cs.last_at        AS clast,
           coalesce(ts.n, 0) AS fcount,
           ts.last_at        AS tlast,
           greatest(cs.last_at, ts.last_at) AS lact
    FROM public.prospects p
    JOIN public.prospect_categories cat ON cat.id = p.category_id
    CROSS JOIN prm
    LEFT JOIN ck cm ON cm.k = p.name_key AND p.client_id IS NULL
    LEFT JOIN lk lm ON lm.k = p.name_key AND p.lead_id   IS NULL
    LEFT JOIN cs    ON cs.prospect_id = p.id
    LEFT JOIN ts    ON ts.prospect_id = p.id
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
         f.st, f.cid, f.lid, f.cmatch, f.lmatch, f.total, f.ccount, f.clast,
         f.fcount, f.lact, (f.ccount > 0 OR f.fcount > 0)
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
    -- 'attention' (default): untouched (no comment, no follow-up task) first, oldest
    -- added first; then touched ones by last activity, oldest first. p_dir is ignored.
    CASE WHEN p_sort = 'attention' THEN (f.ccount > 0 OR f.fcount > 0) END ASC,
    CASE WHEN p_sort = 'attention' THEN coalesce(f.lact, f.created_at) END ASC,
    CASE WHEN p_sort = 'attention' THEN f.created_at END ASC,
    -- 'activity': latest comment / follow-up first; never-touched rows ALWAYS last
    CASE WHEN p_sort = 'activity'  AND p_dir = 'desc' THEN f.lact END DESC NULLS LAST,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'desc' THEN f.created_at END DESC,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'asc'  THEN f.lact END ASC NULLS LAST,
    CASE WHEN p_sort = 'activity'  AND p_dir = 'asc'  THEN f.created_at END ASC,
    lower(f.company_name), f.id
  LIMIT  LEAST(GREATEST(coalesce(p_limit, 50), 1), 1000)
  OFFSET GREATEST(coalesce(p_offset, 0), 0)
$$;

COMMENT ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) IS
  '045 (replaces 044): one page of prospects with computed status, comment/follow-up activity and the attention sort, SECURITY INVOKER.';

REVOKE ALL ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prospects_with_status(TEXT, UUID[], TEXT, TEXT, TEXT, INTEGER, INTEGER, UUID[]) TO authenticated;


-- ── verify inside the transaction (read-only) ──────────────────────────────
DO $$
BEGIN
  IF pg_get_function_result(to_regprocedure('public.prospects_with_status(text,uuid[],text,text,text,integer,integer,uuid[])'))
     NOT LIKE '%last_activity_at%touched%' THEN
    RAISE EXCEPTION '045 verify FAILED: prospects_with_status lacks last_activity_at / touched. Rolled back.';
  END IF;
  IF NOT COALESCE((SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure('public.prospect_task_stats(uuid[])')), false) THEN
    RAISE EXCEPTION '045 verify FAILED: prospect_task_stats missing. Rolled back.';
  END IF;
  RAISE NOTICE '045 VERIFY: PASS — real last activity + attention sort installed.';
END $$;

COMMIT;
