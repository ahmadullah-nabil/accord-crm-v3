-- ═══════════════════════════════════════════════════════════════════════════
-- 041 · one source of truth for roles: memberships.role of the ACTIVE company
--                                                     (audit AUDIT-2026-12, A-02)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 040. Safe to re-run. One transaction.
-- BEFORE RUNNING: run supabase/verification/041_role_audit.sql and fix by hand
-- every row it reports (see the header of that file). This migration changes NO
-- role and grants NO role; it only changes which column the policies read.
--
-- WHAT WAS WRONG
--   leads / tasks / meetings / opportunities / activities (SELECT) and
--   company_settings (INSERT/UPDATE) decided "is this person Admin/AGM?" from
--   profiles.role — one global value, mirrored from the ACCORD membership only.
--   clients, org_modules, invitations, memberships and get_visible_profile_ids
--   already used the per-company membership role. So an Accord Admin acted as
--   Admin inside ACE Advisory, and an ACE-only Admin was an Employee for data.
--
-- WHAT THIS DOES
--   1. Every policy that read profiles.role now reads public.current_org_role()
--      (the membership role in the active company):
--        leads · tasks · meetings · opportunities · activities  — SELECT
--        company_settings — INSERT, UPDATE
--        profiles — "Admins can update any profile" (Admin of the active company,
--        and only for a person in that company or one with no membership yet)
--   2. public.profile_manageable_by_org_admin(uuid)  SECURITY DEFINER helper used
--      by that policy and by the 040 guard. (040's inline NOT EXISTS ran under RLS
--      and could not see memberships in OTHER companies; the helper can.)
--   3. 040's guard is replaced (same name): a browser session may no longer change
--      profiles.role AT ALL — roles change through set_member_role() — and the
--      other protected columns use the helper.
--   4. public.set_member_role(user, role)  Admin-only RPC. Updates
--      memberships.role in the ACTIVE company; refuses to remove the last Admin.
--      The Members page calls this instead of writing profiles.role.
--
-- profiles.role: KEPT AS A LEGACY DISPLAY COPY ONLY. The existing trigger
-- sync_profile_role_from_membership (022) keeps mirroring the ACCORD membership
-- into it; nothing in policies, functions, Edge Functions or the app reads it for
-- a decision any more (069 check "no policy reads profiles.role"). Drop the
-- column and that trigger later, in a separate step.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
  v_t TEXT;
  v_n INT;
  v_list TEXT;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['profiles','memberships','leads','tasks','meetings','opportunities','activities','company_settings']
  LOOP
    IF to_regclass('public.' || v_t) IS NULL THEN v_missing := array_append(v_missing, 'table ' || v_t); END IF;
  END LOOP;
  IF to_regprocedure('public.current_org_role()') IS NULL THEN v_missing := array_append(v_missing, 'function current_org_role() (022/030)'); END IF;
  IF to_regprocedure('public.current_org_id()')   IS NULL THEN v_missing := array_append(v_missing, 'function current_org_id() (022/030)'); END IF;
  IF to_regprocedure('public.profiles_column_guard()') IS NULL THEN v_missing := array_append(v_missing, 'function profiles_column_guard() (040)'); END IF;
  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '041 cannot run: missing prerequisite(s): %. Run 022, 030 and 040 first. Nothing was changed.',
      array_to_string(v_missing, '; ');
  END IF;

  -- Data-safety REPORT (never changes anything): people who are Admin/AGM only by
  -- profiles.role and will be LOWER (or have nothing) in a company after this runs.
  WITH rk(role, r) AS (VALUES ('Admin',4),('AGM',3),('Manager',2),('Employee',1),('Executive',1))
  SELECT count(*), string_agg(DISTINCT p.email, ', ')
    INTO v_n, v_list
    FROM public.profiles p
    JOIN rk pr ON pr.role = p.role AND pr.r >= 3
    LEFT JOIN public.memberships m ON m.user_id = p.id AND m.is_active
    LEFT JOIN rk mr ON mr.role = m.role
   WHERE m.user_id IS NULL OR COALESCE(mr.r, 0) < pr.r;
  IF v_n > 0 THEN
    RAISE NOTICE '041 NOTICE: % membership row(s) give LESS than profiles.role did (or no active membership) for: %. Nothing was changed; fix by hand (supabase/verification/041_role_audit.sql lists them).', v_n, v_list;
  END IF;
END $$;


-- ── 1. helper: may the acting Admin manage this person's profile? ──────────
-- DEFINER so it can see the target's memberships in ALL companies (the roster
-- policy on memberships only shows the caller's own companies).
CREATE OR REPLACE FUNCTION public.profile_manageable_by_org_admin(p_target UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.current_org_role() = 'Admin'
     AND public.current_org_id() IS NOT NULL
     AND (
          EXISTS (SELECT 1 FROM public.memberships m
                   WHERE m.user_id = p_target AND m.org_id = public.current_org_id())
          OR NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = p_target)
         );
$$;

REVOKE ALL ON FUNCTION public.profile_manageable_by_org_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.profile_manageable_by_org_admin(UUID) TO authenticated;


-- ── 2. 040 guard, replaced ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.profiles_column_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_changed TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- Not a client request (definer function, SQL editor, service role, Auth).
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS DISTINCT FROM 'Employee' THEN
      RAISE EXCEPTION 'not allowed to create a profile with role "%"', NEW.role
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- 041: profiles.role is a legacy copy. Roles live on memberships and change
  -- through set_member_role(); a browser session never writes this column.
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'profiles.role is read-only; change a role with set_member_role()'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active  IS DISTINCT FROM OLD.is_active  THEN v_changed := array_append(v_changed, 'is_active'); END IF;
  IF NEW.email      IS DISTINCT FROM OLD.email      THEN v_changed := array_append(v_changed, 'email'); END IF;
  IF NEW.manager_id IS DISTINCT FROM OLD.manager_id THEN v_changed := array_append(v_changed, 'manager_id'); END IF;
  IF NEW.team_id    IS DISTINCT FROM OLD.team_id    THEN v_changed := array_append(v_changed, 'team_id'); END IF;

  IF array_length(v_changed, 1) IS NULL THEN
    RETURN NEW;                         -- name / phone / department / avatar only
  END IF;

  IF public.profile_manageable_by_org_admin(OLD.id) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'not allowed to change %: only an Admin of the active company can change these fields for a member of that company',
    array_to_string(v_changed, ', ')
    USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION public.profiles_column_guard() IS
  '040/041: client roles cannot change profiles.role at all; is_active/email/manager_id/team_id only via profile_manageable_by_org_admin().';
REVOKE ALL ON FUNCTION public.profiles_column_guard() FROM PUBLIC, anon, authenticated;


-- ── 3. set_member_role ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_member_role(p_user_id UUID, p_role TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org UUID := public.current_org_id();
  v_old TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
  END IF;
  IF v_org IS NULL OR public.current_org_role() IS DISTINCT FROM 'Admin' THEN
    RAISE EXCEPTION 'Only an Admin of the active company can change roles.' USING ERRCODE = '42501';
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('Admin','AGM','Manager','Executive','Employee') THEN
    RAISE EXCEPTION 'Unknown role "%".', p_role USING ERRCODE = '22023';
  END IF;

  SELECT m.role INTO v_old
    FROM public.memberships m
   WHERE m.user_id = p_user_id AND m.org_id = v_org AND m.is_active
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That person is not an active member of this company.' USING ERRCODE = '42501';
  END IF;

  IF v_old = 'Admin' AND p_role <> 'Admin'
     AND NOT EXISTS (SELECT 1 FROM public.memberships m
                      WHERE m.org_id = v_org AND m.is_active AND m.role = 'Admin'
                        AND m.user_id <> p_user_id) THEN
    RAISE EXCEPTION 'This company must keep at least one active Admin.' USING ERRCODE = '23514';
  END IF;

  UPDATE public.memberships m
     SET role = p_role
   WHERE m.user_id = p_user_id AND m.org_id = v_org;

  RETURN p_role;
END;
$$;

REVOKE ALL ON FUNCTION public.set_member_role(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_member_role(UUID, TEXT) TO authenticated;


-- ── 4. profiles: Admin-update policy on the membership role ────────────────
DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles
  FOR UPDATE
  USING      (public.profile_manageable_by_org_admin(id))
  WITH CHECK (public.profile_manageable_by_org_admin(id));


-- ── 5. data policies: profiles.role  →  current_org_role() ─────────────────
-- Bodies are the originals from 009 / 010 / 013 / 015, changed ONLY in the
-- Admin/AGM test. (The owner_id::uuid cast and the name-based branches are
-- separate audit items and are deliberately left as they were.)
DROP POLICY IF EXISTS "Leads SELECT — role-scoped" ON public.leads;
CREATE POLICY "Leads SELECT — role-scoped"
  ON public.leads
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      -- Admin / AGM fast path — avoids evaluating the recursive CTE
      public.current_org_role() IN ('Admin', 'AGM')
      -- Owner match (owner_id is TEXT, so auth.uid() is cast to text)
      OR (owner_id IS NOT NULL AND owner_id = auth.uid()::text)
      -- Assignee display-name match
      OR assignee = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      -- Subordinate visibility (a manager sees their team's leads)
      OR (
        owner_id IS NOT NULL
        AND owner_id::uuid IN (
          SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Tasks SELECT — role-scoped" ON public.tasks;
CREATE POLICY "Tasks SELECT — role-scoped"
  ON public.tasks
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR assignee = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      OR created_by = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      -- Manager: tasks assigned to any visible team member
      OR assignee IN (
        SELECT p.name
        FROM public.profiles p
        WHERE p.id IN (
          SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Meetings SELECT — role-scoped" ON public.meetings;
CREATE POLICY "Meetings SELECT — role-scoped"
  ON public.meetings
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR organizer = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      OR created_by = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      -- Participant visibility: the user's name is in the participants array
      OR auth.uid()::text = ANY(
        SELECT p.id::text
        FROM public.profiles p
        WHERE p.name = ANY(participants)
          AND p.id IN (
            SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
          )
      )
      -- Manager: meetings organised by visible team members
      OR organizer IN (
        SELECT p.name
        FROM public.profiles p
        WHERE p.id IN (
          SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Opportunities SELECT — role-scoped" ON public.opportunities;
CREATE POLICY "Opportunities SELECT — role-scoped"
  ON public.opportunities FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR (owner_id IS NOT NULL AND owner_id = auth.uid()::text)
      OR assignee = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
      OR (
        owner_id IS NOT NULL
        AND owner_id::uuid IN (
          SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Activities SELECT — entity-scoped history" ON public.activities;
CREATE POLICY "Activities SELECT — entity-scoped history"
  ON public.activities
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (

      -- ── FAST PATH: Admin / AGM see everything ───────────────────────────
      public.current_org_role() IN ('Admin', 'AGM')

      -- ── LEAD activities: visible if the lead is visible ─────────────────
      OR (
        entity_type = 'lead'
        AND entity_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.leads l
          WHERE l.id::text = activities.entity_id
            AND (
              l.owner_id = auth.uid()::text
              OR l.assignee = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR l.owner_id IN (
                SELECT profile_id::text FROM public.get_visible_profile_ids(auth.uid())
              )
            )
        )
      )

      -- ── OPPORTUNITY activities ──────────────────────────────────────────
      OR (
        entity_type = 'opportunity'
        AND entity_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.opportunities o
          WHERE o.id::text = activities.entity_id
            AND (
              o.owner_id = auth.uid()::text
              OR o.assignee = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR o.owner_id IN (
                SELECT profile_id::text FROM public.get_visible_profile_ids(auth.uid())
              )
            )
        )
      )

      -- ── TASK activities ─────────────────────────────────────────────────
      OR (
        entity_type = 'task'
        AND entity_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.tasks t
          WHERE t.id::text = activities.entity_id
            AND (
              t.assignee = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR t.created_by = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR t.assignee IN (
                SELECT p.name FROM public.profiles p
                WHERE p.id IN (
                  SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
                )
              )
            )
        )
      )

      -- ── MEETING activities ──────────────────────────────────────────────
      OR (
        entity_type = 'meeting'
        AND entity_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.meetings m
          WHERE m.id::text = activities.entity_id
            AND (
              m.organizer = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR m.created_by = (SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1)
              OR m.organizer IN (
                SELECT p.name FROM public.profiles p
                WHERE p.id IN (
                  SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
                )
              )
            )
        )
      )

      -- ── CONTACT activities: contacts are open-read in this schema ───────
      OR (
        entity_type = 'contact'
        AND entity_id IS NOT NULL
        AND auth.role() = 'authenticated'
      )

      -- ── FALLBACK: unlinked system events ────────────────────────────────
      OR (
        entity_type IS NULL
        AND (
          actor_id = auth.uid()::text
          OR actor_id IN (
            SELECT profile_id::text FROM public.get_visible_profile_ids(auth.uid())
          )
          OR (actor_id IS NULL AND actor = (
            SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
          ))
        )
      )

    )
  );

DROP POLICY IF EXISTS "Admins can insert company settings" ON public.company_settings;
CREATE POLICY "Admins can insert company settings"
  ON public.company_settings FOR INSERT
  WITH CHECK (
    public.current_org_role() IN ('Admin', 'AGM')
  );

DROP POLICY IF EXISTS "Admins can update company settings" ON public.company_settings;
CREATE POLICY "Admins can update company settings"
  ON public.company_settings FOR UPDATE
  USING (
    public.current_org_role() IN ('Admin', 'AGM')
  )
  WITH CHECK (
    public.current_org_role() IN ('Admin', 'AGM')
  );


-- ── verify (read-only) ─────────────────────────────────────────────────────
DO $$
DECLARE
  v_bad TEXT;
BEGIN
  SELECT string_agg(tablename || ': ' || policyname, '; ') INTO v_bad
    FROM pg_policies
   WHERE schemaname = 'public'
     AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* 'profiles'
     AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* '(^|[^a-z_])role[[:space:]]*(=|<>|in[[:space:](])';
  IF v_bad IS NOT NULL THEN
    -- WARNING, not an abort: a hand-made policy of yours must not undo everything
    -- else. 069 check "no policy reads profiles.role" fails and names them.
    RAISE WARNING '041 verify: policies that still read profiles.role: % — rewrite them with current_org_role().', v_bad;
  END IF;
  IF to_regprocedure('public.set_member_role(uuid,text)') IS NULL
     OR to_regprocedure('public.profile_manageable_by_org_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION '041 verify FAILED: helper functions missing. Rolled back.';
  END IF;
  IF v_bad IS NULL THEN RAISE NOTICE '041 VERIFY: PASS — no policy reads profiles.role; set_member_role + helper installed.'; END IF;
END $$;

COMMIT;
