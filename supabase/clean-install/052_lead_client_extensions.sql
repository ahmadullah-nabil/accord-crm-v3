-- ═══════════════════════════════════════════════════════════════════════════
-- 052 — LEAD / CLIENT EXTENSIONS, COMMERCIAL TERMS V2, CLIENT CHILD TABLES  (step114)
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
-- Run once in Supabase → SQL Editor, after 051. Idempotent and transactional.
-- Does NOT change any existing RLS policy, role rule or custom_access_token_hook.
-- Never drops a column or table: old columns stay, the UI simply stops using them.
-- Migrations 042–045 are untouched.
--
-- ADDS
--   leads    : industry, address, pricing_mode, rate_per_employee, billing_start_offset_months,
--              proposal_sent_date, proposal_version, assigned_manager_user_id (→ profiles),
--              assigned_manager_name, lost_reason, lost_reason_note
--   clients  : industry, address, assigned_manager_user_id, assigned_manager_name, subdomain,
--              contract_start_date, contract_end_date, term_months
--   client_commercial_terms : pricing mode / rate / cap, one-time plan, billing timing + offset,
--              price-step rules, renewal mode, VAT + managed support, notice days, extras
--   client_contacts, client_commitments, client_documents   (RLS, tenant isolation, triggers)
--   commitments keep ONE open reminder task each (trigger)
--   _write_client_terms / convert_lead_to_client extended; create_client_with_terms (new)
--
-- DELIBERATE LIMIT — "Other" manager: a manager typed as free text (outside the CRM)
-- is stored in assigned_manager_name ONLY. The legacy `assignee` column (which the
-- existing RLS policies read) is then empty, so visibility falls back to owner_id.
-- Backfill matches assignee to profile names (case-insensitive, trimmed) then owner_id;
-- an assignee matching more than one profile is left NULL and counted.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Pre-check ───────────────────────────────────────────────────────────
DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.leads')       IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.clients')     IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF to_regclass('public.profiles')    IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.memberships') IS NULL THEN missing := array_append(missing, 'table memberships (022)'); END IF;
  IF to_regclass('public.attachments') IS NULL THEN missing := array_append(missing, 'table attachments (026)'); END IF;
  IF to_regclass('public.tasks')       IS NULL THEN missing := array_append(missing, 'table tasks (004)'); END IF;
  IF to_regclass('public.client_commercial_terms') IS NULL THEN missing := array_append(missing, 'table client_commercial_terms (050)'); END IF;
  IF to_regclass('public.leads_converted_client_id_fkey') IS NULL
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='converted_client_id')
  THEN missing := array_append(missing, 'leads.converted_client_id (051)'); END IF;
  IF to_regprocedure('public.can_write_client(uuid)')  IS NULL THEN missing := array_append(missing, 'can_write_client(uuid) (050)'); END IF;
  IF to_regprocedure('public.can_delete_client(uuid)') IS NULL THEN missing := array_append(missing, 'can_delete_client(uuid) (050)'); END IF;
  IF to_regprocedure('public.fill_org_id()')           IS NULL THEN missing := array_append(missing, 'fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.current_org_id()')        IS NULL THEN missing := array_append(missing, 'current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)')     IS NULL THEN missing := array_append(missing, 'is_org_member(uuid) (022)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '052 cannot run: missing prerequisite(s): %. Run the earlier migrations first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
END $$;

-- ── 2. Trigger-function privileges (Part 0b) ───────────────────────────────
-- Triggers do not need EXECUTE to fire. Nothing else about these functions changes.
REVOKE ALL ON FUNCTION public.clients_set_updated_at()        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.org_invitations_client_guard()  FROM PUBLIC, anon, authenticated;

-- ── 3. Leads columns ───────────────────────────────────────────────────────
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS industry                    TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS address                     TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS pricing_mode                TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS rate_per_employee           NUMERIC;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS billing_start_offset_months INTEGER;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS proposal_sent_date          DATE;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS proposal_version            TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS assigned_manager_user_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS assigned_manager_name       TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS lost_reason                 TEXT;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS lost_reason_note            TEXT;

ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_pricing_mode_chk;
ALTER TABLE public.leads ADD  CONSTRAINT leads_pricing_mode_chk CHECK (pricing_mode IS NULL OR pricing_mode IN ('flat_tier','per_employee'));
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_rate_per_employee_chk;
ALTER TABLE public.leads ADD  CONSTRAINT leads_rate_per_employee_chk CHECK (rate_per_employee IS NULL OR (pricing_mode = 'per_employee' AND rate_per_employee >= 0));
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_billing_offset_chk;
ALTER TABLE public.leads ADD  CONSTRAINT leads_billing_offset_chk CHECK (billing_start_offset_months IS NULL OR billing_start_offset_months >= 0);
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_lost_reason_chk;
ALTER TABLE public.leads ADD  CONSTRAINT leads_lost_reason_chk CHECK (lost_reason IS NULL OR lost_reason IN ('price','timing','competitor','no_response','other'));
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_one_manager_chk;
ALTER TABLE public.leads ADD  CONSTRAINT leads_one_manager_chk CHECK (NOT (assigned_manager_user_id IS NOT NULL AND NULLIF(btrim(assigned_manager_name), '') IS NOT NULL));

CREATE INDEX IF NOT EXISTS leads_manager_idx ON public.leads (org_id, assigned_manager_user_id);

-- ── 4. Clients columns ─────────────────────────────────────────────────────
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS industry                 TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS address                  TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS assigned_manager_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS assigned_manager_name    TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS subdomain                TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS contract_start_date      DATE;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS contract_end_date        DATE;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS term_months              INTEGER;

ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_term_months_chk;
ALTER TABLE public.clients ADD  CONSTRAINT clients_term_months_chk CHECK (term_months IS NULL OR term_months BETWEEN 1 AND 120);
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_one_manager_chk;
ALTER TABLE public.clients ADD  CONSTRAINT clients_one_manager_chk CHECK (NOT (assigned_manager_user_id IS NOT NULL AND NULLIF(btrim(assigned_manager_name), '') IS NOT NULL));
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_contract_dates_chk;
ALTER TABLE public.clients ADD  CONSTRAINT clients_contract_dates_chk CHECK (contract_start_date IS NULL OR contract_end_date IS NULL OR contract_end_date >= contract_start_date);

CREATE INDEX IF NOT EXISTS clients_manager_idx ON public.clients (org_id, assigned_manager_user_id);
CREATE INDEX IF NOT EXISTS clients_contract_end_idx ON public.clients (org_id, contract_end_date);



-- ── 5. Backfill assigned_manager_user_id (leads, then clients) ─────────────
-- assignee → profile name (case-insensitive, trimmed, member of the row's company):
-- exactly one match = set; more than one = ambiguous, left NULL, counted.
-- No name match at all → owner_id (a profile id as text, member of the row's company).
DO $$
DECLARE
  v_by_name INTEGER; v_by_owner INTEGER; v_amb INTEGER; v_left INTEGER;
BEGIN
  -- leads
  SELECT count(*) INTO v_amb FROM public.leads r
   WHERE r.assigned_manager_user_id IS NULL AND btrim(COALESCE(r.assignee, '')) <> ''
     AND (SELECT count(DISTINCT p.id) FROM public.profiles p JOIN public.memberships m ON m.user_id = p.id AND m.org_id = r.org_id
           WHERE lower(btrim(p.name)) = lower(btrim(r.assignee))) > 1;

  WITH m AS (
    SELECT r.id AS row_id, (array_agg(p.id))[1] AS pid
      FROM public.leads r
      JOIN public.profiles p ON lower(btrim(p.name)) = lower(btrim(r.assignee))
      JOIN public.memberships ms ON ms.user_id = p.id AND ms.org_id = r.org_id
     WHERE r.assigned_manager_user_id IS NULL AND btrim(COALESCE(r.assignee, '')) <> ''
     GROUP BY r.id HAVING count(DISTINCT p.id) = 1)
  UPDATE public.leads l SET assigned_manager_user_id = m.pid FROM m WHERE l.id = m.row_id;
  GET DIAGNOSTICS v_by_name = ROW_COUNT;

  UPDATE public.leads l SET assigned_manager_user_id = p.id
    FROM public.profiles p JOIN public.memberships ms ON ms.user_id = p.id
   WHERE l.assigned_manager_user_id IS NULL AND l.owner_id = p.id::text AND ms.org_id = l.org_id
     AND NOT EXISTS (SELECT 1 FROM public.profiles p2 JOIN public.memberships m2 ON m2.user_id = p2.id AND m2.org_id = l.org_id
                      WHERE btrim(COALESCE(l.assignee, '')) <> '' AND lower(btrim(p2.name)) = lower(btrim(l.assignee)));
  GET DIAGNOSTICS v_by_owner = ROW_COUNT;
  SELECT count(*) INTO v_left FROM public.leads WHERE assigned_manager_user_id IS NULL;
  RAISE NOTICE '052 leads: manager matched by assignee name = %, by owner_id = %, ambiguous (left NULL) = %, still without a manager = %',
    v_by_name, v_by_owner, v_amb, v_left;

  -- clients
  SELECT count(*) INTO v_amb FROM public.clients r
   WHERE r.assigned_manager_user_id IS NULL AND btrim(COALESCE(r.assignee, '')) <> ''
     AND (SELECT count(DISTINCT p.id) FROM public.profiles p JOIN public.memberships m ON m.user_id = p.id AND m.org_id = r.org_id
           WHERE lower(btrim(p.name)) = lower(btrim(r.assignee))) > 1;

  WITH m AS (
    SELECT r.id AS row_id, (array_agg(p.id))[1] AS pid
      FROM public.clients r
      JOIN public.profiles p ON lower(btrim(p.name)) = lower(btrim(r.assignee))
      JOIN public.memberships ms ON ms.user_id = p.id AND ms.org_id = r.org_id
     WHERE r.assigned_manager_user_id IS NULL AND btrim(COALESCE(r.assignee, '')) <> ''
     GROUP BY r.id HAVING count(DISTINCT p.id) = 1)
  UPDATE public.clients c SET assigned_manager_user_id = m.pid FROM m WHERE c.id = m.row_id;
  GET DIAGNOSTICS v_by_name = ROW_COUNT;

  UPDATE public.clients c SET assigned_manager_user_id = p.id
    FROM public.profiles p JOIN public.memberships ms ON ms.user_id = p.id
   WHERE c.assigned_manager_user_id IS NULL AND c.owner_id = p.id::text AND ms.org_id = c.org_id
     AND NOT EXISTS (SELECT 1 FROM public.profiles p2 JOIN public.memberships m2 ON m2.user_id = p2.id AND m2.org_id = c.org_id
                      WHERE btrim(COALESCE(c.assignee, '')) <> '' AND lower(btrim(p2.name)) = lower(btrim(c.assignee)));
  GET DIAGNOSTICS v_by_owner = ROW_COUNT;
  SELECT count(*) INTO v_left FROM public.clients WHERE assigned_manager_user_id IS NULL;
  RAISE NOTICE '052 clients: manager matched by assignee name = %, by owner_id = %, ambiguous (left NULL) = %, still without a manager = %',
    v_by_name, v_by_owner, v_amb, v_left;
END $$;

-- ── 6. Terms: validators and new columns ───────────────────────────────────
-- One-time plan: [{label, percent, due_date}] — percents must total exactly 100.
CREATE OR REPLACE FUNCTION public.terms_otc_plan_valid(p_plan jsonb)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
DECLARE
  el jsonb; total numeric := 0; pct numeric;
BEGIN
  IF p_plan IS NULL THEN RETURN true; END IF;
  IF jsonb_typeof(p_plan) <> 'array' OR jsonb_array_length(p_plan) = 0 THEN RETURN false; END IF;
  FOR el IN SELECT value FROM jsonb_array_elements(p_plan) LOOP
    IF jsonb_typeof(el) <> 'object' OR jsonb_typeof(el->'percent') <> 'number' THEN RETURN false; END IF;
    pct := (el->>'percent')::numeric;
    IF pct <= 0 OR pct > 100 THEN RETURN false; END IF;
    total := total + pct;
  END LOOP;
  RETURN total = 100;
END;
$$;

-- The recurring price for a terms payload: per_employee = rate x headcount (x12 for AMC,
-- which stores an ANNUAL price); flat_tier = the tier that covers the headcount.
CREATE OR REPLACE FUNCTION public.terms_resolve_price(p_terms jsonb)
RETURNS numeric
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_hc INTEGER := (p_terms->>'headcount')::integer;
  v    NUMERIC;
BEGIN
  IF COALESCE(p_terms->>'pricing_mode', 'flat_tier') = 'per_employee' THEN
    v := (p_terms->>'rate_per_employee')::numeric * v_hc;
    IF lower(COALESCE(p_terms->>'recurring_type', 'mmc')) = 'amc' THEN v := v * 12; END IF;
    RETURN round(v, 2);
  END IF;
  RETURN public.terms_pick_price(p_terms->'tiers', v_hc);
END;
$$;

ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS pricing_mode                TEXT NOT NULL DEFAULT 'flat_tier';
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS rate_per_employee           NUMERIC;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS employee_cap                INTEGER;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS overage_revises_price       BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS otc_waived                  BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS otc_plan                    JSONB;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS billing_timing              TEXT;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS billing_start_offset_months INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS price_step_repeat           BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS price_step_every_months     INTEGER;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS price_step_to_be_agreed     BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS renewal_mode                TEXT NOT NULL DEFAULT 'mutual';
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS vat_software_percent        NUMERIC NOT NULL DEFAULT 5;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS managed_support_enabled     BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS managed_support_fee         NUMERIC;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS managed_support_basis       TEXT;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS vat_managed_percent         NUMERIC NOT NULL DEFAULT 15;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS ites_exempt                 BOOLEAN;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS notice_termination_days     INTEGER;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS notice_breach_days          INTEGER;
ALTER TABLE public.client_commercial_terms ADD COLUMN IF NOT EXISTS extras                      JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Loosen ONLY the tiers check: empty tiers are allowed when pricing_mode = 'per_employee'.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'public.client_commercial_terms'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%terms_tiers_valid%' LOOP
    EXECUTE format('ALTER TABLE public.client_commercial_terms DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_tiers_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_tiers_chk
  CHECK ((pricing_mode = 'per_employee' AND jsonb_typeof(tiers) = 'array') OR public.terms_tiers_valid(tiers));

ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_pricing_mode_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_pricing_mode_chk CHECK (pricing_mode IN ('flat_tier','per_employee'));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_rate_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_rate_chk
  CHECK ((pricing_mode <> 'per_employee' OR rate_per_employee IS NOT NULL) AND (rate_per_employee IS NULL OR rate_per_employee >= 0));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_cap_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_cap_chk CHECK (employee_cap IS NULL OR employee_cap > 0);
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_otc_plan_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_otc_plan_chk CHECK (public.terms_otc_plan_valid(otc_plan));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_timing_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_timing_chk CHECK (billing_timing IS NULL OR billing_timing IN ('advance','arrears'));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_offset_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_offset_chk CHECK (billing_start_offset_months >= 0);
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_step_every_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_step_every_chk CHECK (price_step_every_months IS NULL OR price_step_every_months > 0);
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_renewal_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_renewal_chk CHECK (renewal_mode IN ('auto','mutual'));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_vat_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_vat_chk
  CHECK (vat_software_percent BETWEEN 0 AND 100 AND vat_managed_percent BETWEEN 0 AND 100);
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_managed_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_managed_chk
  CHECK (managed_support_basis IS NULL OR managed_support_basis IN ('monthly','annual'))
  NOT VALID;
ALTER TABLE public.client_commercial_terms VALIDATE CONSTRAINT client_terms_managed_chk;
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_managed_fee_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_managed_fee_chk
  CHECK (NOT managed_support_enabled OR (managed_support_fee IS NOT NULL AND managed_support_fee >= 0 AND managed_support_basis IS NOT NULL));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_notice_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_notice_chk
  CHECK ((notice_termination_days IS NULL OR notice_termination_days >= 0) AND (notice_breach_days IS NULL OR notice_breach_days >= 0));
ALTER TABLE public.client_commercial_terms DROP CONSTRAINT IF EXISTS client_terms_extras_chk;
ALTER TABLE public.client_commercial_terms ADD CONSTRAINT client_terms_extras_chk CHECK (jsonb_typeof(extras) = 'array');

-- ── 7. Child tables: contacts, commitments, documents ──────────────────────
CREATE TABLE IF NOT EXISTS public.client_contacts (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id   UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL CHECK (btrim(name) <> ''),
  role        TEXT        NOT NULL DEFAULT 'primary' CHECK (role IN ('primary','billing','hr','decision_maker','technical','other')),
  designation TEXT,
  phone       TEXT,
  email       TEXT,
  note        TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_contacts_client_idx ON public.client_contacts (client_id);
CREATE INDEX IF NOT EXISTS client_contacts_org_idx    ON public.client_contacts (org_id);

CREATE TABLE IF NOT EXISTS public.client_commitments (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id   UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  text        TEXT        NOT NULL CHECK (btrim(text) <> ''),
  due_date    DATE,
  status      TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','waived')),
  note        TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_commitments_client_idx ON public.client_commitments (client_id);
CREATE INDEX IF NOT EXISTS client_commitments_org_idx    ON public.client_commitments (org_id);

-- Files live in the EXISTING private `attachments` bucket (026, 25 MB); this row only
-- links one attachment to a client. No new bucket, no new storage policy.
CREATE TABLE IF NOT EXISTS public.client_documents (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id     UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  attachment_id UUID        NOT NULL REFERENCES public.attachments(id) ON DELETE CASCADE,
  doc_type      TEXT        NOT NULL DEFAULT 'other' CHECK (doc_type IN ('agreement','proposal','amendment','other')),
  version_label TEXT,
  doc_date      DATE,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_documents_client_idx ON public.client_documents (client_id);
CREATE INDEX IF NOT EXISTS client_documents_org_idx    ON public.client_documents (org_id);

-- updated_at (trigger function: nobody needs EXECUTE)
CREATE OR REPLACE FUNCTION public.client_children_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['client_contacts','client_commitments','client_documents'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_updated_at', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.client_children_set_updated_at()', t || '_updated_at', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_fill_org', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fill_org_id(%L)', t || '_fill_org', t, 'created_by');
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_tenant_isolation', t);
    EXECUTE format($p$CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL
      USING (org_id = public.current_org_id() AND public.is_org_member(org_id))
      WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id))$p$, t || '_tenant_isolation', t);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
    EXECUTE format($p$CREATE POLICY %I ON public.%I FOR SELECT
      USING (org_id = public.current_org_id() AND public.is_org_member(org_id))$p$, t || '_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_insert', t);
    EXECUTE format($p$CREATE POLICY %I ON public.%I FOR INSERT
      WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id))$p$, t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_update', t);
    EXECUTE format($p$CREATE POLICY %I ON public.%I FOR UPDATE
      USING (org_id = public.current_org_id() AND public.can_write_client(client_id))
      WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id))$p$, t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete', t);
    -- Contacts and commitments are routine list items: anyone who can edit the client may remove them.
    -- Documents follow the terms tables: delete needs can_delete_client.
    IF t = 'client_documents' THEN
      EXECUTE format($p$CREATE POLICY %I ON public.%I FOR DELETE
        USING (org_id = public.current_org_id() AND public.can_delete_client(client_id))$p$, t || '_delete', t);
    ELSE
      EXECUTE format($p$CREATE POLICY %I ON public.%I FOR DELETE
        USING (org_id = public.current_org_id() AND public.can_write_client(client_id))$p$, t || '_delete', t);
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

-- One open reminder task per open commitment, kept in step by the database (SECURITY
-- INVOKER: runs as the caller under the tasks policies). Done / waived / deleted removes it;
-- an edited due date or text re-creates it. Completed tasks are never touched.
CREATE OR REPLACE FUNCTION public.client_commitments_sync_task()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  rec      public.client_commitments%ROWTYPE;
  v_client public.clients%ROWTYPE;
  v_actor  TEXT;
  v_tag    TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN rec := OLD; ELSE rec := NEW; END IF;
  v_tag := 'commitment:' || rec.id::text;

  DELETE FROM public.tasks
   WHERE related_type = 'Client' AND related_id = rec.client_id::text
     AND v_tag = ANY (tags) AND status <> 'Completed';

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;

  IF rec.status = 'open' AND rec.due_date IS NOT NULL THEN
    SELECT * INTO v_client FROM public.clients WHERE id = rec.client_id;
    SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;
    INSERT INTO public.tasks (org_id, title, description, status, priority, due_date, assignee,
                              related_type, related_id, related_label, tags, type, created_by)
    VALUES (rec.org_id, left('Commitment due: ' || rec.text || ' (' || COALESCE(v_client.name, '') || ')', 300),
            COALESCE(rec.note, ''), 'Todo', 'High', rec.due_date,
            COALESCE(v_client.assignee, v_actor),
            'Client', rec.client_id::text, COALESCE(v_client.name, ''),
            array_append(array_append(ARRAY[]::text[], 'commitment'), v_tag), 'Follow-up', v_actor);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS client_commitments_sync_task_trg ON public.client_commitments;
CREATE TRIGGER client_commitments_sync_task_trg
  AFTER INSERT OR UPDATE OR DELETE ON public.client_commitments
  FOR EACH ROW EXECUTE FUNCTION public.client_commitments_sync_task();


-- ── 8. Internal workers ────────────────────────────────────────────────────
-- Insert the client row. The manager rule lives here too, so an RPC can never leave the
-- two manager columns apart: a CRM user id sets assigned_manager_user_id AND the legacy
-- assignee text (the profile name, which the RLS policies compare); free text ("Other")
-- sets assigned_manager_name only and leaves assignee empty.
CREATE OR REPLACE FUNCTION public._insert_client(p_client JSONB, p_lead_id UUID)
RETURNS public.clients
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_row      public.clients%ROWTYPE;
  v_lead     public.leads%ROWTYPE;
  v_mgr      UUID := NULLIF(p_client->>'assigned_manager_user_id', '')::uuid;
  v_mname    TEXT := NULLIF(btrim(COALESCE(p_client->>'assigned_manager_name', '')), '');
  v_assignee TEXT;
  v_actor    TEXT;
  v_term     INTEGER := NULLIF(p_client->>'term_months', '')::integer;
  v_start    DATE    := NULLIF(p_client->>'contract_start_date', '')::date;
  v_end      DATE    := NULLIF(p_client->>'contract_end_date', '')::date;
  v_sign     DATE    := NULLIF(p_client->>'signing_date', '')::date;
BEGIN
  IF NULLIF(btrim(COALESCE(p_client->>'name', '')), '') IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: company name is required.'; END IF;
  IF v_mgr IS NOT NULL AND v_mname IS NOT NULL THEN RAISE EXCEPTION 'BAD_MANAGER: choose a CRM member or type a name, not both.'; END IF;
  IF v_mgr IS NULL AND v_mname IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: assigned manager is required.'; END IF;
  IF v_sign  IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: signing date is required.'; END IF;
  IF v_start IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: contract start date is required.'; END IF;
  IF v_term  IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: contract term is required.'; END IF;
  IF v_end   IS NULL THEN RAISE EXCEPTION 'MISSING_FIELD: contract end date is required.'; END IF;
  IF jsonb_typeof(COALESCE(p_client->'modules', '[]'::jsonb)) <> 'array' OR jsonb_array_length(COALESCE(p_client->'modules', '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'MISSING_FIELD: at least one module is required.';
  END IF;

  IF v_mgr IS NOT NULL THEN
    SELECT p.name INTO v_assignee FROM public.profiles p WHERE p.id = v_mgr;
    IF NOT FOUND THEN RAISE EXCEPTION 'MANAGER_NOT_FOUND: that member could not be found.'; END IF;
  END IF;

  IF p_lead_id IS NOT NULL THEN SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id; END IF;
  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  INSERT INTO public.clients (
    name, modules, assignee, assigned_manager_user_id, assigned_manager_name, contact_id, lead_id,
    status, currency, headcount, pricing_model, fixed_fee, otc, notes,
    industry, address, subdomain, signing_date, contract_start_date, term_months, contract_end_date,
    created_by, owner_id
  ) VALUES (
    btrim(p_client->>'name'),
    (SELECT COALESCE(array_agg(m), ARRAY[]::text[]) FROM jsonb_array_elements_text(COALESCE(p_client->'modules', '[]'::jsonb)) m),
    v_assignee, v_mgr, v_mname,
    NULLIF(p_client->>'contact_id', '')::uuid, p_lead_id,
    'Active', 'BDT', NULL, 'fixed', NULL, NULL,
    NULLIF(p_client->>'notes', ''),
    COALESCE(NULLIF(p_client->>'industry', ''), v_lead.industry),
    COALESCE(NULLIF(p_client->>'address', ''),  v_lead.address),
    NULLIF(p_client->>'subdomain', ''),
    v_sign, v_start, v_term, v_end,
    v_actor, auth.uid()::text
  ) RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

-- Contacts and commitments supplied with a new client (blank rows are skipped).
-- Commitment reminder tasks are created by the trigger.
CREATE OR REPLACE FUNCTION public._insert_client_children(p_client_id UUID, p_contacts JSONB, p_commitments JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE r JSONB;
BEGIN
  IF p_contacts IS NOT NULL AND jsonb_typeof(p_contacts) = 'array' THEN
    FOR r IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
      CONTINUE WHEN NULLIF(btrim(COALESCE(r->>'name', '')), '') IS NULL;
      INSERT INTO public.client_contacts (client_id, name, role, designation, phone, email, note)
      VALUES (p_client_id, btrim(r->>'name'), COALESCE(NULLIF(r->>'role', ''), 'primary'),
              NULLIF(r->>'designation', ''), NULLIF(r->>'phone', ''), NULLIF(r->>'email', ''), NULLIF(r->>'note', ''));
    END LOOP;
  END IF;
  IF p_commitments IS NOT NULL AND jsonb_typeof(p_commitments) = 'array' THEN
    FOR r IN SELECT value FROM jsonb_array_elements(p_commitments) LOOP
      CONTINUE WHEN NULLIF(btrim(COALESCE(r->>'text', '')), '') IS NULL;
      INSERT INTO public.client_commitments (client_id, text, due_date, status, note)
      VALUES (p_client_id, btrim(r->>'text'), NULLIF(r->>'due_date', '')::date,
              COALESCE(NULLIF(r->>'status', ''), 'open'), NULLIF(r->>'note', ''));
    END LOOP;
  END IF;
END;
$$;

-- ── 9. _write_client_terms (extended) ──────────────────────────────────────
-- p_terms keys (new in 052): pricing_mode, rate_per_employee, employee_cap, overage_revises_price,
--   otc_waived, otc_plan [{label, percent, due_date}], billing_timing, billing_start_offset_months,
--   price_step_repeat, price_step_every_months, price_step_to_be_agreed, renewal_mode,
--   vat_software_percent, managed_support_enabled/fee/basis, vat_managed_percent, ites_exempt,
--   notice_termination_days, notice_breach_days, extras [{item, price, basis, note}].
-- p_reminders: [{kind: 'price_review'|'renewal', title, due_date}] (kind defaults to price_review).
-- Open price_review / renewal tasks of the client are replaced; completed ones stay; a reminder
-- whose kind + client + due date already exists (any status) is not created twice.
CREATE OR REPLACE FUNCTION public._write_client_terms(
  p_client_id UUID, p_terms JSONB, p_reminders JSONB, p_action TEXT
) RETURNS public.client_commercial_terms
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client   public.clients%ROWTYPE;
  v_old      public.client_commercial_terms%ROWTYPE;
  v_new      public.client_commercial_terms%ROWTYPE;
  v_actor    TEXT;
  v_hc       INTEGER := (p_terms->>'headcount')::integer;
  v_price    NUMERIC;
  v_start    DATE    := (p_terms->>'start_date')::date;
  v_lock     INTEGER := (p_terms->>'lock_months')::integer;
  v_type     TEXT    := lower(p_terms->>'recurring_type');
  v_mode     TEXT    := COALESCE(NULLIF(p_terms->>'pricing_mode', ''), 'flat_tier');
  v_waived   BOOLEAN := COALESCE((p_terms->>'otc_waived')::boolean, false);
  v_plan     JSONB   := CASE WHEN jsonb_typeof(p_terms->'otc_plan') = 'array' AND jsonb_array_length(p_terms->'otc_plan') > 0 THEN p_terms->'otc_plan' ELSE NULL END;
  v_otc      NUMERIC;
  v_tiers    JSONB;
  v_kind     TEXT;
  v_due      DATE;
  r          JSONB;
BEGIN
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;
  IF NOT public.can_write_client(p_client_id) THEN
    RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.';
  END IF;
  IF v_mode NOT IN ('flat_tier', 'per_employee') THEN RAISE EXCEPTION 'BAD_PRICING_MODE: pricing mode must be flat_tier or per_employee.'; END IF;

  IF v_mode = 'per_employee' THEN
    IF NULLIF(p_terms->>'rate_per_employee', '') IS NULL OR (p_terms->>'rate_per_employee')::numeric < 0 THEN
      RAISE EXCEPTION 'BAD_RATE: enter the rate per employee.';
    END IF;
    v_tiers := COALESCE(p_terms->'tiers', '[]'::jsonb);
    IF jsonb_typeof(v_tiers) <> 'array' THEN v_tiers := '[]'::jsonb; END IF;
  ELSE
    IF NOT public.terms_tiers_valid(p_terms->'tiers') THEN
      RAISE EXCEPTION 'BAD_TIERS: price tiers must be ascending whole-number limits with prices of 0 or more.';
    END IF;
    v_tiers := p_terms->'tiers';
  END IF;

  v_price := public.terms_resolve_price(p_terms || jsonb_build_object('pricing_mode', v_mode));
  IF v_price IS NULL THEN
    RAISE EXCEPTION 'NO_TIER: no price tier covers % employees.', v_hc;
  END IF;

  IF v_waived THEN
    v_otc := 0; v_plan := NULL;
  ELSE
    v_otc := COALESCE((p_terms->>'otc_amount')::numeric, 0);
    IF v_plan IS NOT NULL AND NOT public.terms_otc_plan_valid(v_plan) THEN
      RAISE EXCEPTION 'BAD_OTC_PLAN: the one-time instalment percentages must total exactly 100.';
    END IF;
  END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;
  SELECT * INTO v_old FROM public.client_commercial_terms
   WHERE client_id = p_client_id AND status = 'active' FOR UPDATE;
  IF FOUND THEN
    UPDATE public.client_commercial_terms SET status = 'superseded' WHERE id = v_old.id;
  END IF;

  INSERT INTO public.client_commercial_terms (
    org_id, client_id, recurring_type, headcount, tiers, selected_price, otc_amount,
    start_date, lock_months, increase_percent, billing_frequency_months,
    payment_due_days, advance_percent, payment_note, price_review_date, status, created_by,
    pricing_mode, rate_per_employee, employee_cap, overage_revises_price, otc_waived, otc_plan,
    billing_timing, billing_start_offset_months, price_step_repeat, price_step_every_months,
    price_step_to_be_agreed, renewal_mode, vat_software_percent, managed_support_enabled,
    managed_support_fee, managed_support_basis, vat_managed_percent, ites_exempt,
    notice_termination_days, notice_breach_days, extras
  ) VALUES (
    v_client.org_id, p_client_id, v_type, v_hc, v_tiers, v_price, v_otc,
    v_start, v_lock, (p_terms->>'increase_percent')::numeric,
    (p_terms->>'billing_frequency_months')::integer,
    COALESCE((p_terms->>'payment_due_days')::integer, 0),
    NULLIF(p_terms->>'advance_percent', '')::numeric,
    NULLIF(p_terms->>'payment_note', ''),
    (v_start + make_interval(months => v_lock))::date,
    'active', v_actor,
    v_mode, CASE WHEN v_mode = 'per_employee' THEN (p_terms->>'rate_per_employee')::numeric ELSE NULL END,
    NULLIF(p_terms->>'employee_cap', '')::integer,
    COALESCE((p_terms->>'overage_revises_price')::boolean, false), v_waived, v_plan,
    NULLIF(p_terms->>'billing_timing', ''),
    COALESCE(NULLIF(p_terms->>'billing_start_offset_months', '')::integer, 0),
    COALESCE((p_terms->>'price_step_repeat')::boolean, false),
    NULLIF(p_terms->>'price_step_every_months', '')::integer,
    COALESCE((p_terms->>'price_step_to_be_agreed')::boolean, false),
    COALESCE(NULLIF(p_terms->>'renewal_mode', ''), 'mutual'),
    COALESCE(NULLIF(p_terms->>'vat_software_percent', '')::numeric, 5),
    COALESCE((p_terms->>'managed_support_enabled')::boolean, false),
    NULLIF(p_terms->>'managed_support_fee', '')::numeric, NULLIF(p_terms->>'managed_support_basis', ''),
    COALESCE(NULLIF(p_terms->>'vat_managed_percent', '')::numeric, 15),
    (p_terms->>'ites_exempt')::boolean,
    NULLIF(p_terms->>'notice_termination_days', '')::integer, NULLIF(p_terms->>'notice_breach_days', '')::integer,
    CASE WHEN jsonb_typeof(p_terms->'extras') = 'array' THEN p_terms->'extras' ELSE '[]'::jsonb END
  ) RETURNING * INTO v_new;

  INSERT INTO public.client_commercial_terms_history (org_id, client_id, terms_id, action, actor, actor_id, old_values, new_values)
  VALUES (v_client.org_id, p_client_id, v_new.id, p_action, v_actor, auth.uid()::text,
          CASE WHEN v_old.id IS NULL THEN NULL ELSE to_jsonb(v_old) - 'org_id' END,
          to_jsonb(v_new) - 'org_id');

  UPDATE public.clients SET
    headcount     = v_hc,
    pricing_model = 'fixed',
    fixed_fee     = CASE WHEN v_type = 'amc' THEN round(v_price / 12) ELSE v_price END,
    otc           = NULLIF(v_new.otc_amount, 0)
  WHERE id = p_client_id;

  -- Reminders (price_review, renewal): open ones go, completed stay, then recreate once per kind + due date.
  DELETE FROM public.tasks
   WHERE related_type = 'Client' AND related_id = p_client_id::text
     AND (tags && ARRAY['price_review', 'renewal']::text[]) AND status <> 'Completed';

  IF p_reminders IS NOT NULL AND jsonb_typeof(p_reminders) = 'array' THEN
    FOR r IN SELECT value FROM jsonb_array_elements(p_reminders) LOOP
      v_kind := COALESCE(NULLIF(r->>'kind', ''), 'price_review');
      IF v_kind NOT IN ('price_review', 'renewal') THEN CONTINUE; END IF;
      v_due := (r->>'due_date')::date;
      IF EXISTS (SELECT 1 FROM public.tasks t
                  WHERE t.related_type = 'Client' AND t.related_id = p_client_id::text
                    AND v_kind = ANY (t.tags) AND t.due_date = v_due) THEN CONTINUE; END IF;
      INSERT INTO public.tasks (org_id, title, description, status, priority, due_date, assignee,
                                related_type, related_id, related_label, tags, type, created_by)
      VALUES (v_client.org_id, left(r->>'title', 300),
              CASE WHEN v_kind = 'renewal' THEN 'Contract end is approaching. Discuss and confirm the renewal.'
                   ELSE 'Tell the client about the price change. Use “Copy client message” on the client page.' END,
              'Todo', 'High', v_due, COALESCE(v_client.assignee, v_actor),
              'Client', p_client_id::text, COALESCE(v_client.name, ''),
              array_append(ARRAY[]::text[], v_kind), 'Follow-up', v_actor);
    END LOOP;
  END IF;

  RETURN v_new;
END;
$$;

-- ── 10. apply_price_increase (carries every new column forward) ────────────
CREATE OR REPLACE FUNCTION public.apply_price_increase(p_client_id UUID)
RETURNS public.client_commercial_terms
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_old    public.client_commercial_terms%ROWTYPE;
  v_new    public.client_commercial_terms%ROWTYPE;
  v_tiers  JSONB;
  v_rate   NUMERIC;
  v_price  NUMERIC;
  v_actor  TEXT;
  v_start  DATE;
  v_client public.clients%ROWTYPE;
BEGIN
  SELECT * INTO v_old FROM public.client_commercial_terms WHERE client_id = p_client_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_TERMS: this client has no active commercial terms.'; END IF;
  IF NOT public.can_write_client(p_client_id) THEN
    RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.';
  END IF;
  IF v_old.price_review_date > (now() AT TIME ZONE 'Asia/Dhaka')::date AND public.current_org_role() <> 'Admin' THEN
    RAISE EXCEPTION 'TOO_EARLY: the price increase can be applied from % (an Admin can apply it earlier).', v_old.price_review_date;
  END IF;

  IF v_old.pricing_mode = 'per_employee' THEN
    v_tiers := COALESCE(v_old.tiers, '[]'::jsonb);
    v_rate  := round(v_old.rate_per_employee * (1 + v_old.increase_percent / 100), 2);
    v_price := public.terms_resolve_price(jsonb_build_object('pricing_mode', 'per_employee', 'rate_per_employee', v_rate,
                 'headcount', v_old.headcount, 'recurring_type', v_old.recurring_type));
  ELSE
    SELECT jsonb_agg(jsonb_build_object('up_to', (e.value->>'up_to')::numeric,
                                        'price', round((e.value->>'price')::numeric * (1 + v_old.increase_percent / 100)))
                     ORDER BY e.ord)
      INTO v_tiers
      FROM jsonb_array_elements(v_old.tiers) WITH ORDINALITY e(value, ord);
    v_rate  := NULL;
    v_price := public.terms_pick_price(v_tiers, v_old.headcount);
  END IF;

  v_start := v_old.price_review_date;
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id;
  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  UPDATE public.client_commercial_terms SET status = 'superseded' WHERE id = v_old.id;

  INSERT INTO public.client_commercial_terms (
    org_id, client_id, recurring_type, headcount, tiers, selected_price, otc_amount,
    start_date, lock_months, increase_percent, billing_frequency_months,
    payment_due_days, advance_percent, payment_note, price_review_date, status, created_by,
    pricing_mode, rate_per_employee, employee_cap, overage_revises_price, otc_waived, otc_plan,
    billing_timing, billing_start_offset_months, price_step_repeat, price_step_every_months,
    price_step_to_be_agreed, renewal_mode, vat_software_percent, managed_support_enabled,
    managed_support_fee, managed_support_basis, vat_managed_percent, ites_exempt,
    notice_termination_days, notice_breach_days, extras
  ) VALUES (
    v_old.org_id, p_client_id, v_old.recurring_type, v_old.headcount, v_tiers, v_price, 0,
    v_start, v_old.lock_months, v_old.increase_percent, v_old.billing_frequency_months,
    v_old.payment_due_days, v_old.advance_percent, v_old.payment_note,
    (v_start + make_interval(months => v_old.lock_months))::date, 'active', v_actor,
    v_old.pricing_mode, v_rate, v_old.employee_cap, v_old.overage_revises_price, false, NULL,
    v_old.billing_timing, v_old.billing_start_offset_months, v_old.price_step_repeat, v_old.price_step_every_months,
    v_old.price_step_to_be_agreed, v_old.renewal_mode, v_old.vat_software_percent, v_old.managed_support_enabled,
    v_old.managed_support_fee, v_old.managed_support_basis, v_old.vat_managed_percent, v_old.ites_exempt,
    v_old.notice_termination_days, v_old.notice_breach_days, v_old.extras
  ) RETURNING * INTO v_new;

  INSERT INTO public.client_commercial_terms_history (org_id, client_id, terms_id, action, actor, actor_id, old_values, new_values)
  VALUES (v_old.org_id, p_client_id, v_new.id, 'price_increase_applied', v_actor, auth.uid()::text,
          to_jsonb(v_old) - 'org_id', to_jsonb(v_new) - 'org_id');

  UPDATE public.clients SET
    fixed_fee = CASE WHEN v_new.recurring_type = 'amc' THEN round(v_new.selected_price / 12) ELSE v_new.selected_price END
  WHERE id = p_client_id;

  DELETE FROM public.tasks
   WHERE related_type = 'Client' AND related_id = p_client_id::text
     AND 'price_review' = ANY (tags) AND status <> 'Completed';

  RETURN v_new;
END;
$$;

-- ── 11. convert_lead_to_client (extended; same signature as 050/051) ───────
-- p_client: name, modules, assigned_manager_user_id | assigned_manager_name, contact_id, notes,
--   industry, address, subdomain, signing_date, contract_start_date, term_months, contract_end_date,
--   contacts [..], commitments [..].
CREATE OR REPLACE FUNCTION public.convert_lead_to_client(
  p_lead_id UUID, p_client JSONB, p_terms JSONB, p_reminders JSONB, p_history_text TEXT, p_force BOOLEAN DEFAULT false
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_lead    public.leads%ROWTYPE;
  v_exist   UUID;
  v_client  public.clients%ROWTYPE;
  v_terms   public.client_commercial_terms%ROWTYPE;
  v_actor   TEXT;
  v_rows    INTEGER;
BEGIN
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND: lead not found or not visible.'; END IF;

  SELECT COALESCE(v_lead.converted_client_id, (SELECT id FROM public.clients WHERE lead_id = p_lead_id LIMIT 1)) INTO v_exist;
  IF v_exist IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_CONVERTED:%', v_exist; END IF;

  IF v_lead.status = 'lost' AND NOT COALESCE(p_force, false) THEN
    RAISE EXCEPTION 'LEAD_LOST: this lead is Cancelled / Lost. Confirm to convert it anyway.';
  END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  v_client := public._insert_client(p_client, p_lead_id);
  PERFORM public._insert_client_children(v_client.id, p_client->'contacts', p_client->'commitments');
  v_terms := public._write_client_terms(v_client.id, p_terms, p_reminders, 'created');

  UPDATE public.leads
     SET status = 'onboarded', converted_client_id = v_client.id, converted_at = now()
   WHERE id = p_lead_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'LEAD_NOT_UPDATABLE: you can create the client but not change this lead''s status. Nothing was saved.';
  END IF;

  INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail,
                                 entity_type, entity_id, entity_label, occurred_at, metadata)
  VALUES (v_lead.org_id, 'note_added', v_actor, auth.uid()::text, 'added a note',
          COALESCE(v_lead.company, v_lead.name, ''), left(p_history_text, 200),
          'lead', p_lead_id::text, COALESCE(v_lead.company, v_lead.name, ''), now(),
          jsonb_build_object('body', p_history_text, 'visibility', 'internal', 'hasTime', true,
                             'converted_to_client', true, 'client_id', v_client.id,
                             'createdAt', now()));

  RETURN jsonb_build_object('client_id', v_client.id, 'terms_id', v_terms.id);
END;
$$;

-- ── 12. create_client_with_terms (manual "Add client", no lead) ────────────
-- ONE transaction: client + terms + contacts + commitments + reminders. Any failure rolls
-- the whole call back, so nothing is left half-created.
CREATE OR REPLACE FUNCTION public.create_client_with_terms(
  p_client JSONB, p_terms JSONB, p_contacts JSONB, p_commitments JSONB, p_reminders JSONB
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client public.clients%ROWTYPE;
  v_terms  public.client_commercial_terms%ROWTYPE;
BEGIN
  v_client := public._insert_client(p_client, NULL);
  PERFORM public._insert_client_children(v_client.id, p_contacts, p_commitments);
  v_terms := public._write_client_terms(v_client.id, p_terms, p_reminders, 'created');
  RETURN jsonb_build_object('client_id', v_client.id, 'terms_id', v_terms.id);
END;
$$;

-- ── 13. Function privileges (everything this file creates or replaces) ─────
REVOKE ALL ON FUNCTION public.terms_otc_plan_valid(jsonb)                       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.terms_resolve_price(jsonb)                        FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._insert_client(jsonb, uuid)                       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._insert_client_children(uuid, jsonb, jsonb)       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._write_client_terms(uuid, jsonb, jsonb, text)     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_price_increase(uuid)                        FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_client_with_terms(jsonb, jsonb, jsonb, jsonb, jsonb)      FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.terms_otc_plan_valid(jsonb)                    TO authenticated;  -- CHECK constraint
GRANT EXECUTE ON FUNCTION public.terms_resolve_price(jsonb)                     TO authenticated;
GRANT EXECUTE ON FUNCTION public._insert_client(jsonb, uuid)                    TO authenticated;  -- called by the RPCs as the user
GRANT EXECUTE ON FUNCTION public._insert_client_children(uuid, jsonb, jsonb)    TO authenticated;
GRANT EXECUTE ON FUNCTION public._write_client_terms(uuid, jsonb, jsonb, text)  TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_price_increase(uuid)                     TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_client_with_terms(jsonb, jsonb, jsonb, jsonb, jsonb)      TO authenticated;

-- Trigger functions: nobody needs EXECUTE for a trigger to fire.
REVOKE ALL ON FUNCTION public.client_children_set_updated_at()   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_commitments_sync_task()     FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.client_contacts    IS 'step114. People at the client (primary, billing, HR, ...).';
COMMENT ON TABLE public.client_commitments IS 'step114. Promises made to the client; each open one keeps a reminder task.';
COMMENT ON TABLE public.client_documents   IS 'step114. Links an attachment (existing private bucket) to a client.';

-- ── 14. Post-check ─────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.client_contacts') IS NULL OR to_regclass('public.client_commitments') IS NULL
     OR to_regclass('public.client_documents') IS NULL
     OR to_regprocedure('public.create_client_with_terms(jsonb,jsonb,jsonb,jsonb,jsonb)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='clients' AND column_name='term_months')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='pricing_mode') THEN
    RAISE EXCEPTION '052 did not apply completely. Rolled back.';
  END IF;
  RAISE NOTICE '052: applied.';
END $$;

COMMIT;
