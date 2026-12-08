-- ═══════════════════════════════════════════════════════════════════════════
-- 100 — LEADS DIAGNOSTIC   (READ ONLY)                              (step100)
-- Paste the whole file into the Supabase SQL editor. One statement, no writes.
-- Run it as the database owner (the SQL editor default).
--
-- It answers: which company do the lead rows really belong to, are there duplicates,
-- and does the stored "current company" agree with the Accord id?
-- ═══════════════════════════════════════════════════════════════════════════
WITH per_org AS (
  SELECT l.org_id, o.name AS org_name, count(*) AS leads
  FROM public.leads l LEFT JOIN public.organizations o ON o.id = l.org_id
  GROUP BY l.org_id, o.name
),
dups AS (
  SELECT l.org_id, lower(btrim(coalesce(nullif(l.company, ''), l.name))) AS company_key, count(*) AS copies
  FROM public.leads l
  GROUP BY 1, 2
  HAVING count(*) > 1
),
not_accord AS (
  SELECT count(*) AS n FROM public.leads
  WHERE org_id <> '00000000-0000-0000-0000-000000000001'::uuid OR org_id IS NULL
)
SELECT '1 leads per org_id' AS section, coalesce(org_name, '(no organization)') || '  [' || coalesce(org_id::text, 'NULL') || ']' AS item, leads::text AS value
FROM per_org
UNION ALL
SELECT '2 rows NOT in the Accord org (00000000-…0001)', 'count', n::text FROM not_accord
UNION ALL
SELECT '3 duplicate names per org (copies > 1)',
       coalesce(o.name, d.org_id::text) || ' · ' || d.company_key, d.copies::text
FROM dups d LEFT JOIN public.organizations o ON o.id = d.org_id
UNION ALL
SELECT '4 stored current-company selection (user_org_selection)',
       coalesce(p.email, s.user_id::text) || ' → ' || coalesce(o.name, s.org_id::text), s.org_id::text
FROM public.user_org_selection s
LEFT JOIN public.organizations o ON o.id = s.org_id
LEFT JOIN public.profiles p ON p.id = s.user_id
UNION ALL
SELECT '5 active memberships (who is Admin where)',
       coalesce(p.email, m.user_id::text) || ' · ' || coalesce(o.name, m.org_id::text), m.role
FROM public.memberships m
LEFT JOIN public.organizations o ON o.id = m.org_id
LEFT JOIN public.profiles p ON p.id = m.user_id
WHERE m.is_active
ORDER BY 1, 2;
