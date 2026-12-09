-- ═══════════════════════════════════════════════════════════════════════════
-- 057 · Offer versions, monthly headcount, per-employee billing sync      (step117)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 056. Safe to re-run. One transaction. 050 and 052 are NOT edited. Nothing is deleted or dropped.
-- Run supabase/verification/057_*_preview.sql FIRST to see what will change.
--
--   A  lead_offer_versions        one row per offer / proposal version of a lead. Never edited, never deleted by users.
--   B  backfill                   every lead with offer or proposal data gets v1 copied EXACTLY from its old columns
--                                 (an annual AMC lead keeps its yearly amount with recurring_type 'amc'; nothing is converted).
--   C  revise_lead_offer()        writes the next version, keeps the old leads columns in step, one History line from v2 on.
--   D  client_headcount_months    headcount per client per month ("history").
--   E  client_headcount_for()     the headcount to bill for a month: latest entry on or before it, else clients.headcount.
--   F  set_client_headcount_month()  one entry + one History line + keeps clients.headcount = the CURRENT Dhaka month.
--   G  trigger clients.headcount  editing the one Headcount field while history exists updates the current month's entry.
--   H  trigger + backfill         a client with ACTIVE per-employee terms is stored as pricing_model 'per_employee' with the
--                                 terms' rate (052 stored 'fixed' + a frozen fixed_fee). fixed_fee stays, unused.
--
-- NOT touched: employees_covered, employee_cap, overage_revises_price (kept stored, unread), monthly_override.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Pre-check ───────────────────────────────────────────────────────────
DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
  v_bad   BIGINT;
BEGIN
  IF to_regclass('public.organizations') IS NULL THEN missing := array_append(missing, 'table organizations'); END IF;
  IF to_regclass('public.profiles')      IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.leads')         IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.clients')       IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF to_regclass('public.activities')    IS NULL THEN missing := array_append(missing, 'table activities (006)'); END IF;
  IF to_regclass('public.client_commercial_terms') IS NULL THEN missing := array_append(missing, 'table client_commercial_terms (050)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='pricing_mode')
    THEN missing := array_append(missing, 'leads.pricing_mode (052)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='proposal_version')
    THEN missing := array_append(missing, 'leads.proposal_version (052)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='amc')
    THEN missing := array_append(missing, 'leads.amc (034)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='headcount')
    THEN missing := array_append(missing, 'leads.headcount (036)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='client_commercial_terms' AND column_name='pricing_mode')
    THEN missing := array_append(missing, 'client_commercial_terms.pricing_mode (052)'); END IF;
  IF to_regprocedure('public.can_write_client(uuid)')            IS NULL THEN missing := array_append(missing, 'can_write_client(uuid) (050)'); END IF;
  IF to_regprocedure('public.client_children_set_updated_at()')  IS NULL THEN missing := array_append(missing, 'client_children_set_updated_at() (052)'); END IF;
  IF to_regprocedure('public.fill_org_id()')                     IS NULL THEN missing := array_append(missing, 'fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.current_org_id()')                  IS NULL THEN missing := array_append(missing, 'current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)')               IS NULL THEN missing := array_append(missing, 'is_org_member(uuid) (022)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '057 cannot run: missing prerequisite(s): %. Run the earlier migrations first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;

  -- Version rows refuse negative amounts. Say so clearly instead of failing half way through the backfill.
  SELECT count(*) INTO v_bad FROM public.leads
   WHERE COALESCE(otc, 0) < 0 OR COALESCE(mmc, 0) < 0 OR COALESCE(amc, 0) < 0 OR COALESCE(rate_per_employee, 0) < 0;
  IF v_bad > 0 THEN
    RAISE EXCEPTION '057 cannot run: % lead(s) have a negative otc / mmc / amc / rate_per_employee. Fix those leads first. Nothing was changed.', v_bad;
  END IF;
END $$;

-- ── 2. lead_offer_versions ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.lead_offer_versions (
  id                          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                      UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  lead_id                     UUID        NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  version                     INTEGER     NOT NULL CHECK (version >= 1),
  -- 'mmc' = the amount is a MONTHLY fee, 'amc' = a YEARLY fee. Stored as entered, never converted.
  recurring_type              TEXT        NOT NULL DEFAULT 'mmc' CHECK (recurring_type IN ('mmc','amc')),
  one_time                    NUMERIC     NOT NULL DEFAULT 0 CHECK (one_time >= 0),
  recurring_amount            NUMERIC     NOT NULL DEFAULT 0 CHECK (recurring_amount >= 0),
  pricing_mode                TEXT        CHECK (pricing_mode IS NULL OR pricing_mode IN ('flat_tier','per_employee')),
  rate_per_employee           NUMERIC     CHECK (rate_per_employee IS NULL OR rate_per_employee >= 0),
  covers_up_to                INTEGER     CHECK (covers_up_to IS NULL OR covers_up_to >= 0),
  billing_start_offset_months INTEGER     CHECK (billing_start_offset_months IS NULL OR billing_start_offset_months >= 0),
  sent_date                   DATE,
  proposal_label              TEXT,
  change_note                 TEXT,
  created_by                  TEXT,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lead_offer_versions_rate_mode_chk CHECK (rate_per_employee IS NULL OR pricing_mode = 'per_employee'),
  CONSTRAINT lead_offer_versions_lead_version_uq UNIQUE (lead_id, version)
);
CREATE INDEX IF NOT EXISTS lead_offer_versions_org_idx  ON public.lead_offer_versions (org_id);
CREATE INDEX IF NOT EXISTS lead_offer_versions_lead_idx ON public.lead_offer_versions (lead_id, version DESC);

DROP TRIGGER IF EXISTS lead_offer_versions_fill_org ON public.lead_offer_versions;
CREATE TRIGGER lead_offer_versions_fill_org
  BEFORE INSERT ON public.lead_offer_versions
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

-- A version is final. UPDATE is refused for everybody (the grants already refuse it to users). DELETE is not blocked here:
-- users have no DELETE grant, and deleting a lead cascades to its versions.
CREATE OR REPLACE FUNCTION public.lead_offer_versions_final()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'VERSIONS_ARE_FINAL: an offer version cannot be edited. Revise the offer to create the next version.';
END;
$$;
DROP TRIGGER IF EXISTS lead_offer_versions_no_update ON public.lead_offer_versions;
CREATE TRIGGER lead_offer_versions_no_update
  BEFORE UPDATE ON public.lead_offer_versions
  FOR EACH ROW EXECUTE FUNCTION public.lead_offer_versions_final();

ALTER TABLE public.lead_offer_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_offer_versions_tenant_isolation ON public.lead_offer_versions;
CREATE POLICY lead_offer_versions_tenant_isolation ON public.lead_offer_versions AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

-- The subquery on leads runs under the caller's own RLS: a version is visible only if its lead is.
DROP POLICY IF EXISTS lead_offer_versions_select ON public.lead_offer_versions;
CREATE POLICY lead_offer_versions_select ON public.lead_offer_versions FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
DROP POLICY IF EXISTS lead_offer_versions_insert ON public.lead_offer_versions;
CREATE POLICY lead_offer_versions_insert ON public.lead_offer_versions FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
-- No UPDATE policy and no DELETE policy, on purpose.
DROP POLICY IF EXISTS lead_offer_versions_update ON public.lead_offer_versions;
DROP POLICY IF EXISTS lead_offer_versions_delete ON public.lead_offer_versions;

REVOKE ALL ON TABLE public.lead_offer_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.lead_offer_versions TO authenticated;

-- ── 3. Backfill: version 1 from the old lead columns (idempotent) ──────────
-- Same selection rule as supabase/verification/057_offer_backfill_preview.sql.
DO $$
DECLARE
  v_total BIGINT; v_added BIGINT; v_amc BIGINT; v_pe BIGINT;
BEGIN
  SELECT count(*) INTO v_total FROM public.leads;

  INSERT INTO public.lead_offer_versions (
    org_id, lead_id, version, recurring_type, one_time, recurring_amount, pricing_mode, rate_per_employee,
    covers_up_to, billing_start_offset_months, sent_date, proposal_label, change_note, created_by, created_at
  )
  SELECT l.org_id, l.id, 1, l.recurring_type, COALESCE(l.otc, 0),
         CASE WHEN l.recurring_type = 'amc' THEN COALESCE(l.amc, 0) ELSE COALESCE(l.mmc, 0) END,
         l.pricing_mode, l.rate_per_employee, l.headcount, l.billing_start_offset_months,
         l.proposal_sent_date, NULLIF(btrim(l.proposal_version), ''), NULL, 'migration 057',
         COALESCE(l.created_at::timestamptz, now())
    FROM public.leads l
   WHERE (COALESCE(l.otc, 0) > 0 OR COALESCE(l.mmc, 0) > 0 OR COALESCE(l.amc, 0) > 0
          OR l.pricing_mode IS NOT NULL OR l.rate_per_employee IS NOT NULL
          OR l.proposal_sent_date IS NOT NULL OR NULLIF(btrim(l.proposal_version), '') IS NOT NULL)
     AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id);
  GET DIAGNOSTICS v_added = ROW_COUNT;

  SELECT count(*) FILTER (WHERE recurring_type = 'amc'), count(*) FILTER (WHERE pricing_mode = 'per_employee')
    INTO v_amc, v_pe
    FROM public.lead_offer_versions WHERE created_by = 'migration 057';

  RAISE NOTICE '057: % leads in total; version 1 added for % lead(s) this run (annual AMC among all backfilled: %, per-employee: %); leads with no offer/proposal data get no version.',
    v_total, v_added, v_amc, v_pe;
END $$;

-- ── 4. revise_lead_offer ───────────────────────────────────────────────────
-- p_offer keys (all optional; an ABSENT key carries the current value forward, a key with JSON null means null):
--   recurring_type ('mmc'|'amc'), one_time, recurring_amount, pricing_mode ('flat_tier'|'per_employee'|null),
--   rate_per_employee, covers_up_to, billing_start_offset_months, sent_date, proposal_label, change_note
-- For per_employee the function recomputes recurring_amount = round(rate * covers_up_to * (12 if amc else 1), 2).
-- change_note is NOT carried forward (a note belongs to one revision).
CREATE OR REPLACE FUNCTION public.revise_lead_offer(p_lead_id UUID, p_offer JSONB)
RETURNS public.lead_offer_versions
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_lead   public.leads%ROWTYPE;
  v_cur    public.lead_offer_versions%ROWTYPE;
  v_new    public.lead_offer_versions%ROWTYPE;
  v_has    BOOLEAN;
  v_actor  TEXT;
  v_n      INTEGER;
  v_rows   INTEGER;
  v_rt     TEXT;
  v_one    NUMERIC;
  v_rec    NUMERIC;
  v_pm     TEXT;
  v_rate   NUMERIC;
  v_cov    INTEGER;
  v_off    INTEGER;
  v_sent   DATE;
  v_label  TEXT;
  v_note   TEXT;
BEGIN
  IF p_offer IS NULL OR jsonb_typeof(p_offer) <> 'object' THEN
    RAISE EXCEPTION 'BAD_OFFER: the offer must be a JSON object.';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND: lead not found or not visible.'; END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  SELECT * INTO v_cur FROM public.lead_offer_versions WHERE lead_id = p_lead_id ORDER BY version DESC LIMIT 1;
  v_has := FOUND;

  -- A lead that has offer / proposal data but no version yet: write v1 from its columns first (no History line).
  IF NOT v_has AND (COALESCE(v_lead.otc, 0) > 0 OR COALESCE(v_lead.mmc, 0) > 0 OR COALESCE(v_lead.amc, 0) > 0
                    OR v_lead.pricing_mode IS NOT NULL OR v_lead.rate_per_employee IS NOT NULL
                    OR v_lead.proposal_sent_date IS NOT NULL OR NULLIF(btrim(v_lead.proposal_version), '') IS NOT NULL) THEN
    INSERT INTO public.lead_offer_versions (
      org_id, lead_id, version, recurring_type, one_time, recurring_amount, pricing_mode, rate_per_employee,
      covers_up_to, billing_start_offset_months, sent_date, proposal_label, change_note, created_by, created_at
    ) VALUES (
      v_lead.org_id, p_lead_id, 1, v_lead.recurring_type, COALESCE(v_lead.otc, 0),
      CASE WHEN v_lead.recurring_type = 'amc' THEN COALESCE(v_lead.amc, 0) ELSE COALESCE(v_lead.mmc, 0) END,
      v_lead.pricing_mode, v_lead.rate_per_employee, v_lead.headcount, v_lead.billing_start_offset_months,
      v_lead.proposal_sent_date, NULLIF(btrim(v_lead.proposal_version), ''), NULL, v_actor,
      COALESCE(v_lead.created_at::timestamptz, now())
    ) RETURNING * INTO v_cur;
    v_has := true;
  END IF;

  -- Baseline = the current version, or the lead's own columns when it has none.
  IF v_has THEN
    v_rt := v_cur.recurring_type; v_one := v_cur.one_time; v_rec := v_cur.recurring_amount;
    v_pm := v_cur.pricing_mode; v_rate := v_cur.rate_per_employee; v_cov := v_cur.covers_up_to;
    v_off := v_cur.billing_start_offset_months; v_sent := v_cur.sent_date; v_label := v_cur.proposal_label;
    v_n := v_cur.version + 1;
  ELSE
    v_rt := v_lead.recurring_type; v_one := COALESCE(v_lead.otc, 0);
    v_rec := CASE WHEN v_lead.recurring_type = 'amc' THEN COALESCE(v_lead.amc, 0) ELSE COALESCE(v_lead.mmc, 0) END;
    v_pm := v_lead.pricing_mode; v_rate := v_lead.rate_per_employee; v_cov := v_lead.headcount;
    v_off := v_lead.billing_start_offset_months; v_sent := v_lead.proposal_sent_date;
    v_label := NULLIF(btrim(v_lead.proposal_version), '');
    v_n := 1;
  END IF;

  -- Keys present in p_offer override the baseline (JSON null -> NULL).
  IF p_offer ? 'recurring_type'    THEN v_rt    := p_offer->>'recurring_type'; END IF;
  IF p_offer ? 'one_time'          THEN v_one   := COALESCE(NULLIF(p_offer->>'one_time', '')::numeric, 0); END IF;
  IF p_offer ? 'recurring_amount'  THEN v_rec   := COALESCE(NULLIF(p_offer->>'recurring_amount', '')::numeric, 0); END IF;
  IF p_offer ? 'pricing_mode'      THEN v_pm    := NULLIF(p_offer->>'pricing_mode', ''); END IF;
  IF p_offer ? 'rate_per_employee' THEN v_rate  := NULLIF(p_offer->>'rate_per_employee', '')::numeric; END IF;
  IF p_offer ? 'covers_up_to'      THEN v_cov   := NULLIF(p_offer->>'covers_up_to', '')::integer; END IF;
  IF p_offer ? 'billing_start_offset_months' THEN v_off := NULLIF(p_offer->>'billing_start_offset_months', '')::integer; END IF;
  IF p_offer ? 'sent_date'         THEN v_sent  := NULLIF(p_offer->>'sent_date', '')::date; END IF;
  IF p_offer ? 'proposal_label'    THEN v_label := NULLIF(btrim(p_offer->>'proposal_label'), ''); END IF;
  v_note := NULLIF(btrim(COALESCE(p_offer->>'change_note', '')), '');

  -- Validate
  IF v_rt IS NULL OR v_rt NOT IN ('mmc', 'amc') THEN
    RAISE EXCEPTION 'BAD_RECURRING_TYPE: the recurring fee must be monthly (mmc) or yearly (amc).';
  END IF;
  IF v_one < 0 OR v_rec < 0 THEN RAISE EXCEPTION 'BAD_AMOUNT: amounts cannot be negative.'; END IF;
  IF v_pm IS NOT NULL AND v_pm NOT IN ('flat_tier', 'per_employee') THEN
    RAISE EXCEPTION 'BAD_PRICING_MODE: pricing mode must be flat_tier or per_employee.';
  END IF;
  IF v_cov IS NOT NULL AND v_cov < 0 THEN RAISE EXCEPTION 'BAD_COVERS: covers-up-to cannot be negative.'; END IF;
  IF v_off IS NOT NULL AND v_off < 0 THEN RAISE EXCEPTION 'BAD_OFFSET: billing start offset cannot be negative.'; END IF;
  IF v_pm = 'per_employee' THEN
    IF v_rate IS NULL OR v_rate < 0 THEN RAISE EXCEPTION 'BAD_RATE: enter the rate per employee.'; END IF;
    IF v_cov IS NULL OR v_cov <= 0 THEN RAISE EXCEPTION 'BAD_COVERS: enter how many employees the offer covers.'; END IF;
    v_rec := round(v_rate * v_cov * CASE WHEN v_rt = 'amc' THEN 12 ELSE 1 END, 2);
  ELSE
    v_rate := NULL;
  END IF;

  IF v_has
     AND v_one   IS NOT DISTINCT FROM v_cur.one_time
     AND v_rec   IS NOT DISTINCT FROM v_cur.recurring_amount
     AND v_rt    IS NOT DISTINCT FROM v_cur.recurring_type
     AND v_pm    IS NOT DISTINCT FROM v_cur.pricing_mode
     AND v_rate  IS NOT DISTINCT FROM v_cur.rate_per_employee
     AND v_cov   IS NOT DISTINCT FROM v_cur.covers_up_to
     AND v_off   IS NOT DISTINCT FROM v_cur.billing_start_offset_months
     AND v_sent  IS NOT DISTINCT FROM v_cur.sent_date
     AND v_label IS NOT DISTINCT FROM v_cur.proposal_label THEN
    RAISE EXCEPTION 'NO_CHANGE: nothing differs from the current version.';
  END IF;

  INSERT INTO public.lead_offer_versions (
    org_id, lead_id, version, recurring_type, one_time, recurring_amount, pricing_mode, rate_per_employee,
    covers_up_to, billing_start_offset_months, sent_date, proposal_label, change_note, created_by
  ) VALUES (
    v_lead.org_id, p_lead_id, v_n, v_rt, v_one, v_rec, v_pm, v_rate,
    v_cov, v_off, v_sent, v_label, v_note, v_actor
  ) RETURNING * INTO v_new;

  -- Keep the old columns (read by lists, value, convert-to-client) in step with the new current version.
  UPDATE public.leads SET
    otc                         = v_one,
    mmc                         = CASE WHEN v_rt = 'mmc' THEN v_rec ELSE mmc END,
    amc                         = CASE WHEN v_rt = 'amc' THEN v_rec ELSE amc END,
    recurring_type              = v_rt,
    pricing_mode                = v_pm,
    rate_per_employee           = CASE WHEN v_pm = 'per_employee' THEN v_rate ELSE NULL END,
    headcount                   = COALESCE(v_cov, headcount),
    billing_start_offset_months = v_off,
    proposal_sent_date          = v_sent,
    proposal_version            = COALESCE(v_label, 'V' || v_n::text)
  WHERE id = p_lead_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'LEAD_NOT_UPDATABLE: you cannot change this lead, so the offer was not revised. Nothing was saved.';
  END IF;

  IF v_n >= 2 THEN
    INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail,
                                   entity_type, entity_id, entity_label, occurred_at, metadata)
    VALUES (v_lead.org_id, 'lead_updated', v_actor, auth.uid()::text, 'Offer revised to v' || v_n::text,
            COALESCE(v_lead.company, v_lead.name, ''), left(COALESCE(v_note, ''), 200),
            'lead', p_lead_id::text, COALESCE(v_lead.company, v_lead.name, ''), now(),
            jsonb_build_object('offer_version', v_n));
  END IF;

  RETURN v_new;
END;
$$;

-- ── 5. client_headcount_months ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.client_headcount_months (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id   UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  month       DATE        NOT NULL CHECK (month = date_trunc('month', month)::date),
  headcount   INTEGER     NOT NULL CHECK (headcount > 0),
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT client_headcount_months_client_month_uq UNIQUE (client_id, month)
);
CREATE INDEX IF NOT EXISTS client_headcount_months_org_idx    ON public.client_headcount_months (org_id);
CREATE INDEX IF NOT EXISTS client_headcount_months_client_idx ON public.client_headcount_months (client_id, month DESC);

DROP TRIGGER IF EXISTS client_headcount_months_updated_at ON public.client_headcount_months;
CREATE TRIGGER client_headcount_months_updated_at
  BEFORE UPDATE ON public.client_headcount_months
  FOR EACH ROW EXECUTE FUNCTION public.client_children_set_updated_at();
DROP TRIGGER IF EXISTS client_headcount_months_fill_org ON public.client_headcount_months;
CREATE TRIGGER client_headcount_months_fill_org
  BEFORE INSERT ON public.client_headcount_months
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

ALTER TABLE public.client_headcount_months ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_headcount_months_tenant_isolation ON public.client_headcount_months;
CREATE POLICY client_headcount_months_tenant_isolation ON public.client_headcount_months AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));
DROP POLICY IF EXISTS client_headcount_months_select ON public.client_headcount_months;
CREATE POLICY client_headcount_months_select ON public.client_headcount_months FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));
DROP POLICY IF EXISTS client_headcount_months_insert ON public.client_headcount_months;
CREATE POLICY client_headcount_months_insert ON public.client_headcount_months FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
DROP POLICY IF EXISTS client_headcount_months_update ON public.client_headcount_months;
CREATE POLICY client_headcount_months_update ON public.client_headcount_months FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.can_write_client(client_id))
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
DROP POLICY IF EXISTS client_headcount_months_delete ON public.client_headcount_months;
-- No DELETE policy, on purpose.

REVOKE ALL ON TABLE public.client_headcount_months FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.client_headcount_months TO authenticated;

-- ── 6. client_headcount_for ────────────────────────────────────────────────
-- The headcount to bill for a month: the latest entry on or before that month ("a month without an entry carries the last
-- known value"); with no such entry, clients.headcount; NULL when neither exists.
CREATE OR REPLACE FUNCTION public.client_headcount_for(p_client UUID, p_month DATE)
RETURNS INTEGER
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_hc INTEGER;
BEGIN
  SELECT m.headcount INTO v_hc
    FROM public.client_headcount_months m
   WHERE m.client_id = p_client AND m.month <= date_trunc('month', p_month)::date
   ORDER BY m.month DESC LIMIT 1;
  IF FOUND THEN RETURN v_hc; END IF;
  SELECT c.headcount INTO v_hc FROM public.clients c WHERE c.id = p_client;
  RETURN v_hc;
END;
$$;

-- ── 7. set_client_headcount_month ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_client_headcount_month(p_client_id UUID, p_month DATE, p_headcount INTEGER)
RETURNS public.client_headcount_months
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client  public.clients%ROWTYPE;
  v_row     public.client_headcount_months%ROWTYPE;
  v_actor   TEXT;
  v_month   DATE;
  v_cur     DATE := date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_old     INTEGER;
  v_exists  INTEGER;
  v_names   TEXT[] := ARRAY['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  v_label   TEXT;
  v_action  TEXT;
BEGIN
  IF NOT public.can_write_client(p_client_id) THEN
    RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.';
  END IF;
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;

  IF p_headcount IS NULL OR p_headcount <= 0 THEN
    RAISE EXCEPTION 'BAD_HEADCOUNT: headcount must be a whole number above 0.';
  END IF;
  IF p_month IS NULL THEN RAISE EXCEPTION 'BAD_MONTH: choose a month.'; END IF;
  v_month := date_trunc('month', p_month)::date;
  IF v_month > (v_cur + interval '12 months')::date THEN
    RAISE EXCEPTION 'BAD_MONTH: the month is more than 12 months ahead.';
  END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  v_old := public.client_headcount_for(p_client_id, v_month);

  SELECT m.headcount INTO v_exists FROM public.client_headcount_months m
   WHERE m.client_id = p_client_id AND m.month = v_month;
  IF FOUND AND v_exists = p_headcount THEN
    RAISE EXCEPTION 'NO_CHANGE: this month already has that headcount.';
  END IF;

  INSERT INTO public.client_headcount_months (org_id, client_id, month, headcount, created_by)
  VALUES (v_client.org_id, p_client_id, v_month, p_headcount, v_actor)
  ON CONFLICT (client_id, month) DO UPDATE SET headcount = EXCLUDED.headcount
  RETURNING * INTO v_row;

  v_label := v_names[extract(month FROM v_month)::int] || ' ' || extract(year FROM v_month)::int::text;
  IF v_old IS NULL THEN
    v_action := 'Headcount for ' || v_label || ' set to ' || p_headcount::text;
  ELSE
    v_action := 'Headcount for ' || v_label || ' changed from ' || v_old::text || ' to ' || p_headcount::text;
  END IF;

  INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail,
                                 entity_type, entity_id, entity_label, occurred_at, metadata)
  VALUES (v_client.org_id, 'client_updated', v_actor, auth.uid()::text, v_action,
          COALESCE(v_client.name, ''), '',
          'client', p_client_id::text, COALESCE(v_client.name, ''), now(),
          jsonb_build_object('headcount_month', to_char(v_month, 'YYYY-MM'), 'from', v_old, 'to', p_headcount));

  -- clients.headcount is "the current headcount" everywhere in the UI: keep it equal to this month's effective value.
  PERFORM set_config('app.hc_sync', 'on', true);
  UPDATE public.clients SET headcount = public.client_headcount_for(p_client_id, v_cur) WHERE id = p_client_id;
  PERFORM set_config('app.hc_sync', '', true);

  RETURN v_row;
END;
$$;

-- ── 8. Trigger: editing clients.headcount while history is in use ──────────
CREATE OR REPLACE FUNCTION public.clients_headcount_to_month()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_cur   DATE := date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_actor TEXT;
BEGIN
  IF NEW.headcount IS DISTINCT FROM OLD.headcount
     AND NEW.headcount > 0
     AND COALESCE(current_setting('app.hc_sync', true), '') <> 'on'
     AND EXISTS (SELECT 1 FROM public.client_headcount_months m WHERE m.client_id = NEW.id) THEN
    SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;
    INSERT INTO public.client_headcount_months (org_id, client_id, month, headcount, created_by)
    VALUES (NEW.org_id, NEW.id, v_cur, NEW.headcount, v_actor)
    ON CONFLICT (client_id, month) DO UPDATE SET headcount = EXCLUDED.headcount;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS clients_headcount_to_month ON public.clients;
CREATE TRIGGER clients_headcount_to_month
  AFTER UPDATE OF headcount ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_headcount_to_month();

-- ── 9. Per-employee billing sync ───────────────────────────────────────────
-- _write_client_terms (052) always stores pricing_model 'fixed' + a frozen fixed_fee. A client with ACTIVE per-employee terms
-- is billed rate x month headcount, so keep pricing_model / rate_per_employee in step with the active terms. monthly_override
-- is never touched. convert_lead_to_client inserts the client first and _write_client_terms UPDATEs it after inserting the
-- terms, so this trigger sees the terms.
CREATE OR REPLACE FUNCTION public.clients_sync_per_employee()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_rate NUMERIC;
BEGIN
  SELECT t.rate_per_employee INTO v_rate
    FROM public.client_commercial_terms t
   WHERE t.client_id = NEW.id AND t.status = 'active' AND t.pricing_mode = 'per_employee'
   ORDER BY t.created_at DESC LIMIT 1;
  IF FOUND THEN
    NEW.pricing_model := 'per_employee';
    NEW.rate_per_employee := v_rate;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS clients_sync_per_employee ON public.clients;
CREATE TRIGGER clients_sync_per_employee
  BEFORE INSERT OR UPDATE OF pricing_model, fixed_fee, headcount, rate_per_employee ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_sync_per_employee();

-- Existing clients (idempotent: only rows that differ).
DO $$
DECLARE v_fixed BIGINT;
BEGIN
  UPDATE public.clients c
     SET pricing_model = 'per_employee', rate_per_employee = t.rate_per_employee
    FROM public.client_commercial_terms t
   WHERE t.client_id = c.id AND t.status = 'active' AND t.pricing_mode = 'per_employee'
     AND (c.pricing_model IS DISTINCT FROM 'per_employee' OR c.rate_per_employee IS DISTINCT FROM t.rate_per_employee);
  GET DIAGNOSTICS v_fixed = ROW_COUNT;
  RAISE NOTICE '057: % client(s) with active per-employee terms switched to pricing_model per_employee.', v_fixed;
END $$;

-- ── 10. Function privileges ────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.revise_lead_offer(uuid, jsonb)                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.client_headcount_for(uuid, date)                   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_client_headcount_month(uuid, date, integer)    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revise_lead_offer(uuid, jsonb)                  TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_headcount_for(uuid, date)                TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_client_headcount_month(uuid, date, integer) TO authenticated;

-- Trigger functions: nobody needs EXECUTE for a trigger to fire.
REVOKE ALL ON FUNCTION public.lead_offer_versions_final()   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clients_headcount_to_month()  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clients_sync_per_employee()   FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.lead_offer_versions     IS 'step117. One row per offer/proposal version of a lead. Final: never edited or deleted by users. recurring_amount is monthly for mmc, yearly for amc, as entered.';
COMMENT ON TABLE public.client_headcount_months IS 'step117. Headcount to bill per client per month (first day of month). A month without an entry carries the last known value.';

-- ── 11. Post-check ─────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.lead_offer_versions') IS NULL OR to_regclass('public.client_headcount_months') IS NULL
     OR to_regprocedure('public.revise_lead_offer(uuid,jsonb)') IS NULL
     OR to_regprocedure('public.client_headcount_for(uuid,date)') IS NULL
     OR to_regprocedure('public.set_client_headcount_month(uuid,date,integer)') IS NULL
     OR EXISTS (SELECT 1 FROM public.leads l
                 WHERE (COALESCE(l.otc,0) > 0 OR COALESCE(l.mmc,0) > 0 OR COALESCE(l.amc,0) > 0
                        OR l.pricing_mode IS NOT NULL OR l.rate_per_employee IS NOT NULL
                        OR l.proposal_sent_date IS NOT NULL OR NULLIF(btrim(l.proposal_version),'') IS NOT NULL)
                   AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id)) THEN
    RAISE EXCEPTION '057 did not apply completely. Rolled back.';
  END IF;
  RAISE NOTICE '057: applied.';
END $$;

COMMIT;
