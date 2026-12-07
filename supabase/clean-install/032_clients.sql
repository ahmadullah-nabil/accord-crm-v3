-- ═══════════════════════════════════════════════════════════════════════════
-- 032 — CLIENTS
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
--
-- RUN THIS IN THE SUPABASE SQL EDITOR. It does NOT arrive via git push.
-- Project: gopcrwrprpfcieljdyjt  ("Accord CRM (Clone)")
-- RUN AFTER: 022, 022a, 030 (it needs the 030 versions of current_org_id()).
-- Safe to re-run: every statement is IF NOT EXISTS / DROP IF EXISTS / OR REPLACE.
--
-- Existing, paying clients: which AccordHRM modules each one uses, how many
-- people they have, and what they pay per month.
--
-- ── FUNCTIONS THIS FILE DEPENDS ON ─────────────────────────────────────────
--   public.current_org_id()                  022 / 030  org of the caller's JWT
--   public.is_org_member(uuid)               022        active membership test
--   public.current_org_role()                022        caller's role IN the org
--   public.fill_org_id()                     022a       BEFORE INSERT org filler
--   public.get_visible_profile_ids(uuid)     008 / 022  caller + subordinates
-- Section 0 below checks all five (and the tables this one references) and
-- raises ONE error naming whatever is missing, before anything is created.
--
-- ── EVERY FIELD IS OPTIONAL ────────────────────────────────────────────────
-- The only NOT NULL columns are id, org_id, created_at and updated_at. A client
-- can be saved with every other field blank, and a blank is NULL — never ''.
-- That matters for the typed columns: an empty string written to a UUID, DATE
-- or NUMERIC column is a Postgres error (the earlier related_id empty-string bug), so the
-- app converts blanks to NULL and the schema has no DEFAULT '' anywhere.
--
-- ── STORED INPUTS, NEVER THE RESULT ────────────────────────────────────────
-- There is deliberately no monthly_amount column. The amount is computed in one
-- place (src/lib/clientPricing.js) from the pricing inputs below, so the list,
-- the record, the summary and the CSV cannot disagree, and changing a rate
-- cannot leave a stale stored figure behind.
--
--   per_employee : monthly = rate_per_employee × headcount
--   fixed        : monthly = fixed_fee   (employees_covered is informational)
--   monthly_override, when set, wins over both.
--
-- Relation to leads.mmc (031): a lead's mmc is one monthly figure, which is the
-- 'fixed' model. Converting a lead copies mmc → fixed_fee and otc → otc.
--
-- ── FREE-TEXT STATUS FIELDS ────────────────────────────────────────────────
-- client_group, status, payment_status, visit and signing_ceremony are TEXT with
-- no CHECK, on purpose: the lists are suggestions in the app and must stay
-- extensible without a migration. pricing_model IS constrained, because the
-- calculation branches on it.
--
-- ── TENANCY ────────────────────────────────────────────────────────────────
-- 028 derives its table list at the moment it runs, and must NEVER be re-run
-- after 030 (it would isolate user_org_selection and deadlock org switching).
-- So this file adds its own org_id, index, RESTRICTIVE isolation policy and
-- fill_org_id trigger, the way 026 did for attachments.
-- ═══════════════════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────────────────
-- SECTION 0: Pre-check — fail early, with a clear message
-- ───────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regprocedure('public.current_org_id()')               IS NULL THEN missing := array_append(missing, 'function current_org_id() (022/030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)')            IS NULL THEN missing := array_append(missing, 'function is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')             IS NULL THEN missing := array_append(missing, 'function current_org_role() (022)'); END IF;
  IF to_regprocedure('public.fill_org_id()')                  IS NULL THEN missing := array_append(missing, 'function fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.get_visible_profile_ids(uuid)')  IS NULL THEN missing := array_append(missing, 'function get_visible_profile_ids(uuid) (008/022)'); END IF;

  IF to_regclass('public.organizations')  IS NULL THEN missing := array_append(missing, 'table organizations (022)'); END IF;
  IF to_regclass('public.memberships')    IS NULL THEN missing := array_append(missing, 'table memberships (022)'); END IF;
  IF to_regclass('public.profiles')       IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.contacts')       IS NULL THEN missing := array_append(missing, 'table contacts (002)'); END IF;
  IF to_regclass('public.opportunities')  IS NULL THEN missing := array_append(missing, 'table opportunities (010)'); END IF;
  IF to_regclass('public.leads')          IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;

  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION
      '032 cannot run: missing prerequisite(s): %. Run the earlier migrations first (022, 022a, 030 in particular). Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;

  -- current_org_id() must be the 030 version, or a switched org would be
  -- ignored by the isolation policy below.
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'current_org_id'
                   AND p.prosrc LIKE '%resolve_acting_org%') THEN
    RAISE EXCEPTION
      '032 cannot run: current_org_id() is not the 030 version (no resolve_acting_org). Run 030 first. Nothing was changed.';
  END IF;

  RAISE NOTICE '032: prerequisites present.';
END $$;


-- ───────────────────────────────────────────────────────────────────────────
-- SECTION 1: Table
-- ───────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.clients (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            UUID        NOT NULL DEFAULT public.current_org_id()
                                REFERENCES public.organizations(id) ON DELETE RESTRICT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Identity and standing -------------------------------------------------
  name              TEXT,
  client_group      TEXT,          -- suggestions: Accord Direct, ACE
  status            TEXT,          -- suggestions: Active, Paused, Closed, Lost
  payment_status    TEXT,          -- suggestions: Regular, Due, No payment yet
  assignee          TEXT,          -- team lead / account owner, a member NAME
                                   -- (same convention as leads.assignee)

  -- What they use and how big they are ------------------------------------
  modules           TEXT[],        -- canonical list in src/lib/modules.js; free
                                   -- text allowed, so no CHECK (as 031)
  headcount         INTEGER        CHECK (headcount IS NULL OR headcount >= 0),

  -- Onboarding ------------------------------------------------------------
  visit             TEXT,          -- e.g. 'Done' or blank in the source data
  signing_ceremony  TEXT,          -- e.g. 'Done' or blank
  signing_date      DATE,
  registered_pf     BOOLEAN,       -- NULL = unknown, not "no"
  registered_gf     BOOLEAN,
  uses_fund_mgmt    BOOLEAN,       -- using AccordHRM for Fund Management

  -- Pricing INPUTS (the monthly amount is computed, never stored) ----------
  pricing_model     TEXT           CHECK (pricing_model IS NULL
                                          OR pricing_model IN ('per_employee','fixed')),
  rate_per_employee NUMERIC        CHECK (rate_per_employee IS NULL OR rate_per_employee >= 0),
  fixed_fee         NUMERIC        CHECK (fixed_fee         IS NULL OR fixed_fee         >= 0),
  employees_covered INTEGER        CHECK (employees_covered IS NULL OR employees_covered >= 0),
  monthly_override  NUMERIC        CHECK (monthly_override  IS NULL OR monthly_override  >= 0),
  otc               NUMERIC        CHECK (otc               IS NULL OR otc               >= 0),
  currency          TEXT           DEFAULT 'BDT',

  -- Links. All optional, all ON DELETE SET NULL: deleting a contact or lead
  -- must not delete a paying client.
  contact_id        UUID           REFERENCES public.contacts(id)      ON DELETE SET NULL,
  opportunity_id    UUID           REFERENCES public.opportunities(id) ON DELETE SET NULL,
  lead_id           UUID           REFERENCES public.leads(id)         ON DELETE SET NULL,

  notes             TEXT,

  -- Ownership — same TEXT convention as leads / opportunities (file 007) ----
  created_by        TEXT,
  owner_id          TEXT           -- auth.users UUID as TEXT
);

-- org_id LEADS every composite index (see 022: a shared-schema tenant model is
-- fast only if the planner can drop other tenants' rows first).
CREATE INDEX IF NOT EXISTS clients_org_idx         ON public.clients (org_id);
CREATE INDEX IF NOT EXISTS clients_org_status_idx  ON public.clients (org_id, status);
CREATE INDEX IF NOT EXISTS clients_org_group_idx   ON public.clients (org_id, client_group);
CREATE INDEX IF NOT EXISTS clients_modules_gin_idx ON public.clients USING GIN (modules);


-- updated_at maintained by the database, so a write from anywhere (the app, an
-- import, the SQL editor) keeps it honest.
CREATE OR REPLACE FUNCTION public.clients_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clients_updated_at ON public.clients;
CREATE TRIGGER clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_set_updated_at();


-- ───────────────────────────────────────────────────────────────────────────
-- SECTION 2: Row Level Security
-- ───────────────────────────────────────────────────────────────────────────
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- ── 2a. Tenant isolation — RESTRICTIVE, ANDed with every policy below ──────
-- Identical shape to 023's <table>_tenant_isolation. Named to the same
-- convention so 029's verify_tenant_isolation() and the 069 script find it.
DROP POLICY IF EXISTS clients_tenant_isolation ON public.clients;
CREATE POLICY clients_tenant_isolation
  ON public.clients
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

-- ── 2b. Service-role inserts ───────────────────────────────────────────────
-- Same trap as 022a: with no JWT, DEFAULT current_org_id() is NULL. The app
-- writes clients only through PostgREST today, but the trigger costs nothing
-- and means a future Edge Function cannot silently break on NOT NULL.
DROP TRIGGER IF EXISTS clients_fill_org ON public.clients;
CREATE TRIGGER clients_fill_org
  BEFORE INSERT ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('owner_id');

-- ── 2c. Permissive policies — what each ROLE may do ────────────────────────
-- None of these relies on auth.role() = 'authenticated' alone. They mirror
-- lib/permissions.js: Admin/AGM everything; an owner their own records; a
-- Manager their subordinates'.
--
-- owner_id is TEXT and is NEVER cast to uuid here. A blank or malformed owner_id
-- (legacy rows, an import that stamped nothing) must make a policy return
-- false, not raise "invalid input syntax for type uuid" and break every query
-- on the table. The comparison is therefore text = text, and the hierarchy
-- lookup is turned into text on the OTHER side: profile_id::text.

DROP POLICY IF EXISTS "Clients SELECT — org members" ON public.clients;
CREATE POLICY "Clients SELECT — org members"
  ON public.clients FOR SELECT
  USING (
    org_id = public.current_org_id()
    AND public.is_org_member(org_id)
  );

DROP POLICY IF EXISTS "Clients INSERT — owner or manager" ON public.clients;
CREATE POLICY "Clients INSERT — owner or manager"
  ON public.clients FOR INSERT
  WITH CHECK (
    org_id = public.current_org_id()
    AND public.is_org_member(org_id)
    AND (
      public.current_org_role() IN ('Admin', 'AGM', 'Manager')
      OR owner_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "Clients UPDATE — role-scoped" ON public.clients;
CREATE POLICY "Clients UPDATE — role-scoped"
  ON public.clients FOR UPDATE
  USING (
    org_id = public.current_org_id()
    AND public.is_org_member(org_id)
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR owner_id = auth.uid()::text
      OR assignee = (SELECT p.name FROM public.profiles p WHERE p.id = auth.uid())
      OR (
        public.current_org_role() = 'Manager'
        AND (
          owner_id IN (SELECT v.profile_id::text
                       FROM public.get_visible_profile_ids(auth.uid()) v)
          OR assignee IN (SELECT p.name
                          FROM public.profiles p
                          WHERE p.id IN (SELECT v.profile_id
                                         FROM public.get_visible_profile_ids(auth.uid()) v))
        )
      )
    )
  )
  WITH CHECK (
    org_id = public.current_org_id()
    AND public.is_org_member(org_id)
  );

DROP POLICY IF EXISTS "Clients DELETE — admin or owner" ON public.clients;
CREATE POLICY "Clients DELETE — admin or owner"
  ON public.clients FOR DELETE
  USING (
    org_id = public.current_org_id()
    AND public.is_org_member(org_id)
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR owner_id = auth.uid()::text
    )
  );


-- ───────────────────────────────────────────────────────────────────────────
-- SECTION 3: Verify (read-only)
-- ───────────────────────────────────────────────────────────────────────────
-- Expect: 5 policies (1 RESTRICTIVE ALL + 4 PERMISSIVE), 1 fill trigger.
SELECT policyname, permissive, cmd
FROM   pg_policies
WHERE  schemaname = 'public' AND tablename = 'clients'
ORDER  BY permissive DESC, cmd, policyname;

-- Expect 0: no policy may reference auth.role(), and none may cast to uuid.
SELECT count(*) AS risky_policies
FROM   pg_policies
WHERE  schemaname = 'public' AND tablename = 'clients'
  AND (COALESCE(qual, '') || COALESCE(with_check, '')) ~* '(auth\.role\(\)|::uuid)';

-- Expect only: id, org_id, created_at, updated_at.
SELECT column_name AS not_null_column
FROM   information_schema.columns
WHERE  table_schema = 'public' AND table_name = 'clients' AND is_nullable = 'NO'
ORDER  BY ordinal_position;
