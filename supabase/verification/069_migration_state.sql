-- ═══════════════════════════════════════════════════════════════════════════
-- 069 — WHICH MIGRATIONS ARE ACTUALLY APPLIED?   (READ ONLY)
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Paste the WHOLE file into Supabase → SQL Editor and run it once.
-- Project: gopcrwrprpfcieljdyjt  ("Accord CRM (Clone)")
--
-- It is ONE statement: a WITH ... SELECT. It contains no INSERT, UPDATE,
-- DELETE, DROP, ALTER, CREATE or GRANT, and it creates nothing — not even a
-- temp function. Every row is derived from the system catalogues
-- (pg_proc, pg_policies, pg_trigger, pg_indexes, pg_constraint, pg_class,
-- information_schema, storage.buckets) plus a handful of read-only counts.
--
-- OUTPUT: one row per check — migration | check | result | detail.
--   PASS / FAIL  a yes-or-no check. Read every FAIL, top of each group.
--   INFO         something to LOOK at that is not a pass/fail (the hook
--                toggle, who has no membership, what is in the realtime
--                publication). INFO rows never count toward the summary.
-- Row 1 is a SUMMARY. The 'ALL' group (not tied to one migration) is last.
--
-- HOW TO READ A FAILURE
--   A FAIL on one migration's rows usually means that migration was never run
--   (or only partly ran). Because 022a, 023a, 024a are fix-ups, a FAIL on
--   those means the bug they fix is probably live. Migrations 028 and 030
--   REDEFINE objects created earlier (tenant_isolation_excluded(),
--   current_org_id(), custom_access_token_hook()); this script checks the
--   LATEST version by looking for a marker in the function body, so a stale
--   022-era function shows up as a FAIL on 030, not a false PASS.
--
-- WHAT THIS CANNOT TELL YOU
--   * Whether the access-token hook is ENABLED in the dashboard. That is
--     Auth configuration, not database state. See MULTI-TENANT-RUNBOOK.md
--     Part 1 and VERIFY-CHECKLIST-069.md section C.
--   * Whether Edge Functions have been DEPLOYED. step065 changed six of them
--     (calendar-sync, integration-disconnect, integration-list,
--     oauth-callback, oauth-start, send-email) and a push does not deploy.
--     Check: Supabase → Edge Functions → each one's "Last updated" date
--     against 16 Aug 2026.
--   * That isolation WORKS. This runs as a superuser, where RLS does not
--     apply. Only the two-tenant test proves isolation.
--
-- PUBLICATION ENTRIES: no migration from 022 to 032 creates one. The only
-- publication entry in the whole install is public.notifications in
-- supabase_realtime (016); it is checked below as a control, and an INFO row
-- lists everything currently published.
--
-- NOTE ON THE "users without a membership" ROWS: they print email addresses
-- from auth.users into your own SQL Editor. Nothing leaves the database.
-- ═══════════════════════════════════════════════════════════════════════════

WITH

-- The nine tables 022 / 023 give org_id and isolate.
t9(t) AS (VALUES
  ('leads'),('contacts'),('tasks'),('meetings'),('opportunities'),
  ('activities'),('notifications'),('email_messages'),('teams')
),

-- ── Data-level counts ──────────────────────────────────────────────────────
-- Each is wrapped in CASE + to_regclass so that a missing table gives NULL
-- (a FAIL row) instead of an error that would abort the whole script.
-- query_to_xml() runs the SELECT inside a SELECT, which keeps this a single
-- read-only statement; xpath() pulls the number back out.
d AS (
  SELECT
    -- 022: Accord's org row, on the id settingsService.js already used.
    CASE WHEN to_regclass('public.organizations') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.organizations
            WHERE id = '00000000-0000-0000-0000-000000000001' AND slug = 'accord' $q$,
        false, true, '')))[1]::text::int
    END AS accord_org,

    -- ALL: auth users with no active membership (they see an empty CRM).
    CASE WHEN to_regclass('public.memberships') IS NOT NULL
          AND to_regclass('auth.users') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM auth.users u
            WHERE NOT EXISTS (SELECT 1 FROM public.memberships m
                              WHERE m.user_id = u.id AND m.is_active) $q$,
        false, true, '')))[1]::text::int
    END AS users_no_membership,

    CASE WHEN to_regclass('public.memberships') IS NOT NULL
          AND to_regclass('auth.users') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT COALESCE(string_agg(email, ', ' ORDER BY created_at), '(none)') AS n
            FROM (SELECT u.email, u.created_at FROM auth.users u
                  WHERE NOT EXISTS (SELECT 1 FROM public.memberships m
                                    WHERE m.user_id = u.id AND m.is_active)
                  ORDER BY u.created_at LIMIT 25) x $q$,
        false, true, '')))[1]::text
    END AS users_no_membership_list,

    -- ALL: profiles with no active membership (022_verify check 2).
    CASE WHEN to_regclass('public.memberships') IS NOT NULL
          AND to_regclass('public.profiles') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.profiles p
            WHERE NOT EXISTS (SELECT 1 FROM public.memberships m
                              WHERE m.user_id = p.id AND m.is_active) $q$,
        false, true, '')))[1]::text::int
    END AS profiles_no_membership,

    -- 028: the migration's own guard function reports zero defects.
    CASE WHEN to_regprocedure('public.verify_tenant_isolation()') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.verify_tenant_isolation() $q$,
        false, true, '')))[1]::text::int
    END AS isolation_defects,

    CASE WHEN to_regprocedure('public.verify_tenant_isolation()') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT COALESCE(string_agg(table_name || ': ' || problem, '; '), '(none)') AS n
            FROM public.verify_tenant_isolation() $q$,
        false, true, '')))[1]::text
    END AS isolation_defect_list,

    -- 025: the UUID-shape CHECKs were added NOT VALID, so existing rows were
    -- never scanned by the migration. Scan them here.
    CASE WHEN to_regclass('public.tasks') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.tasks WHERE related_id IS NOT NULL
            AND related_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' $q$,
        false, true, '')))[1]::text::int
    END AS bad_task_related_ids,

    CASE WHEN to_regclass('public.meetings') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.meetings WHERE related_id IS NOT NULL
            AND related_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' $q$,
        false, true, '')))[1]::text::int
    END AS bad_meeting_related_ids,

    -- 028 / 029 check 5: an integration account pointing at no organisation.
    CASE WHEN to_regclass('public.integration_accounts') IS NOT NULL
          AND EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'integration_accounts'
                        AND column_name = 'org_id') THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM public.integration_accounts a
            WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = a.org_id) $q$,
        false, true, '')))[1]::text::int
    END AS orphan_integration_accounts,

    -- 029 check 6: how many people hold more than one membership.
    CASE WHEN to_regclass('public.memberships') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT count(*) AS n FROM (SELECT user_id FROM public.memberships
            WHERE is_active GROUP BY user_id HAVING count(*) > 1) x $q$,
        false, true, '')))[1]::text::int
    END AS multi_org_users,

    -- 029 check 7, compressed: organisations and active members.
    CASE WHEN to_regclass('public.organizations') IS NOT NULL
          AND to_regclass('public.memberships') IS NOT NULL THEN
      (xpath('/row/n/text()', query_to_xml(
        $q$ SELECT COALESCE(string_agg(o.name || ' = ' ||
              (SELECT count(*) FROM public.memberships m
               WHERE m.org_id = o.id AND m.is_active) || ' member(s)', '; '
              ORDER BY o.created_at), '(no organisations)') AS n
            FROM public.organizations o $q$,
        false, true, '')))[1]::text
    END AS org_summary
),

-- ═══════════════════════════════════════════════════════════════════════════
checks(mig, what, ok, detail) AS (

  -- ── 001 · control: the profile-creation trigger 024 orders itself after ──
  SELECT '001', 'trigger on_auth_user_created on auth.users (control)',
         EXISTS (SELECT 1 FROM pg_trigger tg
                 WHERE NOT tg.tgisinternal AND tg.tgname = 'on_auth_user_created'
                   AND tg.tgrelid = to_regclass('auth.users') AND tg.tgenabled <> 'D'),
         'handle_new_user(); 024 sorts after this one by name'::text

  -- ═══════════════════════ 022 · MULTI-TENANT FOUNDATION ══════════════════
  UNION ALL
  SELECT '022', 'table public.' || t, to_regclass('public.' || t) IS NOT NULL, NULL::text
  FROM (VALUES ('organizations'),('memberships'),('platform_admins'),('platform_access_log')) v(t)

  UNION ALL
  SELECT '022', format('column %s.%s %s%s%s', tbl, col, dt,
                       CASE WHEN nn = 'NO' THEN ' NOT NULL' ELSE '' END,
                       CASE WHEN dflt IS NOT NULL THEN ' (default ' || dflt || ')' ELSE '' END),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = tbl AND ic.column_name = col
                   AND ic.data_type = dt
                   AND (nn IS NULL OR ic.is_nullable = nn)
                   AND (dflt IS NULL OR ic.column_default LIKE dflt)),
         NULL
  FROM (VALUES
    ('organizations','id','uuid','NO',NULL::text),
    ('organizations','name','text','NO',NULL),
    ('organizations','slug','text','NO',NULL),
    ('organizations','status','text','NO',NULL),
    ('memberships','user_id','uuid','NO',NULL),
    ('memberships','org_id','uuid','NO',NULL),
    ('memberships','role','text','NO',NULL),
    ('memberships','is_active','boolean','NO',NULL),
    ('platform_admins','user_id','uuid','NO',NULL),
    ('platform_access_log','actor_id','uuid','NO',NULL),
    ('platform_access_log','org_id','uuid','NO',NULL)
  ) v(tbl, col, dt, nn, dflt)

  UNION ALL   -- org_id uuid NOT NULL DEFAULT current_org_id() on the nine tenant tables
  SELECT '022', format('column %s.org_id uuid NOT NULL default current_org_id()', t),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = t
                   AND ic.column_name = 'org_id' AND ic.data_type = 'uuid'
                   AND ic.is_nullable = 'NO' AND ic.column_default LIKE '%current_org_id%'),
         NULL
  FROM t9

  UNION ALL   -- FK to organizations
  SELECT '022', format('constraint %s_org_id_fkey', t),
         EXISTS (SELECT 1 FROM pg_constraint c
                 WHERE c.contype = 'f' AND c.conname = t || '_org_id_fkey'
                   AND c.conrelid = to_regclass('public.' || t)),
         NULL
  FROM t9

  UNION ALL   -- org_id-leading index on each
  SELECT '022', format('index %s_org_idx', t),
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = t || '_org_idx'),
         NULL
  FROM t9

  UNION ALL
  SELECT '022', 'index ' || ix, EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = ix), NULL
  FROM (VALUES ('memberships_org_idx'),('memberships_user_idx')) v(ix)

  UNION ALL
  SELECT '022', 'Accord org row exists (id …0001, slug accord)', d.accord_org = 1,
         'rows matched = ' || COALESCE(d.accord_org::text, 'table missing')
  FROM d

  UNION ALL   -- helper functions
  SELECT mig, 'function public.' || f || '()' || CASE WHEN sd THEN ' [SECURITY DEFINER]' ELSE '' END,
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = f AND (NOT sd OR p.prosecdef)),
         NULL
  FROM (VALUES
    ('022','current_org_id',true),
    ('022','is_org_member',true),
    ('022','current_org_role',true),
    ('022','is_platform_admin',true),
    ('022','get_visible_profile_ids',true),
    ('022','custom_access_token_hook',true),
    ('022','sync_profile_role_from_membership',true),
    ('022a','org_id_for_user',true),
    ('022a','fill_org_id',true),
    ('023a','shares_org_with',true),
    ('024','accept_invitation_on_signup',true),
    ('024','provision_organization',true),
    ('024','my_membership_status',true),
    ('028','tenant_isolation_excluded',false),
    ('028','verify_tenant_isolation',true),
    ('030','resolve_acting_org',true),
    ('030','set_current_org',true),
    ('030','my_organizations',true),
    ('030','my_pending_invitations',true),
    ('030','accept_invitation',true)
  ) v(mig, f, sd)

  UNION ALL
  SELECT '022', 'get_visible_profile_ids() is org-scoped (body uses org_members CTE)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'get_visible_profile_ids'
                   AND p.prosrc LIKE '%org_members%'),
         'a pre-022 version has no org_members CTE and walks across tenants'

  UNION ALL
  SELECT '022', 'trigger memberships_sync_profile_role on public.memberships',
         EXISTS (SELECT 1 FROM pg_trigger tg
                 WHERE NOT tg.tgisinternal AND tg.tgname = 'memberships_sync_profile_role'
                   AND tg.tgrelid = to_regclass('public.memberships') AND tg.tgenabled <> 'D'),
         'mirrors Accord-org role onto profiles.role; delete with the column'

  UNION ALL
  SELECT '022', 'policy ' || pn || ' on ' || tbl,
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = tbl AND p.policyname = pn),
         NULL
  FROM (VALUES
    ('organizations','Members can read their organizations'),
    ('memberships','Members can read the roster'),
    ('memberships','Org admins manage membership')
  ) v(tbl, pn)

  UNION ALL   -- platform tables: RLS on, ZERO policies, by design
  SELECT '022', 'platform table ' || tbl || ' has ZERO policies (service-role only)',
         to_regclass('public.' || tbl) IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = tbl),
         'a policy here would make Accord staff access ambient'
  FROM (VALUES ('platform_admins'),('platform_access_log')) v(tbl)

  UNION ALL   -- the JWT hook: present, callable by the auth service, NOT by clients
  SELECT '022', 'hook: supabase_auth_admin may EXECUTE custom_access_token_hook',
         COALESCE(has_function_privilege('supabase_auth_admin',
                  to_regprocedure('public.custom_access_token_hook(jsonb)'), 'EXECUTE'), false),
         NULL
  UNION ALL
  SELECT '022', 'hook: authenticated / anon may NOT execute custom_access_token_hook',
         to_regprocedure('public.custom_access_token_hook(jsonb)') IS NOT NULL
           AND NOT has_function_privilege('authenticated', to_regprocedure('public.custom_access_token_hook(jsonb)'), 'EXECUTE')
           AND NOT has_function_privilege('anon',          to_regprocedure('public.custom_access_token_hook(jsonb)'), 'EXECUTE'),
         'a client able to call the hook can mint its own org claim'
  UNION ALL
  SELECT '022', 'hook: supabase_auth_admin may SELECT ' || tbl,
         COALESCE(has_table_privilege('supabase_auth_admin', to_regclass('public.' || tbl), 'SELECT'), false),
         NULL
  FROM (VALUES ('memberships'),('organizations')) v(tbl)

  -- ═══════════════════════ 022a · SERVICE-ROLE ORG FIX ════════════════════
  UNION ALL
  SELECT '022a', format('trigger %s on public.%s', tn, tbl),
         EXISTS (SELECT 1 FROM pg_trigger tg
                 WHERE NOT tg.tgisinternal AND tg.tgname = tn
                   AND tg.tgrelid = to_regclass('public.' || tbl) AND tg.tgenabled <> 'D'),
         'BEFORE INSERT fill_org_id(); absent = email/calendar sends die on NOT NULL'
  FROM (VALUES
    ('email_messages_fill_org','email_messages'),
    ('meetings_fill_org','meetings'),
    ('activities_fill_org','activities')
  ) v(tn, tbl)

  -- ═══════════════════════ 023 · TENANT ISOLATION ═════════════════════════
  UNION ALL   -- restrictive policy on the nine + company_settings
  SELECT '023', format('RESTRICTIVE policy %s_tenant_isolation on %s', t, t),
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = t
                   AND p.policyname = t || '_tenant_isolation'
                   AND p.permissive = 'RESTRICTIVE'
                   AND p.qual LIKE '%current_org_id%' AND p.qual LIKE '%is_org_member%'),
         'PERMISSIVE here would OR with other policies and isolate nothing'
  FROM (SELECT t FROM t9 UNION ALL SELECT 'company_settings') x(t)

  -- ═══════════════════════ 023a · PROFILES RECURSION FIX ══════════════════
  UNION ALL
  SELECT '023a', 'RESTRICTIVE policy profiles_tenant_isolation uses shares_org_with()',
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = 'profiles'
                   AND p.policyname = 'profiles_tenant_isolation'
                   AND p.permissive = 'RESTRICTIVE'
                   AND p.qual LIKE '%shares_org_with%'),
         'the 023 version names profiles inside its own policy: every profile UPDATE fails with infinite recursion'

  -- ═══════════════════════ 024 · ORG ONBOARDING ═══════════════════════════
  UNION ALL
  SELECT '024', 'table public.org_invitations', to_regclass('public.org_invitations') IS NOT NULL, NULL::text

  UNION ALL
  SELECT '024', format('column org_invitations.%s %s', col, dt),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'org_invitations'
                   AND ic.column_name = col AND ic.data_type = dt),
         NULL
  FROM (VALUES
    ('org_id','uuid'),('email','text'),('role','text'),('status','text'),
    ('manager_id','uuid'),('department','text'),('invited_by','uuid'),
    ('expires_at','timestamp with time zone'),('accepted_at','timestamp with time zone')
  ) v(col, dt)

  UNION ALL
  SELECT '024', 'org_invitations UNIQUE (org_id, email)',
         EXISTS (SELECT 1 FROM pg_constraint c
                 WHERE c.contype = 'u' AND c.conrelid = to_regclass('public.org_invitations')
                   AND (SELECT array_agg(a.attname::text ORDER BY a.attname)
                        FROM unnest(c.conkey) k JOIN pg_attribute a
                          ON a.attrelid = c.conrelid AND a.attnum = k) = ARRAY['email','org_id']),
         NULL

  UNION ALL
  SELECT '024', 'policy "Org admins manage invitations" on org_invitations',
         EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public'
                 AND p.tablename = 'org_invitations' AND p.policyname = 'Org admins manage invitations'),
         NULL

  UNION ALL
  SELECT '024', 'trigger on_auth_user_created_membership on auth.users',
         EXISTS (SELECT 1 FROM pg_trigger tg
                 WHERE NOT tg.tgisinternal AND tg.tgname = 'on_auth_user_created_membership'
                   AND tg.tgrelid = to_regclass('auth.users') AND tg.tgenabled <> 'D'),
         'absent = signing up with an invited address does not create a membership'

  UNION ALL
  SELECT '024', 'provision_organization() NOT callable by authenticated / anon',
         to_regprocedure('public.provision_organization(text,text,text)') IS NOT NULL
           AND NOT has_function_privilege('authenticated', to_regprocedure('public.provision_organization(text,text,text)'), 'EXECUTE')
           AND NOT has_function_privilege('anon',          to_regprocedure('public.provision_organization(text,text,text)'), 'EXECUTE'),
         'if callable, any signed-in user can create a tenant'

  UNION ALL
  SELECT '024', 'my_membership_status() callable by authenticated',
         COALESCE(has_function_privilege('authenticated',
                  to_regprocedure('public.my_membership_status()'), 'EXECUTE'), false),
         NULL

  UNION ALL
  SELECT '024', 'index org_invitations_email_idx',
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = 'org_invitations_email_idx'),
         NULL

  -- ═══════════════════════ 024a · INVITATION ORG DEFAULT ══════════════════
  UNION ALL
  SELECT '024a', 'org_invitations.org_id default current_org_id()',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'org_invitations'
                   AND ic.column_name = 'org_id' AND ic.column_default LIKE '%current_org_id%'),
         'absent = inviting anyone fails with a misleading RLS error, even as Admin'
  UNION ALL
  SELECT '024a', 'index org_invitations_org_idx',
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = 'org_invitations_org_idx'),
         NULL

  -- ═══════════════════════ 025 · POLYMORPHIC LINKS ════════════════════════
  UNION ALL
  SELECT '025', 'index ' || ix,
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = ix),
         NULL
  FROM (VALUES ('meetings_related_idx'),('tasks_related_idx')) v(ix)

  UNION ALL
  SELECT '025', 'constraint ' || cn,
         EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'c' AND c.conname = cn),
         'added NOT VALID, so convalidated = false is expected'
  FROM (VALUES ('meetings_related_id_is_uuid'),('tasks_related_id_is_uuid')) v(cn)

  UNION ALL
  SELECT '025', 'domain public.crm_entity_type exists',
         EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace
                 WHERE n.nspname = 'public' AND ty.typname = 'crm_entity_type' AND ty.typtype = 'd'),
         NULL

  UNION ALL   -- the documented landmine: the domain must stay UNATTACHED
  SELECT '025', 'crm_entity_type is NOT attached to any column (documented landmine)',
         NOT EXISTS (SELECT 1 FROM pg_attribute a
                     JOIN pg_type ty ON ty.oid = a.atttypid
                     JOIN pg_namespace n ON n.oid = ty.typnamespace
                     WHERE n.nspname = 'public' AND ty.typname = 'crm_entity_type'
                       AND a.attnum > 0 AND NOT a.attisdropped),
         'the app writes Lead/Contact/None; attaching a lowercase domain breaks every meeting and task insert'

  UNION ALL
  SELECT '025', 'no existing tasks.related_id fails the UUID shape',
         d.bad_task_related_ids = 0, 'bad rows = ' || COALESCE(d.bad_task_related_ids::text, 'table missing')
  FROM d
  UNION ALL
  SELECT '025', 'no existing meetings.related_id fails the UUID shape',
         d.bad_meeting_related_ids = 0, 'bad rows = ' || COALESCE(d.bad_meeting_related_ids::text, 'table missing')
  FROM d

  -- ═══════════════════════ 026 · ATTACHMENTS ══════════════════════════════
  UNION ALL
  SELECT '026', 'table public.' || t, to_regclass('public.' || t) IS NOT NULL, NULL::text
  FROM (VALUES ('attachments'),('email_attachments')) v(t)

  UNION ALL
  SELECT '026', format('column %s.%s %s', tbl, col, dt),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = tbl
                   AND ic.column_name = col AND ic.data_type = dt),
         NULL
  FROM (VALUES
    ('attachments','storage_path','text'),('attachments','filename','text'),
    ('attachments','mime_type','text'),('attachments','size_bytes','bigint'),
    ('attachments','related_type','text'),('attachments','related_id','uuid'),
    ('attachments','uploaded_by','uuid'),
    ('email_attachments','email_message_id','uuid'),('email_attachments','attachment_id','uuid')
  ) v(tbl, col, dt)

  UNION ALL
  SELECT '026', 'column attachments.org_id uuid NOT NULL default current_org_id()',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'attachments'
                   AND ic.column_name = 'org_id' AND ic.is_nullable = 'NO'
                   AND ic.column_default LIKE '%current_org_id%'),
         NULL

  UNION ALL
  SELECT '026', 'index ' || ix, EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = ix), NULL
  FROM (VALUES ('attachments_org_idx'),('attachments_related_idx')) v(ix)

  UNION ALL
  SELECT '026', 'storage bucket "attachments" exists',
         EXISTS (SELECT 1 FROM storage.buckets b WHERE b.id = 'attachments'), NULL
  UNION ALL
  SELECT '026', 'storage bucket "attachments" is PRIVATE',
         COALESCE((SELECT NOT b.public FROM storage.buckets b WHERE b.id = 'attachments'), false),
         'a public bucket serves every object with no policy evaluation at all'
  UNION ALL
  SELECT '026', 'storage bucket size limit = 25 MB (26214400)',
         COALESCE((SELECT b.file_size_limit = 26214400 FROM storage.buckets b WHERE b.id = 'attachments'), false),
         NULL

  UNION ALL
  SELECT '026', format('policy "%s" on %s.%s', pn, sch, tbl),
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = sch AND p.tablename = tbl AND p.policyname = pn
                   AND (perm IS NULL OR p.permissive = perm)),
         NULL
  FROM (VALUES
    ('public','attachments','Org members manage attachments','PERMISSIVE'::text),
    ('public','attachments','attachments_tenant_isolation','RESTRICTIVE'),
    ('public','email_attachments','Org members read email attachments','PERMISSIVE'),
    ('storage','objects','attachments: read own org',NULL),
    ('storage','objects','attachments: write own org',NULL),
    ('storage','objects','attachments: delete own org',NULL)
  ) v(sch, tbl, pn, perm)

  UNION ALL
  SELECT '026', 'storage.objects has NO UPDATE policy for the attachments bucket (immutable)',
         NOT EXISTS (SELECT 1 FROM pg_policies p
                     WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
                       AND p.policyname LIKE 'attachments:%' AND p.cmd IN ('UPDATE','ALL')),
         NULL

  UNION ALL
  SELECT '026', 'trigger attachments_fill_org on public.attachments',
         EXISTS (SELECT 1 FROM pg_trigger tg
                 WHERE NOT tg.tgisinternal AND tg.tgname = 'attachments_fill_org'
                   AND tg.tgrelid = to_regclass('public.attachments') AND tg.tgenabled <> 'D'),
         'absent = the send-email function cannot insert attachment rows (NOT NULL org_id)'

  -- ═══════════════════════ 027 · leads.contact_id ═════════════════════════
  UNION ALL
  SELECT '027', 'column leads.contact_id uuid (nullable)',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = 'contact_id' AND ic.data_type = 'uuid' AND ic.is_nullable = 'YES'),
         'absent = the Convert-to-lead button fails with "Could not find the contact_id column"'
  UNION ALL
  SELECT '027', 'index leads_contact_id_idx',
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = 'leads_contact_id_idx'),
         NULL

  -- ═══════════════════════ 028 · ISOLATION COMPLETED ══════════════════════
  UNION ALL
  SELECT '028', format('column %s.org_id uuid NOT NULL default current_org_id()', t),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = t
                   AND ic.column_name = 'org_id' AND ic.data_type = 'uuid'
                   AND ic.is_nullable = 'NO' AND ic.column_default LIKE '%current_org_id%'),
         'absent = oauth-start / oauth-callback (step065) fail'
  FROM (VALUES ('integration_accounts'),('integration_oauth_states')) v(t)

  UNION ALL
  SELECT '028', 'index ' || ix, EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.indexname = ix), NULL
  FROM (VALUES
    ('integration_accounts_org_idx'),('integration_oauth_states_org_idx'),
    ('email_attachments_message_idx')
  ) v(ix)

  UNION ALL
  SELECT '028', 'unique index integration_accounts_unique_idx includes org_id',
         EXISTS (SELECT 1 FROM pg_indexes i
                 WHERE i.schemaname = 'public' AND i.indexname = 'integration_accounts_unique_idx'
                   AND i.indexdef LIKE '%UNIQUE%' AND i.indexdef LIKE '%org_id%'),
         'oauth-callback upserts onConflict org_id,user_id,provider,provider_account_id: with the old 3-column index every reconnect errors'

  UNION ALL
  SELECT '028', format('RESTRICTIVE policy %s_tenant_isolation on %s', t, t),
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = t
                   AND p.policyname = t || '_tenant_isolation' AND p.permissive = 'RESTRICTIVE'),
         NULL
  FROM (VALUES
    ('integration_accounts'),('integration_oauth_states'),
    ('integration_credentials'),('email_attachments'),('attachments')
  ) v(t)

  UNION ALL
  SELECT '028', 'tenant_isolation_excluded() lists memberships, org_invitations, platform_*',
         COALESCE(public_excluded_ok, false), NULL
  FROM (SELECT
          CASE WHEN to_regprocedure('public.tenant_isolation_excluded()') IS NOT NULL THEN
            (SELECT p.prosrc LIKE '%memberships%' AND p.prosrc LIKE '%org_invitations%'
                AND p.prosrc LIKE '%platform_admins%' AND p.prosrc LIKE '%platform_access_log%'
             FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'tenant_isolation_excluded')
          END AS public_excluded_ok) z

  UNION ALL
  SELECT '028', 'verify_tenant_isolation() returns ZERO defects',
         d.isolation_defects = 0, 'defects = ' || COALESCE(d.isolation_defects::text, 'function missing')
                                   || '; ' || COALESCE(d.isolation_defect_list, '')
  FROM d

  UNION ALL
  SELECT '028', 'no integration_accounts row points at a missing organisation',
         d.orphan_integration_accounts = 0,
         'orphans = ' || COALESCE(d.orphan_integration_accounts::text, 'table/column missing')
  FROM d

  -- ═══════════════════════ 029 · VERIFY HARNESS (creates nothing) ═════════
  UNION ALL   -- 029 creates no objects; these re-run its catalogue checks 1 and 3
  SELECT '029', 'check 1: isolation defects = 0 (same as 028 row above)',
         d.isolation_defects = 0, NULL::text
  FROM d
  UNION ALL
  SELECT '029', 'check 3: no public table has policies while RLS is OFF',
         NOT EXISTS (SELECT 1 FROM pg_class cl JOIN pg_namespace ns ON ns.oid = cl.relnamespace
                     WHERE ns.nspname = 'public' AND cl.relkind = 'r' AND cl.relrowsecurity = false
                       AND EXISTS (SELECT 1 FROM pg_policies p
                                   WHERE p.schemaname = 'public' AND p.tablename = cl.relname)),
         (SELECT COALESCE(string_agg(cl.relname, ', '), '(none)')
          FROM pg_class cl JOIN pg_namespace ns ON ns.oid = cl.relnamespace
          WHERE ns.nspname = 'public' AND cl.relkind = 'r' AND cl.relrowsecurity = false
            AND EXISTS (SELECT 1 FROM pg_policies p
                        WHERE p.schemaname = 'public' AND p.tablename = cl.relname))
  UNION ALL
  SELECT '029', 'check 4: custom_access_token_hook function exists',
         to_regprocedure('public.custom_access_token_hook(jsonb)') IS NOT NULL,
         'the dashboard TOGGLE cannot be checked from SQL — see the INFO row'

  -- ═══════════════════════ 030 · ORG SWITCHING ════════════════════════════
  UNION ALL
  SELECT '030', 'table public.user_org_selection', to_regclass('public.user_org_selection') IS NOT NULL, NULL::text

  UNION ALL
  SELECT '030', format('column user_org_selection.%s %s NOT NULL', col, dt),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'user_org_selection'
                   AND ic.column_name = col AND ic.data_type = dt AND ic.is_nullable = 'NO'),
         NULL
  FROM (VALUES ('user_id','uuid'),('org_id','uuid'),('updated_at','timestamp with time zone')) v(col, dt)

  UNION ALL
  SELECT '030', 'policy "Own selection only" on user_org_selection',
         EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public'
                 AND p.tablename = 'user_org_selection' AND p.policyname = 'Own selection only'),
         NULL

  UNION ALL   -- must NOT be isolated by org: that deadlocks switching
  SELECT '030', 'user_org_selection has NO *_tenant_isolation policy (would deadlock switching)',
         to_regclass('public.user_org_selection') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public'
                           AND p.tablename = 'user_org_selection'
                           AND p.policyname = 'user_org_selection_tenant_isolation'),
         NULL

  UNION ALL
  SELECT '030', 'tenant_isolation_excluded() includes user_org_selection (030 version)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'tenant_isolation_excluded'
                   AND p.prosrc LIKE '%user_org_selection%'),
         'a 028-era function here means re-running 028 would isolate (and deadlock) the table'

  UNION ALL
  SELECT '030', 'current_org_id() is the 030 version (falls back via resolve_acting_org)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'current_org_id'
                   AND p.prosrc LIKE '%resolve_acting_org%'),
         '022 version = oldest-membership fallback, no switching'

  UNION ALL
  SELECT '030', 'custom_access_token_hook() is the 030 version (reads the selection)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'custom_access_token_hook'
                   AND p.prosrc LIKE '%resolve_acting_org%'),
         '022 version = always oldest membership; the org switcher would appear to do nothing'

  UNION ALL
  SELECT '030', format('%s() callable by authenticated', f),
         COALESCE(has_function_privilege('authenticated', to_regprocedure(sig), 'EXECUTE'), false),
         NULL
  FROM (VALUES
    ('set_current_org','public.set_current_org(uuid)'),
    ('my_organizations','public.my_organizations()'),
    ('my_pending_invitations','public.my_pending_invitations()'),
    ('accept_invitation','public.accept_invitation(uuid)')
  ) v(f, sig)

  UNION ALL   -- internal helper must not be an API-callable oracle for other users' orgs
  SELECT '030', 'resolve_acting_org(uuid) NOT callable by authenticated / anon',
         to_regprocedure('public.resolve_acting_org(uuid)') IS NOT NULL
           AND NOT has_function_privilege('authenticated', to_regprocedure('public.resolve_acting_org(uuid)'), 'EXECUTE')
           AND NOT has_function_privilege('anon',          to_regprocedure('public.resolve_acting_org(uuid)'), 'EXECUTE'),
         '030 revokes it from PUBLIC; only the auth hook and SECURITY DEFINER callers use it'

  UNION ALL   -- the hook must stay executable by the auth service or LOGIN BREAKS
  SELECT '030', 'custom_access_token_hook(jsonb) executable by supabase_auth_admin',
         COALESCE(has_function_privilege('supabase_auth_admin', to_regprocedure('public.custom_access_token_hook(jsonb)'), 'EXECUTE'), false),
         'if this fails, sign-in fails for everyone — re-run the GRANT from 022 line 594'

  UNION ALL
  SELECT '030', 'resolve_acting_org() is the single-query version (no UNION ALL)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'resolve_acting_org'
                   AND p.prosrc NOT ILIKE '%union%' AND p.prosrc ILIKE '%left join%'),
         'the first draft of 030 used UNION ALL + ORDER BY m.created_at and failed with 42P01'

  -- ═══════════════════════ 031 · lead modules + OTC / MMC ═════════════════
  UNION ALL
  SELECT '031', format('column leads.%s %s NOT NULL%s', col, dt,
                       CASE WHEN dflt IS NOT NULL THEN ' (default ' || dflt || ')' ELSE '' END),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = col AND ic.data_type = dt AND ic.is_nullable = 'NO'
                   AND ic.column_default LIKE dflt),
         'absent = saving a lead from the step067 form fails (modules/otc/mmc unknown)'
  FROM (VALUES
    ('modules','ARRAY','%{}%'::text),
    ('otc','numeric','0%'),
    ('mmc','numeric','0%')
  ) v(col, dt, dflt)

  UNION ALL
  SELECT '031', 'GIN index leads_modules_gin_idx',
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public'
                 AND i.indexname = 'leads_modules_gin_idx' AND i.indexdef ILIKE '%gin%'),
         NULL

  -- ═══════════════════════ 032 · clients ══════════════════════════════════
  UNION ALL
  SELECT '032', 'table public.clients exists',
         to_regclass('public.clients') IS NOT NULL,
         'absent = 032 not run; the Clients page shows "Failed to load clients"'

  UNION ALL
  SELECT '032', format('function %s present (032 depends on it)', f),
         to_regprocedure(sig) IS NOT NULL,
         'missing = 032 raises its pre-check error and creates nothing'
  FROM (VALUES
    ('current_org_id()',            'public.current_org_id()'),
    ('is_org_member(uuid)',         'public.is_org_member(uuid)'),
    ('current_org_role()',          'public.current_org_role()'),
    ('fill_org_id()',               'public.fill_org_id()'),
    ('get_visible_profile_ids(uuid)','public.get_visible_profile_ids(uuid)')
  ) v(f, sig)

  UNION ALL
  SELECT '032', format('column clients.%s %s', col, dt),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'clients'
                   AND ic.column_name = col AND ic.data_type = dt),
         'absent = the client form or import writes a column that does not exist'
  FROM (VALUES
    ('org_id','uuid'),('created_at','timestamp with time zone'),
    ('updated_at','timestamp with time zone'),
    ('name','text'),('client_group','text'),('status','text'),('payment_status','text'),
    ('assignee','text'),('modules','ARRAY'),('headcount','integer'),
    ('visit','text'),('signing_ceremony','text'),('signing_date','date'),
    ('registered_pf','boolean'),('registered_gf','boolean'),('uses_fund_mgmt','boolean'),
    ('pricing_model','text'),('rate_per_employee','numeric'),('fixed_fee','numeric'),
    ('employees_covered','integer'),('monthly_override','numeric'),('otc','numeric'),
    ('currency','text'),('contact_id','uuid'),('opportunity_id','uuid'),('lead_id','uuid'),
    ('notes','text'),('created_by','text'),('owner_id','text')
  ) v(col, dt)

  UNION ALL
  SELECT '032', 'clients.org_id NOT NULL with DEFAULT current_org_id()',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'clients'
                   AND ic.column_name = 'org_id' AND ic.is_nullable = 'NO'
                   AND ic.column_default LIKE '%current_org_id%'),
         NULL

  UNION ALL
  SELECT '032', 'clients: ONLY id, org_id, created_at, updated_at are NOT NULL (everything else optional)',
         to_regclass('public.clients') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM information_schema.columns ic
                         WHERE ic.table_schema = 'public' AND ic.table_name = 'clients'
                           AND ic.is_nullable = 'NO'
                           AND ic.column_name NOT IN ('id','org_id','created_at','updated_at')),
         COALESCE((SELECT string_agg(ic.column_name, ', ')
                   FROM information_schema.columns ic
                   WHERE ic.table_schema = 'public' AND ic.table_name = 'clients'
                     AND ic.is_nullable = 'NO'
                     AND ic.column_name NOT IN ('id','org_id','created_at','updated_at')),
                  'none')

  UNION ALL
  SELECT '032', 'CHECK on clients.pricing_model limits it to per_employee / fixed',
         EXISTS (SELECT 1 FROM pg_constraint c
                 WHERE c.conrelid = to_regclass('public.clients') AND c.contype = 'c'
                   AND pg_get_constraintdef(c.oid) LIKE '%pricing_model%'
                   AND pg_get_constraintdef(c.oid) LIKE '%per_employee%'
                   AND pg_get_constraintdef(c.oid) LIKE '%fixed%'),
         'absent = any text can be stored and the calculation silently returns nothing'

  UNION ALL
  SELECT '032', 'foreign key ' || fk,
         EXISTS (SELECT 1 FROM pg_constraint c
                 WHERE c.conrelid = to_regclass('public.clients') AND c.contype = 'f'
                   AND pg_get_constraintdef(c.oid) LIKE '%(' || col || ')%REFERENCES%' || tgt || '%'
                   AND pg_get_constraintdef(c.oid) LIKE '%' || act),
         NULL
  FROM (VALUES
    ('org_id → organizations (RESTRICT)',        'org_id',         'organizations', 'ON DELETE RESTRICT'),
    ('contact_id → contacts (SET NULL)',         'contact_id',     'contacts',      'ON DELETE SET NULL'),
    ('opportunity_id → opportunities (SET NULL)','opportunity_id', 'opportunities', 'ON DELETE SET NULL'),
    ('lead_id → leads (SET NULL)',               'lead_id',        'leads',         'ON DELETE SET NULL')
  ) v(fk, col, tgt, act)

  UNION ALL
  SELECT '032', 'index ' || idx,
         EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public'
                 AND i.tablename = 'clients' AND i.indexname = idx AND i.indexdef LIKE frag),
         NULL
  FROM (VALUES
    ('clients_org_idx',         '%(org_id)%'),
    ('clients_org_status_idx',  '%(org_id, status)%'),
    ('clients_org_group_idx',   '%(org_id, client_group)%'),
    ('clients_modules_gin_idx', '%gin%(modules)%')
  ) v(idx, frag)

  UNION ALL
  SELECT '032', 'RLS enabled on public.clients',
         COALESCE((SELECT c.relrowsecurity FROM pg_class c
                   WHERE c.oid = to_regclass('public.clients')), false),
         NULL

  UNION ALL   -- the RESTRICTIVE isolation policy
  SELECT '032', 'RESTRICTIVE policy clients_tenant_isolation (FOR ALL, org_id = current_org_id() AND is_org_member)',
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = 'clients'
                   AND p.policyname = 'clients_tenant_isolation'
                   AND p.permissive = 'RESTRICTIVE' AND p.cmd = 'ALL'
                   AND p.qual       LIKE '%current_org_id()%' AND p.qual       LIKE '%is_org_member%'
                   AND p.with_check LIKE '%current_org_id()%' AND p.with_check LIKE '%is_org_member%'),
         'absent or PERMISSIVE = another tenant''s clients are readable (this is the isolation boundary)'

  UNION ALL
  SELECT '032', format('PERMISSIVE policy "%s" (%s)', pol, c),
         EXISTS (SELECT 1 FROM pg_policies p
                 WHERE p.schemaname = 'public' AND p.tablename = 'clients'
                   AND p.policyname = pol AND p.permissive = 'PERMISSIVE' AND p.cmd = c),
         NULL
  FROM (VALUES
    ('Clients SELECT — org members',      'SELECT'),
    ('Clients INSERT — owner or manager', 'INSERT'),
    ('Clients UPDATE — role-scoped',      'UPDATE'),
    ('Clients DELETE — admin or owner',   'DELETE')
  ) v(pol, c)

  UNION ALL
  SELECT '032', 'no clients policy relies on auth.role()',
         to_regclass('public.clients') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pg_policies p
                         WHERE p.schemaname = 'public' AND p.tablename = 'clients'
                           AND (COALESCE(p.qual,'') || COALESCE(p.with_check,'')) ILIKE '%auth.role()%'),
         'the pre-022 policies on leads/opportunities do; clients must not'

  UNION ALL
  SELECT '032', 'no clients policy casts owner_id to uuid (a bad owner_id must never raise)',
         to_regclass('public.clients') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pg_policies p
                         WHERE p.schemaname = 'public' AND p.tablename = 'clients'
                           AND (COALESCE(p.qual,'') || COALESCE(p.with_check,'')) ~* 'owner_id[^,;]*::uuid'),
         NULL

  UNION ALL
  SELECT '032', 'INSERT / UPDATE / DELETE policies check the caller''s role or ownership',
         (SELECT count(*) FROM pg_policies p
          WHERE p.schemaname = 'public' AND p.tablename = 'clients'
            AND p.cmd IN ('INSERT','UPDATE','DELETE') AND p.permissive = 'PERMISSIVE'
            AND (COALESCE(p.qual,'') || COALESCE(p.with_check,'')) LIKE '%current_org_role()%'
            AND (COALESCE(p.qual,'') || COALESCE(p.with_check,'')) LIKE '%owner_id%') = 3,
         'a write policy with no role/owner test would let any org member edit any client'

  UNION ALL
  SELECT '032', 'trigger clients_fill_org (BEFORE INSERT, public.fill_org_id)',
         EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = to_regclass('public.clients') AND NOT t.tgisinternal
                   AND t.tgname = 'clients_fill_org' AND t.tgenabled <> 'D'
                   AND pg_get_triggerdef(t.oid) LIKE '%BEFORE INSERT%'
                   AND pg_get_triggerdef(t.oid) LIKE '%fill_org_id%'),
         'absent = a service-role insert with no JWT gets org_id NULL and is rejected'

  UNION ALL
  SELECT '032', 'trigger clients_updated_at (BEFORE UPDATE)',
         EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = to_regclass('public.clients') AND NOT t.tgisinternal
                   AND t.tgname = 'clients_updated_at' AND t.tgenabled <> 'D'
                   AND pg_get_triggerdef(t.oid) LIKE '%BEFORE UPDATE%'),
         NULL

  UNION ALL
  SELECT '032', 'clients is NOT in tenant_isolation_excluded()',
         NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'public' AND p.proname = 'tenant_isolation_excluded'
                       AND p.prosrc LIKE '%clients%'),
         NULL

  -- ═══════════════════════ 033 · leads optional email + derived value ═════
  UNION ALL
  SELECT '033', 'leads.email is nullable with NO default',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = 'email' AND ic.is_nullable = 'YES'
                   AND ic.column_default IS NULL),
         'a default of '''' here = 033 not applied'

  UNION ALL
  SELECT '033', 'no lead has an empty-string email',
         to_regclass('public.leads') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM public.leads WHERE email IS NOT NULL AND btrim(email) = ''),
         NULL

  UNION ALL
  SELECT '033', 'function leads_sync_value()',
         to_regprocedure('public.leads_sync_value()') IS NOT NULL, NULL

  UNION ALL
  SELECT '033', 'trigger leads_sync_value (BEFORE INSERT OR UPDATE)',
         EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = to_regclass('public.leads') AND NOT t.tgisinternal
                   AND t.tgname = 'leads_sync_value' AND t.tgenabled <> 'D'
                   AND pg_get_triggerdef(t.oid) LIKE '%BEFORE INSERT OR UPDATE%'),
         NULL

  UNION ALL
  SELECT '033', 'every lead with otc/mmc has value = otc + 12 * mmc',
         to_regclass('public.leads') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM public.leads l
                           WHERE (COALESCE(otc,0) > 0 OR COALESCE(mmc,0) > 0)
                             AND COALESCE(to_jsonb(l)->>'recurring_type','mmc') <> 'amc'   -- 034 AMC rows use otc + amc
                             AND value IS DISTINCT FROM COALESCE(otc,0) + 12 * COALESCE(mmc,0)),
         NULL

  -- ═══════════════════════ 034 · leads AMC / scope / other source ═════════
  UNION ALL
  SELECT '034', format('column leads.%s (%s)', col, dt),
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = col AND ic.data_type = dt),
         NULL
  FROM (VALUES ('recurring_type','text'),('amc','numeric'),
               ('scope_of_customization','text'),('source_other','text')) v(col, dt)

  UNION ALL
  SELECT '034', 'leads_sync_value() handles AMC (034 version)',
         EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'leads_sync_value'
                   AND p.prosrc LIKE '%amc%'),
         '033 version = MMC only; an AMC lead would get the wrong value'

  -- ═══════════════════════ 035 · leads designation + new source list ══════
  UNION ALL
  SELECT '035', 'column leads.designation (text, nullable)',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = 'designation' AND ic.data_type = 'text'
                   AND ic.is_nullable = 'YES'),
         'absent = saving a lead from the step076 form fails'

  UNION ALL
  SELECT '035', 'no lead has a source outside the six options',
         to_regclass('public.leads') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM public.leads
                           WHERE source IS NOT NULL AND btrim(source) <> ''
                             AND source NOT IN ('Web Search','Social Media','Outreach',
                                                'Recommendation','Tender','Other')),
         COALESCE((SELECT string_agg(DISTINCT source, ', ') FROM public.leads
                   WHERE source IS NOT NULL AND btrim(source) <> ''
                     AND source NOT IN ('Web Search','Social Media','Outreach',
                                        'Recommendation','Tender','Other')), 'none')

  -- ═══════════════════════ 036 · leads headcount ═══════════════════════════
  UNION ALL
  SELECT '036', 'column leads.headcount (integer, nullable)',
         EXISTS (SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public' AND ic.table_name = 'leads'
                   AND ic.column_name = 'headcount' AND ic.data_type = 'integer'
                   AND ic.is_nullable = 'YES'),
         'absent = saving a lead from the step078 form fails'

  UNION ALL
  SELECT '036', 'leads.headcount has a CHECK (>= 0)',
         EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = to_regclass('public.leads')
                   AND conname = 'leads_headcount_nonneg'),
         'absent = a negative headcount could be stored'

  -- ═══════════════════════ 037/038 · managed modules (step077) ═════════════
  UNION ALL
  SELECT '037', 'table org_modules exists', to_regclass('public.org_modules') IS NOT NULL,
         'absent = Modules page and every module picker fall back to the built-in list'

  UNION ALL
  SELECT '037', 'org_modules has RLS enabled',
         COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.org_modules')), false),
         'off = any signed-in user of any org could read every org''s module list'

  UNION ALL
  SELECT '037', 'org_modules_tenant_isolation is RESTRICTIVE',
         EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'org_modules'
                 AND policyname = 'org_modules_tenant_isolation' AND permissive = 'RESTRICTIVE'),
         'absent/permissive = no tenant isolation on org_modules'

  UNION ALL
  SELECT '037', 'org_modules has PERMISSIVE SELECT + INSERT + UPDATE + DELETE policies',
         (SELECT count(DISTINCT cmd) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'org_modules'
            AND permissive = 'PERMISSIVE' AND cmd IN ('SELECT','INSERT','UPDATE','DELETE')) = 4,
         'missing = nobody (or everybody) can read/write the list'

  UNION ALL
  SELECT '037', 'org_modules is NOT in tenant_isolation_excluded()',
         NOT ('org_modules' = ANY (public.tenant_isolation_excluded())), 'excluded = no isolation'

  UNION ALL
  SELECT '037', 'unique index (org_id, lower(name)) on org_modules',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'org_modules'
                 AND indexname = 'org_modules_org_name_uq' AND indexdef ILIKE '%UNIQUE%lower%'),
         'absent = duplicate module names possible'

  UNION ALL
  SELECT '037', 'index (org_id, status, sort_order) on org_modules',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'org_modules'
                 AND indexname = 'org_modules_org_status_sort_idx'), 'absent = slower list reads'

  UNION ALL
  SELECT '037', 'triggers org_modules_fill_org + org_modules_updated_at + organizations_seed_modules',
         (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN
            ('org_modules_fill_org','org_modules_updated_at','organizations_seed_modules')) = 3,
         'absent = new orgs get no default modules / updated_at not maintained'

  UNION ALL
  SELECT '037', 'every organization has at least one active module',
         NOT EXISTS (SELECT 1 FROM public.organizations o
                     WHERE NOT EXISTS (SELECT 1 FROM public.org_modules m
                                       WHERE m.org_id = o.id AND m.status = 'active')),
         COALESCE((SELECT string_agg(o.name, ', ') FROM public.organizations o
                   WHERE NOT EXISTS (SELECT 1 FROM public.org_modules m
                                     WHERE m.org_id = o.id AND m.status = 'active')), 'none lacking')

  UNION ALL
  SELECT '038', 'function ' || f, to_regprocedure('public.' || f) IS NOT NULL,
         'absent = the Modules page cannot count, rename or remove'
  FROM unnest(ARRAY['org_module_usage(uuid)','rename_org_module(uuid,text)','remove_org_module(uuid)']) AS f

  UNION ALL
  SELECT '038', 'rename/remove_org_module are SECURITY DEFINER with a locked search_path',
         (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
            AND p.proname IN ('rename_org_module','remove_org_module') AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')) = 2,
         'not definer / unlocked path = either fails for admins or is injectable'

  -- ═══════════════════════ 039 · ACE Advisory (step073) ═══════════════════
  UNION ALL
  SELECT '039', 'organization ACE Advisory exists (slug ace-advisory, active)',
         EXISTS (SELECT 1 FROM public.organizations WHERE slug = 'ace-advisory' AND status = 'active'),
         'absent = 039 not run (or its e-mail line was not edited)'

  UNION ALL
  SELECT '039', 'ACE Advisory has at least one active member',
         EXISTS (SELECT 1 FROM public.memberships m JOIN public.organizations o ON o.id = m.org_id
                 WHERE o.slug = 'ace-advisory' AND m.is_active),
         'none = nobody can switch into it'

  UNION ALL
  SELECT '039', 'an Admin holds active memberships in BOTH Accord and ACE Advisory',
         EXISTS (SELECT 1
                 FROM public.memberships a
                 JOIN public.organizations oa ON oa.id = a.org_id AND oa.slug = 'accord'
                 JOIN public.memberships b ON b.user_id = a.user_id
                 JOIN public.organizations ob ON ob.id = b.org_id AND ob.slug = 'ace-advisory'
                 WHERE a.is_active AND b.is_active AND b.role = 'Admin'),
         'absent = the company switcher does not appear for anyone'

  UNION ALL
  SELECT '039', 'ACE Advisory has at least one active module',
         to_regclass('public.org_modules') IS NOT NULL
           AND EXISTS (SELECT 1 FROM public.org_modules m JOIN public.organizations o ON o.id = m.org_id
                       WHERE o.slug = 'ace-advisory' AND m.status = 'active'),
         'absent = run 037/038, then re-run 039 (or 037 alone, it seeds every org)'

  -- ═══════════════════════ 040 · profiles column guard (audit A-01) ═══════
  UNION ALL
  SELECT '040', 'trigger profiles_column_guard exists on public.profiles and is enabled',
         EXISTS (SELECT 1 FROM pg_trigger t
                 WHERE t.tgrelid = 'public.profiles'::regclass AND t.tgname = 'profiles_column_guard'
                   AND NOT t.tgisinternal AND t.tgenabled <> 'D'),
         'absent = 040 not run: any user can UPDATE their own profiles.role to Admin'

  UNION ALL
  SELECT '040', 'profiles_column_guard() is SECURITY INVOKER with a locked search_path and covers all 5 columns',
         EXISTS (SELECT 1 FROM pg_proc p
                 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'profiles_column_guard'
                   AND NOT p.prosecdef
                   AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')
                   AND (p.prosrc LIKE '%current_org_role()%' OR p.prosrc LIKE '%profile_manageable_by_org_admin%')
                   AND p.prosrc LIKE '%''authenticated'', ''anon''%'
                   AND p.prosrc LIKE '%team_id%' AND p.prosrc LIKE '%manager_id%'
                   AND p.prosrc LIKE '%is_active%' AND p.prosrc LIKE '%email%' AND p.prosrc LIKE '%role%'),
         'a SECURITY DEFINER guard would see its owner and never fire; missing markers = an older/edited body'

  UNION ALL
  SELECT '040', 'profiles_column_guard() is not executable by anon / authenticated / PUBLIC',
         EXISTS (SELECT 1 FROM pg_proc p
                 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'profiles_column_guard')
           AND NOT has_function_privilege('anon', 'public.profiles_column_guard()', 'EXECUTE')
           AND NOT has_function_privilege('authenticated', 'public.profiles_column_guard()', 'EXECUTE'),
         'trigger-only function; EXECUTE for clients is unnecessary'

  UNION ALL
  SELECT '040', 'the permissive profile UPDATE policies are still present (guard sits on top, 001/014)',
         (SELECT count(*) FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'UPDATE'
             AND policyname IN ('Users can update own profile', 'Admins can update any profile')) = 2,
         'missing = the Members page or own-profile saves would fail for a different reason than the guard'

  -- ═══════════════ 041 · roles come from memberships (audit A-02) ═════════
  UNION ALL
  SELECT '041', 'no policy reads profiles.role (only current_org_role() / memberships)',
         NOT EXISTS (SELECT 1 FROM pg_policies
                     WHERE schemaname = 'public'
                       AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* 'profiles'
                       AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* '(^|[^a-z_])role[[:space:]]*(=|<>|in[[:space:](])'),
         COALESCE((SELECT string_agg(tablename || ': ' || policyname, '; ')
                   FROM pg_policies
                   WHERE schemaname = 'public'
                     AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* 'profiles'
                     AND (COALESCE(qual,'') || ' ' || COALESCE(with_check,'')) ~* '(^|[^a-z_])role[[:space:]]*(=|<>|in[[:space:](])'),
                  'none')

  UNION ALL
  SELECT '041', 'leads/tasks/meetings/opportunities/activities SELECT and company_settings INSERT/UPDATE use current_org_role()',
         (SELECT count(*) FROM pg_policies
           WHERE schemaname = 'public'
             AND ((tablename = 'leads'         AND policyname = 'Leads SELECT — role-scoped')
               OR (tablename = 'tasks'         AND policyname = 'Tasks SELECT — role-scoped')
               OR (tablename = 'meetings'      AND policyname = 'Meetings SELECT — role-scoped')
               OR (tablename = 'opportunities' AND policyname = 'Opportunities SELECT — role-scoped')
               OR (tablename = 'activities'    AND policyname = 'Activities SELECT — entity-scoped history')
               OR (tablename = 'company_settings' AND policyname IN ('Admins can insert company settings','Admins can update company settings')))
             AND (COALESCE(qual,'') || COALESCE(with_check,'')) LIKE '%current_org_role()%') = 7,
         'fewer than 7 = 041 not run (or a policy was renamed/recreated from 009/010/013/015 afterwards)'

  UNION ALL
  SELECT '041', 'profile policy "Admins can update any profile" uses profile_manageable_by_org_admin()',
         EXISTS (SELECT 1 FROM pg_policies
                 WHERE schemaname = 'public' AND tablename = 'profiles'
                   AND policyname = 'Admins can update any profile'
                   AND qual LIKE '%profile_manageable_by_org_admin%'),
         'absent = the old profiles.role based policy (014) is back'

  UNION ALL
  SELECT '041', 'set_member_role(uuid,text) and profile_manageable_by_org_admin(uuid) are SECURITY DEFINER, locked path, authenticated-only',
         (SELECT count(*) FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('set_member_role','profile_manageable_by_org_admin')
             AND p.prosecdef
             AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')
             AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
             AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')) = 2,
         'anon-executable or unlocked search_path = injectable / callable without login'

  UNION ALL
  SELECT '041', 'set_member_role enforces Admin-only and keep-one-Admin (function body)',
         EXISTS (SELECT 1 FROM pg_proc p
                 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'set_member_role'
                   AND p.prosrc LIKE '%current_org_role()%' AND p.prosrc LIKE '%at least one active Admin%'),
         'body without these checks = any member could change roles'

  UNION ALL
  SELECT '041', 'guard refuses client changes to profiles.role',
         EXISTS (SELECT 1 FROM pg_proc p
                 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'profiles_column_guard'
                   AND p.prosrc LIKE '%profiles.role is read-only%'),
         'absent = 040 version still installed (run 041)'

  UNION ALL
  SELECT '041', 'every active Admin/AGM-by-profiles.role still has at least that role in some active membership',
         NOT EXISTS (
           WITH rk(role, r) AS (VALUES ('Admin',4),('AGM',3),('Manager',2),('Employee',1),('Executive',1))
           SELECT 1 FROM public.profiles p
             JOIN rk pr ON pr.role = p.role AND pr.r >= 3
            WHERE p.is_active
              AND NOT EXISTS (SELECT 1 FROM public.memberships m JOIN rk mr ON mr.role = m.role
                               WHERE m.user_id = p.id AND m.is_active AND mr.r >= pr.r)),
         'a FAIL lists people who lose rank — see supabase/verification/041_role_audit.sql (informational: it may be intended)'
  -- ═══════════════════════ 042/043 · prospects (step087) ═══════════════════
  UNION ALL
  SELECT '042', 'tables prospects + prospect_categories exist',
         to_regclass('public.prospects') IS NOT NULL AND to_regclass('public.prospect_categories') IS NOT NULL,
         'absent = run 042 (the Prospects page shows a load error)'

  UNION ALL
  SELECT '042', 'prospects + prospect_categories have RLS enabled',
         COALESCE((SELECT bool_and(relrowsecurity) FROM pg_class
                    WHERE oid IN (to_regclass('public.prospects'), to_regclass('public.prospect_categories'))), false),
         'off = any signed-in user of any org could read every org''s prospects'

  UNION ALL
  SELECT '042', 'prospects_tenant_isolation + prospect_categories_tenant_isolation are RESTRICTIVE',
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND permissive = 'RESTRICTIVE'
            AND policyname IN ('prospects_tenant_isolation','prospect_categories_tenant_isolation')) = 2,
         'absent/permissive = no tenant isolation'

  UNION ALL
  SELECT '042', 'prospects has PERMISSIVE SELECT/INSERT/UPDATE/DELETE; categories likewise (Admin writes)',
         (SELECT count(DISTINCT cmd) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospects'
            AND permissive = 'PERMISSIVE' AND cmd IN ('SELECT','INSERT','UPDATE','DELETE')) = 4
         AND (SELECT count(DISTINCT cmd) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospect_categories'
            AND permissive = 'PERMISSIVE' AND cmd IN ('SELECT','INSERT','UPDATE','DELETE')) = 4,
         'missing = nobody (or everybody) can read/write'

  UNION ALL
  SELECT '042', 'no prospects policy reads profiles.role / auth.role()',
         NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('prospects','prospect_categories')
                     AND (coalesce(qual,'') || ' ' || coalesce(with_check,'')) ~* '(profiles|auth\.role\(\))'),
         'a hit = a policy trusts the forgeable copy of the role'

  UNION ALL
  SELECT '042', 'prospects / prospect_categories are NOT in tenant_isolation_excluded()',
         NOT (ARRAY['prospects','prospect_categories'] && public.tenant_isolation_excluded()), 'excluded = no isolation'

  UNION ALL
  SELECT '042', 'indexes: unique (org_id, category_id, name_key), (org_id, category_id), (org_id, name_key), (org_id, created_at), search',
         (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'prospects' AND indexname IN
            ('prospects_org_category_key_uq','prospects_org_category_idx','prospects_org_name_key_idx','prospects_org_created_idx')) = 4
         AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'prospects'
                     AND indexname IN ('prospects_company_trgm_idx','prospects_company_lower_idx'))
         AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'prospects'
                     AND indexname = 'prospects_org_category_key_uq' AND indexdef ILIKE 'CREATE UNIQUE%'),
         'missing = duplicates possible within a category / slow search'

  UNION ALL
  SELECT '042', 'unique index (org_id, lower(name)) on prospect_categories',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'prospect_categories'
                 AND indexname = 'prospect_categories_org_name_uq' AND indexdef ILIKE '%UNIQUE%lower%'),
         'absent = duplicate category names possible'

  UNION ALL
  SELECT '042', 'normalize_company_name() exists, is IMMUTABLE and gives the documented keys',
         to_regprocedure('public.normalize_company_name(text)') IS NOT NULL
         AND COALESCE((SELECT p.provolatile = 'i' FROM pg_proc p WHERE p.oid = to_regprocedure('public.normalize_company_name(text)')), false)
         AND public.normalize_company_name('Acme (Pvt.) Ltd.') = 'acme'
         AND public.normalize_company_name('A & B Limited') = 'a and b'
         AND public.normalize_company_name('Company X') = 'company x',
         'must agree with src/lib/companyName.js'

  UNION ALL
  SELECT '042', 'triggers: prospects_before_write, prospects_updated_at, prospects_fill_org, prospects_check_links, prospect_categories_fill_org/updated_at, organizations_seed_prospect_categories',
         (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN
            ('prospects_before_write','prospects_updated_at','prospects_fill_org','prospects_check_links',
             'prospect_categories_fill_org','prospect_categories_updated_at','organizations_seed_prospect_categories')) = 7,
         'absent = name_key / org_id / timestamps / same-company link check / seeding for new orgs not maintained'

  UNION ALL
  SELECT '042', 'every organization has the six default prospect categories',
         NOT EXISTS (SELECT 1 FROM public.organizations o, unnest(public.default_prospect_category_names()) d(n)
                     WHERE NOT EXISTS (SELECT 1 FROM public.prospect_categories c WHERE c.org_id = o.id AND lower(c.name) = lower(d.n))),
         COALESCE((SELECT string_agg(DISTINCT o.name, ', ') FROM public.organizations o, unnest(public.default_prospect_category_names()) d(n)
                   WHERE NOT EXISTS (SELECT 1 FROM public.prospect_categories c WHERE c.org_id = o.id AND lower(c.name) = lower(d.n))),
                  'none lacking') || ' (an Admin may have renamed one on purpose)'

  UNION ALL
  SELECT '042', 'prospects.name_key matches normalize_company_name(company_name) on every row',
         NOT EXISTS (SELECT 1 FROM public.prospects p WHERE p.name_key <> public.normalize_company_name(p.company_name)),
         'a mismatch = rows written while the trigger was off, or the rule changed — run: UPDATE public.prospects SET company_name = company_name'

  UNION ALL
  SELECT '043', 'prospects_with_status(...) is SECURITY INVOKER, authenticated-only',
         EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'prospects_with_status'
                 AND NOT p.prosecdef AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
                 AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')),
         'definer = RLS bypass; anon-executable = callable without login; absent = run 043'

  UNION ALL
  SELECT '043', 'prospect_category_usage() and prospect_name_check(text) exist and are SECURITY INVOKER',
         (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
            AND p.proname IN ('prospect_category_usage','prospect_name_check') AND NOT p.prosecdef
            AND has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 2,
         'absent = run 043'

  UNION ALL
  SELECT '043', 'convert_prospect_to_lead is intentionally NOT a SQL function (done in the app lead service)',
         to_regprocedure('public.convert_prospect_to_lead(uuid)') IS NULL,
         'informational: a SQL version would bypass the app lead rules'

  -- ═══════════════════════ 044 · prospect comments (step089) ═══════════════
  UNION ALL
  SELECT '044', 'table prospect_comments exists with RLS enabled',
         COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.prospect_comments')), false),
         'absent = run 044 (the prospect page cannot show or save comments)'

  UNION ALL
  SELECT '044', 'prospect_comments_tenant_isolation is RESTRICTIVE and the table is NOT in tenant_isolation_excluded()',
         EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospect_comments'
                 AND policyname = 'prospect_comments_tenant_isolation' AND permissive = 'RESTRICTIVE')
         AND NOT ('prospect_comments' = ANY (public.tenant_isolation_excluded())),
         'a missing restrictive policy would let one company read another company''s comments'

  UNION ALL
  SELECT '044', 'prospect_comments has PERMISSIVE SELECT, INSERT, UPDATE and DELETE policies',
         (SELECT count(DISTINCT cmd) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospect_comments'
            AND permissive = 'PERMISSIVE' AND cmd IN ('SELECT','INSERT','UPDATE','DELETE')) = 4,
         'expected: read/add any member; edit author; delete author or Admin'

  UNION ALL
  SELECT '044', 'no prospect_comments policy reads profiles.role or auth.role()',
         NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prospect_comments'
                     AND (COALESCE(qual, '') || ' ' || COALESCE(with_check, '')) ~* '(profiles|auth\.role\(\))'),
         'roles must come from the active company membership (current_org_role())'

  UNION ALL
  SELECT '044', 'prospect_comments: FK to prospects is ON DELETE CASCADE; index (prospect_id, created_at)',
         EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass('public.prospect_comments')
                 AND contype = 'f' AND confrelid = to_regclass('public.prospects') AND confdeltype = 'c')
         AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'prospect_comments'
                     AND indexname = 'prospect_comments_prospect_idx'),
         'cascade removes comments with their prospect'

  UNION ALL
  SELECT '044', 'triggers: before_write, updated_at, fill_org, check_parent on prospect_comments',
         (SELECT count(*) FROM pg_trigger WHERE tgrelid = to_regclass('public.prospect_comments') AND NOT tgisinternal
            AND tgname IN ('prospect_comments_before_write','prospect_comments_updated_at',
                           'prospect_comments_fill_org','prospect_comments_check_parent')) = 4,
         'before_write trims the body and freezes prospect / company / author'

  UNION ALL
  SELECT '044', 'prospects_with_status returns comment_count + last_comment_at, SECURITY INVOKER, authenticated-only',
         EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'prospects_with_status'
                 AND NOT p.prosecdef AND pg_get_function_result(p.oid) LIKE '%comment_count%last_comment_at%'
                 AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
                 AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')),
         'if this fails after 044 ran, 043 was re-run afterwards: run 044 again'

  UNION ALL   -- ═══ 045 · prospect attention sort + real last activity (step090/092) ═══
  SELECT '045', 'prospects_with_status returns last_activity_at + touched, SECURITY INVOKER, authenticated-only',
         EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'prospects_with_status'
                 AND NOT p.prosecdef AND pg_get_function_result(p.oid) LIKE '%last_activity_at%touched%'
                 AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
                 AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')),
         'absent = run 045. If it was there and now fails, 043 or 044 was re-run afterwards: run 045 again'

  UNION ALL
  SELECT '045', 'prospect_task_stats(uuid[]) exists, is SECURITY DEFINER with a fixed search_path, authenticated-only, not anon',
         EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'prospect_task_stats'
                 AND p.prosecdef AND p.proconfig IS NOT NULL
                 AND EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')
                 AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
                 AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')),
         'returns only (prospect_id, count, latest created_at) for the caller''s active company'

  -- ═══════════════════════ ALL · not tied to one migration ════════════════
  UNION ALL   -- RLS enabled on EVERY public table
  SELECT 'ALL', 'RLS enabled on public.' || c.relname,
         c.relrowsecurity,
         CASE WHEN c.relforcerowsecurity THEN 'FORCED (owner is subject too)'
              ELSE 'enabled, not forced (owner and service role bypass — normal on Supabase)' END
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p')

  UNION ALL   -- the view that would bypass activities RLS
  SELECT 'ALL', 'view timeline_events has security_invoker = true',
         COALESCE((SELECT EXISTS (SELECT 1 FROM unnest(c.reloptions) o
                                  WHERE o IN ('security_invoker=true','security_invoker=on'))
                   FROM pg_class c WHERE c.oid = to_regclass('public.timeline_events')), false),
         'without it the view runs as its owner and bypasses RLS on activities'

  UNION ALL   -- every org_id table (bar the exclusion list) carries the policy
  SELECT 'ALL', 'every public table with org_id (except the 5 excluded) has <table>_tenant_isolation',
         NOT EXISTS (SELECT 1 FROM information_schema.columns c
                     JOIN information_schema.tables tb
                       ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
                     WHERE c.table_schema = 'public' AND c.column_name = 'org_id'
                       AND tb.table_type = 'BASE TABLE'
                       AND c.table_name NOT IN ('memberships','org_invitations','user_org_selection',
                                                'platform_admins','platform_access_log')
                       AND NOT EXISTS (SELECT 1 FROM pg_policies p
                                       WHERE p.schemaname = 'public' AND p.tablename = c.table_name
                                         AND p.policyname = c.table_name || '_tenant_isolation')),
         COALESCE((SELECT string_agg(c.table_name, ', ')
                   FROM information_schema.columns c
                   JOIN information_schema.tables tb
                     ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
                   WHERE c.table_schema = 'public' AND c.column_name = 'org_id'
                     AND tb.table_type = 'BASE TABLE'
                     AND c.table_name NOT IN ('memberships','org_invitations','user_org_selection',
                                              'platform_admins','platform_access_log')
                     AND NOT EXISTS (SELECT 1 FROM pg_policies p
                                     WHERE p.schemaname = 'public' AND p.tablename = c.table_name
                                       AND p.policyname = c.table_name || '_tenant_isolation')),
                  'every org_id table is covered')

  UNION ALL   -- control: the one publication entry that exists (016)
  SELECT 'ALL', 'publication supabase_realtime contains public.notifications (016, control)',
         EXISTS (SELECT 1 FROM pg_publication_tables pt
                 WHERE pt.pubname = 'supabase_realtime' AND pt.schemaname = 'public'
                   AND pt.tablename = 'notifications'),
         'no migration 022–039 adds a publication entry'

  -- ═══════════════════════ 046 · leads.status (step099) ═══════════════════
  UNION ALL
  SELECT '046', 'leads.status exists: text, NOT NULL, default ''active''',
         EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'status'
                   AND data_type = 'text' AND is_nullable = 'NO'
                   AND column_default LIKE '%active%'),
         'absent = run 046_leads_status.sql (the Leads page, search and the Dashboard read this column)'

  UNION ALL
  SELECT '046', 'leads_status_check allows exactly active, paused, onboarded, unlikely, lost',
         EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = to_regclass('public.leads') AND conname = 'leads_status_check' AND contype = 'c'
                   AND pg_get_constraintdef(oid) LIKE '%active%' AND pg_get_constraintdef(oid) LIKE '%paused%'
                   AND pg_get_constraintdef(oid) LIKE '%onboarded%' AND pg_get_constraintdef(oid) LIKE '%unlikely%'
                   AND pg_get_constraintdef(oid) LIKE '%lost%'),
         'absent = run 046; without it a bad status string could be stored'

  UNION ALL
  SELECT '046', 'index leads_org_status_idx exists on (org_id, status)',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'leads'
                 AND indexname = 'leads_org_status_idx'),
         'absent = run 046 (only slows the Status filter and the counts)'

  UNION ALL
  SELECT '046', 'no lead has a status outside the five keys',
         CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                           WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'status')
              THEN NOT EXISTS (SELECT 1 FROM public.leads
                               WHERE status NOT IN ('active','paused','onboarded','unlikely','lost'))
              ELSE false END,
         'the CHECK makes this impossible once 046 has run'

  -- ═══════════════════════ 047–049 · step106 ═══════════════════
  UNION ALL
  SELECT '047', 'trigger prospect_comments_a_org_from_prospect exists on prospect_comments',
         EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('public.prospect_comments')
                 AND tgname = 'prospect_comments_a_org_from_prospect' AND NOT tgisinternal),
         'absent = run 047 (a comment takes its company from its prospect)'

  UNION ALL
  SELECT '048', 'no prospect comment sits in a different company than its prospect',
         CASE WHEN to_regclass('public.prospect_comments') IS NULL OR to_regclass('public.prospects') IS NULL THEN false
              ELSE NOT EXISTS (SELECT 1 FROM public.prospect_comments c JOIN public.prospects p ON p.id = c.prospect_id
                               WHERE c.org_id IS DISTINCT FROM p.org_id) END,
         'FAIL = run supabase/verification/106_prospect_comment_orgs.sql, then (if it flags rows) 048_repair_prospect_comment_org.sql'

  UNION ALL
  SELECT '049', 'org_invitations has full_name, token_hash, revoked_at',
         (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'org_invitations'
            AND column_name IN ('full_name','token_hash','revoked_at')) = 3,
         'absent = run 049_invites_and_password_flag.sql (invite links need these)'

  UNION ALL
  SELECT '049', 'trigger org_invitations_client_guard exists (only an Admin can invite an Admin from a browser)',
         EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('public.org_invitations')
                 AND tgname = 'org_invitations_client_guard' AND NOT tgisinternal),
         'absent = run 049 (audit A-06 stays open for browser writes)'

  UNION ALL
  SELECT '049', 'user_password_flags exists, RLS on, and browsers cannot write it',
         to_regclass('public.user_password_flags') IS NOT NULL
         AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.user_password_flags')), false)
         AND NOT has_table_privilege('authenticated', 'public.user_password_flags', 'INSERT')
         AND NOT has_table_privilege('authenticated', 'public.user_password_flags', 'UPDATE')
         AND NOT has_table_privilege('authenticated', 'public.user_password_flags', 'DELETE'),
         'absent or writable = run 049; a writable flag could be cleared from the browser'

  UNION ALL
  SELECT '049', 'user_admin_log exists with RLS on',
         to_regclass('public.user_admin_log') IS NOT NULL
         AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.user_admin_log')), false),
         'absent = run 049'

  UNION ALL
  SELECT '049', 'invite functions are NOT executable by a browser role',
         to_regprocedure('public.invite_claim(text)') IS NOT NULL
         AND NOT has_function_privilege('authenticated', 'public.invite_claim(text)', 'EXECUTE')
         AND NOT has_function_privilege('anon', 'public.invite_claim(text)', 'EXECUTE')
         AND NOT has_function_privilege('authenticated', 'public.account_create_finish(uuid,uuid,text,text,uuid)', 'EXECUTE'),
         'FAIL = a browser could claim an invite or create a membership: re-run 049'

  -- ═══════════════════════ 050 · step109 ═══════════════════
  UNION ALL
  SELECT '050', 'client_commercial_terms + history exist with RLS on',
         to_regclass('public.client_commercial_terms') IS NOT NULL AND to_regclass('public.client_commercial_terms_history') IS NOT NULL
         AND (SELECT bool_and(c.relrowsecurity) FROM pg_class c
              WHERE c.oid IN (to_regclass('public.client_commercial_terms'), to_regclass('public.client_commercial_terms_history'))),
         'absent = run 050_client_commercial_terms.sql (Convert to client and Commercial terms need it)'

  UNION ALL
  SELECT '050', 'both terms tables have a RESTRICTIVE tenant-isolation policy',
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'
            AND tablename IN ('client_commercial_terms','client_commercial_terms_history')
            AND permissive = 'RESTRICTIVE' AND policyname LIKE '%tenant_isolation') = 2,
         'FAIL = tenant isolation missing on a terms table: re-run 050'

  UNION ALL
  SELECT '050', 'terms history is append-only (no UPDATE or DELETE policy)',
         to_regclass('public.client_commercial_terms_history') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                         AND tablename = 'client_commercial_terms_history' AND cmd IN ('UPDATE','DELETE','ALL') AND permissive = 'PERMISSIVE'),
         'FAIL = history can be edited or deleted'

  UNION ALL
  SELECT '050', 'no open write policy on the terms tables (writes go through can_write_client)',
         to_regclass('public.client_commercial_terms') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                         AND tablename IN ('client_commercial_terms','client_commercial_terms_history')
                         AND cmd IN ('INSERT','UPDATE','DELETE') AND permissive = 'PERMISSIVE'
                         AND (COALESCE(qual,'') || COALESCE(with_check,'')) NOT LIKE '%can_%_client%'),
         'FAIL = a write policy does not use the clients role rule'

  UNION ALL
  SELECT '050', 'only one ACTIVE terms row per client (partial unique index)',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'client_terms_one_active_idx'),
         'absent = run 050'

  UNION ALL
  SELECT '050', 'terms check constraints exist (percent ranges, months, tiers)',
         (SELECT count(*) FROM pg_constraint WHERE conrelid = to_regclass('public.client_commercial_terms') AND contype = 'c') >= 8,
         'fewer than 8 CHECKs = run 050'

  UNION ALL
  SELECT '050', 'RPCs exist, are SECURITY INVOKER; anon/PUBLIC cannot run any 050 function; authenticated can run the three public RPCs',
         -- all nine functions exist
         (SELECT count(*) FROM unnest(ARRAY[
            'public.convert_lead_to_client(uuid,jsonb,jsonb,jsonb,text,boolean)','public.save_client_terms(uuid,jsonb,jsonb)',
            'public.apply_price_increase(uuid)','public._write_client_terms(uuid,jsonb,jsonb,text)',
            'public.terms_pick_price(jsonb,integer)','public.terms_tiers_valid(jsonb)','public.client_terms_set_updated_at()',
            'public.can_write_client(uuid)','public.can_delete_client(uuid)']) f WHERE to_regprocedure(f) IS NOT NULL) = 9
         -- the four RPCs are not SECURITY DEFINER (they run under the caller's RLS)
         AND NOT COALESCE((SELECT bool_or(p.prosecdef) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                  WHERE n.nspname = 'public' AND p.proname IN ('convert_lead_to_client','save_client_terms','apply_price_increase','_write_client_terms')), false)
         -- anon and PUBLIC can execute none of the nine
         AND NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                  WHERE n.nspname = 'public'
                    AND p.proname IN ('convert_lead_to_client','save_client_terms','apply_price_increase','_write_client_terms',
                                      'terms_pick_price','terms_tiers_valid','client_terms_set_updated_at','can_write_client','can_delete_client')
                    AND (has_function_privilege('anon', p.oid, 'EXECUTE')
                         OR EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                                    WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')))
         -- authenticated can run the three public RPCs
         AND COALESCE(has_function_privilege('authenticated', to_regprocedure('public.convert_lead_to_client(uuid,jsonb,jsonb,jsonb,text,boolean)'), 'EXECUTE'), false)
         AND COALESCE(has_function_privilege('authenticated', to_regprocedure('public.save_client_terms(uuid,jsonb,jsonb)'), 'EXECUTE'), false)
         AND COALESCE(has_function_privilege('authenticated', to_regprocedure('public.apply_price_increase(uuid)'), 'EXECUTE'), false),
         'FAIL = a function is missing, SECURITY DEFINER, runnable by anon/PUBLIC, or the three RPCs are not granted to authenticated: re-run 050 (section 7c)'

  UNION ALL
  SELECT '050', 'no lead has more than one client (clients_one_per_lead_idx)',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'clients_one_per_lead_idx'),
         'absent = some leads already have two clients; clean them up, then re-run 050'

  UNION ALL
  SELECT '051', 'leads.converted_client_id and converted_at columns exist',
         (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leads'
            AND column_name IN ('converted_client_id','converted_at')) = 2,
         'absent = run 051'

  UNION ALL
  SELECT '051', 'leads.converted_client_id is a FK to clients with ON DELETE SET NULL',
         EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass('public.leads') AND contype = 'f'
                   AND confrelid = to_regclass('public.clients') AND confdeltype = 'n'
                   AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = to_regclass('public.leads') AND attname = 'converted_client_id')]),
         'absent or wrong delete rule = run 051'

  UNION ALL
  SELECT '051', 'index on leads (org_id, converted_client_id) exists',
         EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'leads' AND indexname = 'leads_org_converted_idx'),
         'absent = run 051'

  UNION ALL
  SELECT '051', 'no lead has a client while converted_client_id is null',
         CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'converted_client_id')
              THEN NOT EXISTS (SELECT 1 FROM public.clients c JOIN public.leads l ON l.id = c.lead_id WHERE l.converted_client_id IS NULL)
              ELSE false END,
         'FAIL = converted leads still showing in Leads: run 051 (its backfill) '

  UNION ALL
  SELECT '051', 'client delete returns the lead (trigger) and 051 functions are not open to anon/PUBLIC',
         EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('public.clients') AND tgname = 'clients_return_lead_trg' AND NOT tgisinternal)
         AND to_regprocedure('public.clients_return_lead()') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                  WHERE n.nspname = 'public' AND p.proname IN ('clients_return_lead','convert_lead_to_client')
                    AND (has_function_privilege('anon', p.oid, 'EXECUTE')
                         OR EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                                    WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE')))
         AND NOT COALESCE((SELECT bool_or(p.prosecdef) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                  WHERE n.nspname = 'public' AND p.proname IN ('clients_return_lead','convert_lead_to_client')), false),
         'FAIL = trigger missing, or a function is SECURITY DEFINER / runnable by anon or PUBLIC: re-run 051'


  -- ═══════════════════════ 052 · step114 ═══════════════════

  UNION ALL
  SELECT '052', format('leads.%s exists', c),
         EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name=c),
         'absent = run 052_lead_client_extensions.sql'
  FROM (VALUES ('industry'),('address'),('pricing_mode'),('rate_per_employee'),('billing_start_offset_months'),('proposal_sent_date'),('proposal_version'),('assigned_manager_user_id'),('assigned_manager_name'),('lost_reason'),('lost_reason_note')) v(c)

  UNION ALL
  SELECT '052', format('clients.%s exists', c),
         EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='clients' AND column_name=c),
         'absent = run 052_lead_client_extensions.sql'
  FROM (VALUES ('industry'),('address'),('assigned_manager_user_id'),('assigned_manager_name'),('subdomain'),('contract_start_date'),('contract_end_date'),('term_months')) v(c)

  UNION ALL
  SELECT '052', format('client_commercial_terms.%s exists', c),
         EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='client_commercial_terms' AND column_name=c),
         'absent = run 052_lead_client_extensions.sql'
  FROM (VALUES ('pricing_mode'),('rate_per_employee'),('employee_cap'),('overage_revises_price'),('otc_waived'),('otc_plan'),('billing_timing'),('billing_start_offset_months'),('price_step_repeat'),('price_step_every_months'),('price_step_to_be_agreed'),('renewal_mode'),('vat_software_percent'),('managed_support_enabled'),('managed_support_fee'),('managed_support_basis'),('vat_managed_percent'),('ites_exempt'),('notice_termination_days'),('notice_breach_days'),('extras')) v(c)

  UNION ALL
  SELECT '052', format('%s exists with RLS on', t),
         COALESCE((SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = to_regclass('public.' || t)), false),
         'absent = run 052_lead_client_extensions.sql'
  FROM (VALUES ('client_contacts'),('client_commitments'),('client_documents')) v(t)

  UNION ALL
  SELECT '052', format('RESTRICTIVE policy %s_tenant_isolation on %s', t, t),
         EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=t
                 AND p.policyname = t || '_tenant_isolation' AND p.permissive='RESTRICTIVE'
                 AND p.qual LIKE '%current_org_id%' AND p.qual LIKE '%is_org_member%'),
         'FAIL = tenant isolation missing: re-run 052'
  FROM (VALUES ('client_contacts'),('client_commitments'),('client_documents')) v(t)

  UNION ALL
  SELECT '052', format('%s has PERMISSIVE select/insert/update/delete policies', t),
         (SELECT count(DISTINCT p.cmd) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=t
            AND p.permissive='PERMISSIVE' AND p.cmd IN ('SELECT','INSERT','UPDATE','DELETE')) = 4,
         'FAIL = a CRUD policy is missing: re-run 052'
  FROM (VALUES ('client_contacts'),('client_commitments'),('client_documents')) v(t)

  UNION ALL
  SELECT '052', format('%s is NOT listed in tenant_isolation_excluded()', t),
         NOT (t = ANY (public.tenant_isolation_excluded())),
         'FAIL = table wrongly excluded from the tenant isolation audit'
  FROM (VALUES ('client_contacts'),('client_commitments'),('client_documents')) v(t)

  UNION ALL
  SELECT '052', format('constraint %s on %s', c, t),
         EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conname=c AND k.conrelid = to_regclass('public.' || t)),
         'absent = run 052_lead_client_extensions.sql'
  FROM (VALUES ('leads','leads_pricing_mode_chk'),('leads','leads_rate_per_employee_chk'),('leads','leads_billing_offset_chk'),('leads','leads_lost_reason_chk'),('leads','leads_one_manager_chk'),('clients','clients_term_months_chk'),('clients','clients_one_manager_chk'),('clients','clients_contract_dates_chk'),('client_commercial_terms','client_terms_tiers_chk'),('client_commercial_terms','client_terms_pricing_mode_chk'),('client_commercial_terms','client_terms_rate_chk'),('client_commercial_terms','client_terms_cap_chk'),('client_commercial_terms','client_terms_otc_plan_chk'),('client_commercial_terms','client_terms_timing_chk'),('client_commercial_terms','client_terms_offset_chk'),('client_commercial_terms','client_terms_step_every_chk'),('client_commercial_terms','client_terms_renewal_chk'),('client_commercial_terms','client_terms_vat_chk'),('client_commercial_terms','client_terms_managed_chk'),('client_commercial_terms','client_terms_managed_fee_chk'),('client_commercial_terms','client_terms_notice_chk'),('client_commercial_terms','client_terms_extras_chk')) v(t, c)

  UNION ALL
  SELECT '052', format('%s() is SECURITY INVOKER', fn),
         COALESCE((SELECT NOT p.prosecdef FROM pg_proc p WHERE p.oid=(SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1)), false),
         'FAIL = function missing or SECURITY DEFINER: re-run 052'
  FROM (VALUES ('create_client_with_terms'),('convert_lead_to_client'),('_insert_client'),('_insert_client_children'),('_write_client_terms'),('apply_price_increase'),('terms_otc_plan_valid'),('terms_resolve_price')) v(fn)

  UNION ALL
  SELECT '052', format('%s(): PUBLIC and anon cannot execute', fn),
         (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid=(SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) AND a.grantee=0 AND a.privilege_type='EXECUTE') AND NOT has_function_privilege('anon', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE'),
         'FAIL = anon/PUBLIC can execute: re-run the REVOKE lines in 052'
  FROM (VALUES ('create_client_with_terms'),('convert_lead_to_client'),('_insert_client'),('_insert_client_children'),('_write_client_terms'),('apply_price_increase'),('terms_otc_plan_valid'),('terms_resolve_price')) v(fn)

  UNION ALL
  SELECT '052', format('%s(): authenticated can execute', fn),
         (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) IS NOT NULL AND has_function_privilege('authenticated', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE'),
         'FAIL = authenticated cannot execute: re-run the GRANT lines in 052'
  FROM (VALUES ('create_client_with_terms'),('convert_lead_to_client'),('_insert_client'),('_insert_client_children'),('_write_client_terms'),('apply_price_increase'),('terms_otc_plan_valid'),('terms_resolve_price')) v(fn)

  UNION ALL
  SELECT '052', format('trigger function %s(): PUBLIC, anon, authenticated cannot execute', fn),
         (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid=(SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) AND a.grantee=0 AND a.privilege_type='EXECUTE') AND NOT has_function_privilege('anon', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE') AND NOT has_function_privilege('authenticated', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE'),
         'FAIL = trigger function is callable: re-run the REVOKE lines in 052'
  FROM (VALUES ('clients_set_updated_at'),('org_invitations_client_guard'),('client_children_set_updated_at'),('client_commitments_sync_task')) v(fn)

  UNION ALL
  SELECT '052', 'client_commitments_sync_task_trg trigger exists on client_commitments',
         EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgname='client_commitments_sync_task_trg'
                 AND t.tgrelid = to_regclass('public.client_commitments') AND NOT t.tgisinternal),
         'absent = run 052_lead_client_extensions.sql'

  UNION ALL
  SELECT '050', format('%s(uuid): anon and PUBLIC cannot execute', fn),
         (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid=(SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) AND a.grantee=0 AND a.privilege_type='EXECUTE') AND NOT has_function_privilege('anon', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE'),
         'FAIL = re-run the REVOKE lines in 050 section 7c'
  FROM (VALUES ('can_write_client'),('can_delete_client')) v(fn)

  UNION ALL
  SELECT '050', format('%s(uuid): authenticated can execute', fn),
         (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1) IS NOT NULL AND has_function_privilege('authenticated', (SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn ORDER BY p.oid DESC LIMIT 1), 'EXECUTE'),
         'FAIL = re-run the GRANT lines in 050 section 7c'
  FROM (VALUES ('can_write_client'),('can_delete_client')) v(fn)

  UNION ALL
  SELECT 'ALL', 'every auth user has an active membership',
         d.users_no_membership = 0,
         'users without one = ' || COALESCE(d.users_no_membership::text, 'n/a')
  FROM d
  UNION ALL
  SELECT 'ALL', 'every profile has an active membership (022_verify check 2)',
         d.profiles_no_membership = 0,
         'profiles without one = ' || COALESCE(d.profiles_no_membership::text, 'n/a')
  FROM d
),

-- ═══════════════════════════════════════════════════════════════════════════
-- INFO rows: things to read with your eyes. Never counted as PASS or FAIL.
infos(mig, what, detail) AS (
  SELECT 'ALL', 'users WITHOUT a membership (up to 25; empty CRM until invited)',
         COALESCE(d.users_no_membership_list, 'n/a') FROM d
  UNION ALL
  SELECT 'ALL', 'organisations and active members', COALESCE(d.org_summary, 'n/a') FROM d
  UNION ALL
  SELECT 'ALL', 'users holding MORE THAN ONE membership (switcher / hook become load-bearing)',
         COALESCE(d.multi_org_users::text, 'n/a') FROM d
  UNION ALL
  SELECT 'ALL', 'tables currently in publication supabase_realtime',
         COALESCE((SELECT string_agg(pt.schemaname || '.' || pt.tablename, ', ' ORDER BY pt.tablename)
                   FROM pg_publication_tables pt WHERE pt.pubname = 'supabase_realtime'),
                  '(none)')
  UNION ALL
  SELECT '022', 'ACCESS-TOKEN HOOK TOGGLE — NOT CHECKABLE FROM SQL',
         'The function above can exist while the dashboard hook is OFF. Authentication → Hooks → '
         'Customize Access Token (JWT) Claims must point at public.custom_access_token_hook. '
         'Proof: sign out, sign in, decode the access_token at jwt.io, look for "org_id". '
         'See VERIFY-CHECKLIST-069.md section C1.'
  UNION ALL
  SELECT '049', 'STEP106 EDGE FUNCTIONS + SIGN-UP TOGGLE — NOT CHECKABLE FROM SQL',
         'Deploy create-invite, revoke-invite, accept-invite, create-user, reset-user-password and '
         'clear-must-change (see HANDOVER-FRONTEND-5.md section 41). Also turn OFF Authentication → '
         'Sign In / Providers → "Allow new users to sign up": the app no longer signs people up, so the '
         'public endpoint should be closed too.'
  UNION ALL
  SELECT '030', 'EDGE FUNCTION DEPLOY STATE — NOT CHECKABLE FROM SQL',
         'step065 edited calendar-sync, integration-disconnect, integration-list, oauth-callback, '
         'oauth-start, send-email/attachments.ts and added _shared/tenancy.ts. A git push does not '
         'deploy them. oauth-callback now upserts onConflict org_id,user_id,provider,provider_account_id '
         'and REQUIRES the 028 unique index above.'
),

res AS (
  SELECT mig, what AS "check",
         CASE WHEN COALESCE(ok, false) THEN 'PASS' ELSE 'FAIL' END AS result,
         detail
  FROM checks
  UNION ALL
  SELECT mig, what, 'INFO', detail FROM infos
  UNION ALL
  SELECT '000', 'SUMMARY — ' || count(*) || ' checks, '
                || count(*) FILTER (WHERE COALESCE(ok, false)) || ' PASS, '
                || count(*) FILTER (WHERE NOT COALESCE(ok, false)) || ' FAIL',
         CASE WHEN count(*) FILTER (WHERE NOT COALESCE(ok, false)) = 0 THEN 'PASS' ELSE 'FAIL' END,
         'Read every FAIL. INFO rows are not counted.'
  FROM checks
)
SELECT mig AS migration, "check", result, detail
FROM res
ORDER BY (mig = 'ALL'),                       -- 'ALL' group last
         mig,
         CASE result WHEN 'FAIL' THEN 0 WHEN 'PASS' THEN 1 ELSE 2 END,
         "check";
