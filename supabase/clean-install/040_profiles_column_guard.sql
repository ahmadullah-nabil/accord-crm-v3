-- ═══════════════════════════════════════════════════════════════════════════
-- 040 · profiles column guard                          (audit AUDIT-2026-12, A-01)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 039 (needs 022 for current_org_role / current_org_id and
-- the memberships table). Safe to re-run. Wrapped in one transaction.
--
-- THE HOLE THIS CLOSES
--   Policy "Users can update own profile" (001) is USING/WITH CHECK
--   (auth.uid() = id) with no column limit, and the data policies (009, 010,
--   013, 015) trust profiles.role. So any signed-in user could run
--       UPDATE profiles SET role = 'Admin' WHERE id = auth.uid()
--   straight through PostgREST and become Admin of every company they belong to.
--
-- WHAT IT DOES (nothing else; no policy is created, changed or dropped)
--   A BEFORE INSERT OR UPDATE trigger on public.profiles. It only acts when the
--   statement runs as a client role (current_user = 'authenticated' / 'anon').
--   Everything running as another database role passes untouched:
--     · SECURITY DEFINER functions (sync_profile_role_from_membership,
--       handle_new_user, accept_invitation_on_signup, provision_organization …)
--     · the Supabase SQL editor (postgres) and the service_role key
--     · Auth's own triggers (supabase_auth_admin)
--
--   For a client-role UPDATE that changes any of
--       role · is_active · email · manager_id · team_id
--   the caller must be an Admin of the ACTIVE company (memberships, via
--   current_org_role()) AND the target person must be a member of that company
--   or have no membership at all yet (a fresh sign-up the admin is setting up).
--   Otherwise: ERROR 42501 "not allowed to change ...". Columns that are
--   unchanged (OLD = NEW) are ignored, so own-profile saves of name, phone,
--   department and avatar keep working, and so does upsertProfile().
--
--   For a client-role INSERT the role must be 'Employee' (the default).
--
-- DELIBERATELY NOT DONE HERE
--   · profiles.name stays self-editable (several policies still match on it;
--     replacing that is a separate step).
--   · "Admins can update any profile" (014) still keys on profiles.role. With
--     this guard a forged profiles.role no longer survives, but the policy
--     itself moves to memberships in the per-org-roles step.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.profiles')    IS NULL THEN v_missing := array_append(v_missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.memberships') IS NULL THEN v_missing := array_append(v_missing, 'table memberships (022)'); END IF;
  IF to_regprocedure('public.current_org_role()') IS NULL THEN v_missing := array_append(v_missing, 'function current_org_role() (022/030)'); END IF;
  IF to_regprocedure('public.current_org_id()')   IS NULL THEN v_missing := array_append(v_missing, 'function current_org_id() (022/030)'); END IF;
  IF to_regprocedure('public.resolve_acting_org(uuid)') IS NULL THEN v_missing := array_append(v_missing, 'function resolve_acting_org(uuid) (030)'); END IF;
  IF to_regclass('public.profiles') IS NOT NULL THEN
    IF (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'profiles'
           AND column_name IN ('role','is_active','email','manager_id','team_id')) <> 5 THEN
      v_missing := array_append(v_missing, 'profiles columns role / is_active / email / manager_id / team_id (001)');
    END IF;
  END IF;
  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '040 cannot run: missing prerequisite(s): %. Run 001, 022 and 030 first. Nothing was changed.',
      array_to_string(v_missing, '; ');
  END IF;
END $$;


-- SECURITY INVOKER on purpose: current_user must stay the role that issued the
-- statement. (A SECURITY DEFINER function would always see its owner.)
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

  -- UPDATE: which protected columns actually change?
  IF NEW.role       IS DISTINCT FROM OLD.role       THEN v_changed := array_append(v_changed, 'role'); END IF;
  IF NEW.is_active  IS DISTINCT FROM OLD.is_active  THEN v_changed := array_append(v_changed, 'is_active'); END IF;
  IF NEW.email      IS DISTINCT FROM OLD.email      THEN v_changed := array_append(v_changed, 'email'); END IF;
  IF NEW.manager_id IS DISTINCT FROM OLD.manager_id THEN v_changed := array_append(v_changed, 'manager_id'); END IF;
  IF NEW.team_id    IS DISTINCT FROM OLD.team_id    THEN v_changed := array_append(v_changed, 'team_id'); END IF;

  IF array_length(v_changed, 1) IS NULL THEN
    RETURN NEW;                         -- name / phone / department / avatar only
  END IF;

  -- Allowed only for an Admin of the active company, acting on someone in that
  -- company (or on a sign-up that has no membership anywhere yet).
  IF public.current_org_role() = 'Admin'
     AND public.current_org_id() IS NOT NULL
     AND (
          EXISTS (SELECT 1 FROM public.memberships m
                   WHERE m.user_id = OLD.id AND m.org_id = public.current_org_id())
          OR NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = OLD.id)
         )
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'not allowed to change %: only an Admin of the active company can change these fields for a member of that company',
    array_to_string(v_changed, ', ')
    USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION public.profiles_column_guard() IS
  '040: blocks client-role changes to profiles.role/is_active/email/manager_id/team_id unless caller is Admin of the active org (memberships) and the target is in that org or has no membership.';

DROP TRIGGER IF EXISTS profiles_column_guard ON public.profiles;
CREATE TRIGGER profiles_column_guard
  BEFORE INSERT OR UPDATE OF role, is_active, email, manager_id, team_id
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_column_guard();

-- Trigger-only function: nobody needs to call it directly.
REVOKE ALL ON FUNCTION public.profiles_column_guard() FROM PUBLIC, anon, authenticated;


-- ── verify inside the transaction (read-only) ──────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t
                  WHERE t.tgrelid = 'public.profiles'::regclass
                    AND t.tgname = 'profiles_column_guard'
                    AND NOT t.tgisinternal AND t.tgenabled <> 'D') THEN
    RAISE EXCEPTION '040 verify FAILED: trigger profiles_column_guard is missing or disabled. Rolled back.';
  END IF;
  RAISE NOTICE '040 VERIFY: PASS — profiles_column_guard installed.';
END $$;

COMMIT;
