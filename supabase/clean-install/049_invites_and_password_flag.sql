-- ═══════════════════════════════════════════════════════════════════════════
-- 049 · Invite links, temporary passwords, admin log        (step106, audit A-06)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 046/047 (needs 022 memberships, 024 org_invitations, 040 guard).
-- Safe to re-run. One transaction. Nothing is weakened: NO existing policy, grant or
-- trigger is changed or dropped. Everything here is new, or an added column / trigger.
--
-- 1. org_invitations (024) gains what a one-time LINK needs, no second invitation system:
--      full_name, token_hash (SHA-256 of the link token; the token itself is never stored),
--      revoked_at, last_issued_at.  Existing columns carry the rest:
--      email · role · org_id · expires_at · accepted_at (= used_at) · invited_by (= created_by).
--      Re-issuing a link replaces token_hash on the same row, so the old link stops working.
-- 2. A BEFORE INSERT/UPDATE trigger on org_invitations closes audit item A-06 for BROWSER
--    writes: only an Admin may set role 'Admin'; nobody from the browser may write token_hash
--    or mark an invitation accepted. (Policy "Org admins manage invitations" is untouched.)
-- 3. user_password_flags: who must change their password. NOT a profiles column on purpose:
--    "Users can update own profile" (001) lets a person write any column of their own
--    profiles row, and 040 only guards five columns. This is a separate table with NO write
--    grant for browsers, so the flag can be set and cleared by the server only.
-- 4. user_admin_log: who invited / created / reset whom (never a password or a token).
-- 5. invite_attempts: rate limiting for the unauthenticated accept-invite function.
-- 6. Service-role-only SQL functions the Edge Functions call so that claiming an invite,
--    the membership, the profile and the log row happen in ONE transaction.
--
-- SECURITY IMPACT: only the Edge Functions (service role) can issue / accept an invite or
-- touch the password flag. EXECUTE on every new function is revoked from PUBLIC, anon and
-- authenticated. The two new tables are read-only to browsers and tenant-scoped.
--
-- custom_access_token_hook is NOT changed.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.org_invitations') IS NULL THEN missing := array_append(missing, 'table org_invitations (024)'); END IF;
  IF to_regclass('public.memberships')     IS NULL THEN missing := array_append(missing, 'table memberships (022)'); END IF;
  IF to_regclass('public.profiles')        IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.organizations')   IS NULL THEN missing := array_append(missing, 'table organizations (022)'); END IF;
  IF to_regprocedure('public.current_org_id()')   IS NULL THEN missing := array_append(missing, 'function current_org_id() (030)'); END IF;
  IF to_regprocedure('public.current_org_role()') IS NULL THEN missing := array_append(missing, 'function current_org_role() (022)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '049 cannot run: missing prerequisite(s): %. Nothing was changed.', array_to_string(missing, '; ');
  END IF;
END $$;


-- ── 1. org_invitations: columns ────────────────────────────────────────────
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS full_name      TEXT;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS token_hash     TEXT;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS revoked_at     TIMESTAMPTZ;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS last_issued_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS org_invitations_token_hash_uidx
  ON public.org_invitations (token_hash) WHERE token_hash IS NOT NULL;


-- ── 2. org_invitations: browser write guard (A-06) ──────────────────────────
CREATE OR REPLACE FUNCTION public.org_invitations_client_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Only statements issued as a browser role are checked; service role, SECURITY DEFINER
  -- functions and the SQL editor pass untouched.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.role = 'Admin' AND public.current_org_role() IS DISTINCT FROM 'Admin'
     AND (TG_OP = 'INSERT' OR NEW.role IS DISTINCT FROM OLD.role) THEN
    RAISE EXCEPTION 'Only an Admin can invite someone as Admin.' USING ERRCODE = '42501';
  END IF;

  IF NEW.token_hash IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.token_hash IS DISTINCT FROM OLD.token_hash) THEN
    RAISE EXCEPTION 'Invite links are issued by the server only.' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'accepted' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'accepted') THEN
    RAISE EXCEPTION 'An invitation can only be accepted by the person invited.' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS org_invitations_client_guard ON public.org_invitations;
CREATE TRIGGER org_invitations_client_guard
  BEFORE INSERT OR UPDATE ON public.org_invitations
  FOR EACH ROW EXECUTE FUNCTION public.org_invitations_client_guard();


-- ── 3. user_password_flags ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_password_flags (
  user_id     UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  must_change BOOLEAN     NOT NULL DEFAULT FALSE,
  set_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by      UUID        REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.user_password_flags ENABLE ROW LEVEL SECURITY;

-- Read: your own row, or (Admin of the active company) the rows of its members.
DROP POLICY IF EXISTS "Password flag SELECT — own or company admin" ON public.user_password_flags;
CREATE POLICY "Password flag SELECT — own or company admin"
  ON public.user_password_flags FOR SELECT
  USING (
    user_id = auth.uid()
    OR (public.current_org_role() = 'Admin'
        AND EXISTS (SELECT 1 FROM public.memberships m
                     WHERE m.user_id = user_password_flags.user_id AND m.org_id = public.current_org_id()))
  );
-- No INSERT / UPDATE / DELETE policy and no write grant: browsers can never change it.

REVOKE ALL ON public.user_password_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_password_flags TO authenticated;
GRANT ALL    ON public.user_password_flags TO service_role;


-- ── 4. user_admin_log ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_admin_log (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         UUID        REFERENCES public.organizations(id) ON DELETE CASCADE,
  action         TEXT        NOT NULL,   -- invite_created | invite_reissued | invite_revoked | invite_accepted | user_created | password_reset | password_changed
  actor_id       UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  target_email   TEXT,
  role           TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);   -- deliberately no free-text column: a password or token cannot be written here by accident

CREATE INDEX IF NOT EXISTS user_admin_log_org_idx ON public.user_admin_log (org_id, created_at DESC);
ALTER TABLE public.user_admin_log ENABLE ROW LEVEL SECURITY;

-- Tenant boundary, same shape as every other org_id table (the ALL check in 069 requires it).
DROP POLICY IF EXISTS user_admin_log_tenant_isolation ON public.user_admin_log;
CREATE POLICY user_admin_log_tenant_isolation
  ON public.user_admin_log AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Admin log SELECT — company admins" ON public.user_admin_log;
CREATE POLICY "Admin log SELECT — company admins"
  ON public.user_admin_log FOR SELECT
  USING (org_id = public.current_org_id() AND public.current_org_role() = 'Admin');

REVOKE ALL ON public.user_admin_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_admin_log TO authenticated;
GRANT ALL    ON public.user_admin_log TO service_role;


-- ── 5. invite_attempts (rate limit for the unauthenticated function) ───────
CREATE TABLE IF NOT EXISTS public.invite_attempts (
  id  BIGSERIAL   PRIMARY KEY,
  k   TEXT        NOT NULL,
  at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS invite_attempts_k_at_idx ON public.invite_attempts (k, at DESC);
ALTER TABLE public.invite_attempts ENABLE ROW LEVEL SECURITY;      -- no policy: nobody but the service role
REVOKE ALL ON public.invite_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.invite_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.invite_attempts_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.invite_rate_ok(p_ip TEXT, p_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE n_ip INT; n_tok INT;
BEGIN
  DELETE FROM public.invite_attempts WHERE at < now() - interval '1 hour';
  INSERT INTO public.invite_attempts (k) VALUES ('ip:' || coalesce(p_ip, '?')), ('tok:' || coalesce(p_hash, '?'));
  SELECT count(*) INTO n_ip  FROM public.invite_attempts WHERE k = 'ip:'  || coalesce(p_ip, '?')  AND at > now() - interval '10 minutes';
  SELECT count(*) INTO n_tok FROM public.invite_attempts WHERE k = 'tok:' || coalesce(p_hash, '?') AND at > now() - interval '10 minutes';
  RETURN n_ip <= 30 AND n_tok <= 12;
END;
$$;


-- ── 6. Service-role-only helpers ────────────────────────────────────────────
-- Preview: read only, nothing but what the welcome page shows.
CREATE OR REPLACE FUNCTION public.invite_preview(p_hash TEXT)
RETURNS TABLE (full_name TEXT, org_name TEXT, role TEXT, expires_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT i.full_name, o.name, i.role, i.expires_at
    FROM public.org_invitations i
    JOIN public.organizations o ON o.id = i.org_id
   WHERE i.token_hash = p_hash AND i.status = 'pending' AND i.revoked_at IS NULL AND i.expires_at > now()
     AND NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE lower(pr.email) = lower(i.email) AND pr.is_active = false)
     AND NOT EXISTS (SELECT 1 FROM public.memberships m JOIN auth.users u ON u.id = m.user_id
                      WHERE lower(u.email) = lower(i.email) AND m.org_id = i.org_id AND m.is_active = false)
$$;

-- Claim: atomically turns a pending, unexpired, unrevoked invite into "accepted". Only one
-- caller can win; everyone else gets zero rows. A deactivated or removed person cannot claim.
CREATE OR REPLACE FUNCTION public.invite_claim(p_hash TEXT)
RETURNS TABLE (id UUID, org_id UUID, org_name TEXT, email TEXT, role TEXT, full_name TEXT,
               manager_id UUID, department TEXT, invited_by UUID)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  UPDATE public.org_invitations i
     SET status = 'accepted', accepted_at = now()
   WHERE i.token_hash = p_hash AND i.status = 'pending' AND i.revoked_at IS NULL AND i.expires_at > now()
     AND NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE lower(pr.email) = lower(i.email) AND pr.is_active = false)
     AND NOT EXISTS (SELECT 1 FROM public.memberships m JOIN auth.users u ON u.id = m.user_id
                      WHERE lower(u.email) = lower(i.email) AND m.org_id = i.org_id AND m.is_active = false)
  RETURNING i.id, i.org_id, (SELECT o.name FROM public.organizations o WHERE o.id = i.org_id),
            i.email, i.role, i.full_name, i.manager_id, i.department, i.invited_by
$$;

-- If creating the account failed after the claim, give the link back.
CREATE OR REPLACE FUNCTION public.invite_release(p_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.org_invitations SET status = 'pending', accepted_at = NULL
   WHERE id = p_id AND status = 'accepted' AND accepted_at > now() - interval '10 minutes'
$$;

-- The auth user for an email, if any.
CREATE OR REPLACE FUNCTION public.auth_user_id_by_email(p_email TEXT)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(p_email) LIMIT 1
$$;

-- One transaction: membership + profile + log for an accepted invite. Role and company come
-- from the invitation row, never from the caller.
CREATE OR REPLACE FUNCTION public.invite_finish(p_invite UUID, p_user UUID, p_new_user BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE inv public.org_invitations%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM public.org_invitations WHERE id = p_invite AND status = 'accepted';
  IF inv.id IS NULL THEN RAISE EXCEPTION 'invite_finish: invitation not claimed'; END IF;

  INSERT INTO public.memberships (user_id, org_id, role, is_active)
  VALUES (p_user, inv.org_id, inv.role, TRUE)
  ON CONFLICT (user_id, org_id) DO UPDATE SET role = EXCLUDED.role, is_active = TRUE;

  IF p_new_user THEN
    UPDATE public.profiles
       SET name = COALESCE(NULLIF(inv.full_name, ''), name),
           role = inv.role,
           manager_id = COALESCE(inv.manager_id, manager_id),
           department = COALESCE(NULLIF(inv.department, ''), department),
           is_active = TRUE
     WHERE id = p_user;
  END IF;

  INSERT INTO public.user_admin_log (org_id, action, actor_id, target_user_id, target_email, role)
  VALUES (inv.org_id, 'invite_accepted', inv.invited_by, p_user, inv.email, inv.role);
END;
$$;

-- One transaction: an Admin-created user (membership, profile, must-change flag, log).
CREATE OR REPLACE FUNCTION public.account_create_finish(p_org UUID, p_user UUID, p_name TEXT, p_role TEXT, p_actor UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.memberships (user_id, org_id, role, is_active)
  VALUES (p_user, p_org, p_role, TRUE)
  ON CONFLICT (user_id, org_id) DO UPDATE SET role = EXCLUDED.role, is_active = TRUE;

  UPDATE public.profiles SET name = COALESCE(NULLIF(p_name, ''), name), role = p_role, is_active = TRUE WHERE id = p_user;

  INSERT INTO public.user_password_flags (user_id, must_change, set_by) VALUES (p_user, TRUE, p_actor)
  ON CONFLICT (user_id) DO UPDATE SET must_change = TRUE, set_at = now(), set_by = p_actor;

  INSERT INTO public.user_admin_log (org_id, action, actor_id, target_user_id, role)
  VALUES (p_org, 'user_created', p_actor, p_user, p_role);
END;
$$;

-- Set / clear the must-change flag, with a log row (never the password).
CREATE OR REPLACE FUNCTION public.password_flag_set(p_user UUID, p_value BOOLEAN, p_actor UUID, p_org UUID, p_action TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.user_password_flags (user_id, must_change, set_by) VALUES (p_user, p_value, p_actor)
  ON CONFLICT (user_id) DO UPDATE SET must_change = p_value, set_at = now(), set_by = p_actor;

  INSERT INTO public.user_admin_log (org_id, action, actor_id, target_user_id)
  VALUES (p_org, p_action, p_actor, p_user);
END;
$$;

-- Service role only.
DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'invite_rate_ok(text,text)', 'invite_preview(text)', 'invite_claim(text)', 'invite_release(uuid)',
    'auth_user_id_by_email(text)', 'invite_finish(uuid,uuid,boolean)',
    'account_create_finish(uuid,uuid,text,text,uuid)', 'password_flag_set(uuid,boolean,uuid,uuid,text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;


-- ── verify (read only) ──────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='org_invitations' AND column_name='token_hash')
     OR to_regclass('public.user_password_flags') IS NULL OR to_regclass('public.user_admin_log') IS NULL
     OR to_regprocedure('public.invite_claim(text)') IS NULL THEN
    RAISE EXCEPTION '049 verify FAILED: objects missing. Rolled back.';
  END IF;
  IF has_function_privilege('authenticated', 'public.invite_claim(text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.invite_claim(text)', 'EXECUTE') THEN
    RAISE EXCEPTION '049 verify FAILED: invite_claim is callable by a browser role. Rolled back.';
  END IF;
  IF has_table_privilege('authenticated', 'public.user_password_flags', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.user_password_flags', 'INSERT') THEN
    RAISE EXCEPTION '049 verify FAILED: browsers can write user_password_flags. Rolled back.';
  END IF;
  RAISE NOTICE '049 VERIFY: PASS — invite links, password flag and admin log installed.';
END $$;

COMMIT;
