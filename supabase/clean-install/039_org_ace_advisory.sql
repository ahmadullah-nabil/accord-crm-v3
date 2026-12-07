-- ═══════════════════════════════════════════════════════════════════════════
-- 039 · second company "ACE Advisory" + admin membership            (step073)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 030 (switching) and, for the module list, after 037 + 038.
-- Safe to re-run. EDIT ONE LINE FIRST: v_admin_email below.
--
-- What it does (nothing else):
--   1. creates organization "ACE Advisory" (slug ace-advisory, active) if absent.
--      "Accord Technologies Limited" is not touched.
--   2. gives YOUR login an ACTIVE Admin membership in ACE Advisory (re-activates
--      and re-roles it if it already exists). It does NOT guess who you are.
--   3. seeds the default module list for ACE (037's trigger already does this on
--      org INSERT when 037 is applied; the explicit call below is a harmless
--      no-op then, and covers the case where 037 was run after this file).
--   4. seeds a company_settings row (name only) if that table exists (015).
--
-- No RLS policy is created or changed.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE
  -- ┌─────────────────────────────────────────────────────────────────────┐
  -- │  >>>  EDIT THIS LINE: the e-mail you sign in to the CRM with  <<<   │
  -- └─────────────────────────────────────────────────────────────────────┘
  v_admin_email CONSTANT TEXT := 'ashraf.nabil@accordhrm.com';

  v_user    UUID;
  v_org     UUID;
  v_accord  CONSTANT UUID := '00000000-0000-0000-0000-000000000001';
  v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- ── pre-checks (nothing has been changed yet) ───────────────────────────
  IF to_regclass('public.organizations')       IS NULL THEN v_missing := array_append(v_missing, 'table organizations (022)'); END IF;
  IF to_regclass('public.memberships')         IS NULL THEN v_missing := array_append(v_missing, 'table memberships (022)'); END IF;
  IF to_regclass('public.user_org_selection')  IS NULL THEN v_missing := array_append(v_missing, 'table user_org_selection (030)'); END IF;
  IF to_regprocedure('public.set_current_org(uuid)') IS NULL THEN v_missing := array_append(v_missing, 'function set_current_org(uuid) (030)'); END IF;
  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '039 cannot run: missing prerequisite(s): %. Run 022 and 030 first. Nothing was changed.',
      array_to_string(v_missing, '; ');
  END IF;

  IF v_admin_email IS NULL OR btrim(v_admin_email) = '' OR v_admin_email = 'PUT-YOUR-LOGIN-EMAIL-HERE' THEN
    RAISE EXCEPTION '039: edit the line "v_admin_email := ..." near the top of this file and put your login e-mail there. Nothing was changed.';
  END IF;

  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(btrim(v_admin_email)) LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION '039: no auth user with e-mail "%". Check the spelling (it must be the address you sign in with). Nothing was changed.', v_admin_email;
  END IF;

  -- ── 1. the organization ─────────────────────────────────────────────────
  INSERT INTO public.organizations (name, slug, status)
  VALUES ('ACE Advisory', 'ace-advisory', 'active')
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_org FROM public.organizations WHERE slug = 'ace-advisory';
  IF v_org IS NULL THEN
    RAISE EXCEPTION '039: organization ace-advisory could not be created. Nothing was changed.';
  END IF;

  -- ── 2. your membership ──────────────────────────────────────────────────
  INSERT INTO public.memberships (user_id, org_id, role, is_active)
  VALUES (v_user, v_org, 'Admin', TRUE)
  ON CONFLICT (user_id, org_id) DO UPDATE
    SET role = 'Admin', is_active = TRUE;

  IF NOT EXISTS (SELECT 1 FROM public.memberships
                 WHERE user_id = v_user AND org_id = v_accord AND is_active) THEN
    RAISE NOTICE '039: note — this user has no ACTIVE membership in Accord Technologies Limited, so the company switcher will not appear (it needs two companies).';
  END IF;

  -- ── 3. default modules (037 / 038) ──────────────────────────────────────
  IF to_regprocedure('public.seed_org_modules(uuid)') IS NOT NULL THEN
    PERFORM public.seed_org_modules(v_org);
  ELSE
    RAISE NOTICE '039: org_modules (037) not found — no modules seeded. Run 037 later; it seeds every organization.';
  END IF;

  -- ── 4. company_settings row, if the table exists (015) ──────────────────
  IF to_regclass('public.company_settings') IS NOT NULL THEN
    INSERT INTO public.company_settings (org_id, name)
    VALUES (v_org, 'ACE Advisory')
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RAISE NOTICE '039: ACE Advisory = %, admin membership ok for %.', v_org, v_admin_email;
END $$;

COMMIT;
