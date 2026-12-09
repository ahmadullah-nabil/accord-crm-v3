-- ═══════════════════════════════════════════════════════════════════════════
-- 053 — BACKFILL PREVIEW   (READ ONLY — run this BEFORE 053_meetings_engine.sql)
-- Accord CRM · step116
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Shows what the 053 backfill WILL do with each name in meetings.participants,
-- without changing anything. Paste the whole file into Supabase → SQL Editor.
--
-- It is ONE SELECT. No INSERT, UPDATE, DELETE, CREATE or ALTER.
--
-- The rule is the same as in 053 (owner decision B): a name is matched, ignoring
-- case and surrounding spaces, to ACTIVE members of the meeting's own company.
--   exactly one member with a usable email  -> 'MATCH'   (becomes a CRM-user attendee)
--   anything else                           -> 'LEGACY'  (name only, no email, nothing is sent)
-- A name is never guessed.
--
-- Row type 'SUMMARY' comes first, then one 'NAME' row per distinct name (with how many
-- meetings it is on and why it is not matched), so you can see every name that will stay legacy.

WITH names AS (
  SELECT m.id AS meeting_id, m.org_id, btrim(p.name) AS pname
    FROM public.meetings m
    CROSS JOIN LATERAL unnest(m.participants) AS p(name)
   WHERE m.org_id IS NOT NULL AND btrim(p.name) <> ''
),
resolved AS (
  SELECT n.meeting_id, n.org_id, n.pname,
         (SELECT count(DISTINCT pr.id)
            FROM public.profiles pr
            JOIN public.memberships ms ON ms.user_id = pr.id AND ms.org_id = n.org_id AND ms.is_active
           WHERE lower(btrim(pr.name)) = lower(n.pname)) AS members_named,
         (SELECT count(DISTINCT pr.id)
            FROM public.profiles pr
            JOIN public.memberships ms ON ms.user_id = pr.id AND ms.org_id = n.org_id AND ms.is_active
           WHERE lower(btrim(pr.name)) = lower(n.pname)
             AND btrim(COALESCE(pr.email, '')) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') AS members_with_email
    FROM names n
),
classified AS (
  SELECT *, CASE WHEN members_named = 1 AND members_with_email = 1 THEN 'MATCH' ELSE 'LEGACY' END AS outcome,
         CASE WHEN members_named = 0 THEN 'no member by that name'
              WHEN members_named > 1 THEN members_named || ' members by that name'
              WHEN members_with_email = 0 THEN 'the member has no usable email'
              ELSE '' END AS why
    FROM resolved
)
SELECT 'SUMMARY' AS row_type,
       count(*) FILTER (WHERE outcome = 'MATCH')  || ' matched, ' ||
       count(*) FILTER (WHERE outcome = 'LEGACY') || ' stay legacy (name only), across ' ||
       count(DISTINCT meeting_id) || ' meeting(s)' AS name_or_summary,
       NULL::bigint AS meetings, '' AS outcome, '' AS why
  FROM classified
UNION ALL
SELECT 'NAME', pname, count(DISTINCT meeting_id), max(outcome), max(why)
  FROM classified
 GROUP BY pname
ORDER BY 1 DESC, 4 DESC, 2;
