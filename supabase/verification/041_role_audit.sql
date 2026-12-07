-- ═══════════════════════════════════════════════════════════════════════════
-- 041_role_audit.sql — RUN THIS BEFORE 041_roles_from_memberships.sql
-- READ-ONLY (a single SELECT). Safe to run any number of times.
--
-- After 041 the database and the app decide "Admin / AGM / …" from the person's
-- role INSIDE THE COMPANY THEY ARE ACTING IN (memberships.role), no longer from
-- profiles.role. This lists everyone whose effective rank would DROP, so you can
-- fix it by hand first. Nothing here is changed for you.
--
--   status               meaning                                      what to do
--   -------------------  -------------------------------------------  -------------------------
--   NO ACTIVE MEMBERSHIP Admin/AGM by profiles.role but in no active  nothing works for them
--                        company at all (they already cannot use the  today either; add a
--                        CRM)                                         membership or ignore
--   LOWER IN <company>   profiles.role is higher than their role in   decide: raise the
--                        that company: they WILL LOSE admin powers     membership (see below)
--                        there                                        or accept the change
--   HIGHER IN <company>  membership role is higher than profiles.role they GAIN power in that
--                        (e.g. ACE-only admin)                        company: confirm intended
--
-- To raise a membership by hand (SQL editor, as postgres):
--   UPDATE public.memberships SET role = 'Admin'
--    WHERE user_id = (SELECT id FROM auth.users WHERE lower(email) = lower('<email>'))
--      AND org_id  = (SELECT id FROM public.organizations WHERE slug = '<slug>');
--
-- Expected for a healthy install: no LOWER / NO ACTIVE MEMBERSHIP rows for people
-- who must keep admin rights. HIGHER rows are fine when they are intended.
-- ═══════════════════════════════════════════════════════════════════════════
WITH rk(role, r) AS (VALUES ('Admin',4),('AGM',3),('Manager',2),('Employee',1),('Executive',1)),
rows AS (
  SELECT p.email, p.name, p.role AS profiles_role, p.is_active AS profile_active,
         o.slug AS company, m.role AS membership_role,
         CASE
           WHEN m.user_id IS NULL                   THEN 'NO ACTIVE MEMBERSHIP'
           WHEN COALESCE(mr.r,0) < COALESCE(pr.r,0) THEN 'LOWER IN ' || o.slug
           WHEN COALESCE(mr.r,0) > COALESCE(pr.r,0) THEN 'HIGHER IN ' || o.slug
           ELSE 'same'
         END AS status
    FROM public.profiles p
    LEFT JOIN rk pr ON pr.role = p.role
    LEFT JOIN public.memberships m ON m.user_id = p.id AND m.is_active
    LEFT JOIN public.organizations o ON o.id = m.org_id
    LEFT JOIN rk mr ON mr.role = m.role
   WHERE p.role IN ('Admin','AGM') OR m.role IN ('Admin','AGM')
)
SELECT email, name, profiles_role, company, membership_role, status, profile_active
  FROM rows
 WHERE status <> 'same'
 ORDER BY (status LIKE 'LOWER%' OR status LIKE 'NO ACTIVE%') DESC, email, company;
