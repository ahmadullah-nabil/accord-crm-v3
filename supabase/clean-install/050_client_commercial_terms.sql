-- ═══════════════════════════════════════════════════════════════════════════
-- 050 — CLIENT COMMERCIAL TERMS + ATOMIC LEAD → CLIENT CONVERSION   (step109)
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
-- Run once in Supabase → SQL Editor, after 049. Idempotent and transactional:
-- it either fully applies or changes nothing. Does NOT touch existing RLS,
-- grants, roles or custom_access_token_hook. Migrations 042–045 are untouched.
--
-- ADDS
--   client_commercial_terms          one ACTIVE version per client (partial unique
--                                    index), older versions kept as 'superseded'.
--   client_commercial_terms_history  append-only: who/when/old/new.
--   can_write_client(uuid)           the clients UPDATE rule as a function, so the
--                                    new tables follow the same role scoping.
--   can_delete_client(uuid)          the clients DELETE rule as a function.
--   convert_lead_to_client(...)      ONE transaction: client + terms + lead status
--                                    + History entry on the lead + reminder tasks.
--   save_client_terms(...)           add/edit terms (history + reminders).
--   apply_price_increase(uuid)       supersede with the increased price.
-- All three functions are SECURITY INVOKER: every statement inside runs under the
-- caller's own RLS, exactly as if the browser had made the writes one by one —
-- but all-or-nothing. Tiers are re-validated and the price is RE-PICKED on the
-- server; a browser cannot store a price that does not match the tier table.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Pre-check ───────────────────────────────────────────────────────────
DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regprocedure('public.current_org_id()')    IS NULL THEN missing := array_append(missing, 'current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)') IS NULL THEN missing := array_append(missing, 'is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')  IS NULL THEN missing := array_append(missing, 'current_org_role() (022)'); END IF;
  IF to_regprocedure('public.fill_org_id()')       IS NULL THEN missing := array_append(missing, 'fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.get_visible_profile_ids(uuid)') IS NULL THEN missing := array_append(missing, 'get_visible_profile_ids(uuid) (008/022)'); END IF;
  IF to_regclass('public.clients')    IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF to_regclass('public.leads')      IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.tasks')      IS NULL THEN missing := array_append(missing, 'table tasks (004)'); END IF;
  IF to_regclass('public.activities') IS NULL THEN missing := array_append(missing, 'table activities (006)'); END IF;
  IF to_regclass('public.profiles')   IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '050 cannot run: missing prerequisite(s): %. Run the earlier migrations first. Nothing was changed.',
      array_to_string(missing, '; ');
  END IF;
  RAISE NOTICE '050: prerequisites present.';
END $$;

-- ── 2. Tier validation (pure, immutable → usable in a CHECK) ──────────────
-- [{up_to, price}] : non-empty, up_to positive whole numbers STRICTLY ascending
-- (so ranges are sorted and cannot overlap), price >= 0.
CREATE OR REPLACE FUNCTION public.terms_tiers_valid(p_tiers jsonb)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE
AS $$
DECLARE
  el   jsonb;
  prev numeric := 0;
  up   numeric;
  pr   numeric;
BEGIN
  IF p_tiers IS NULL OR jsonb_typeof(p_tiers) <> 'array' OR jsonb_array_length(p_tiers) = 0 THEN
    RETURN false;
  END IF;
  FOR el IN SELECT value FROM jsonb_array_elements(p_tiers) LOOP
    IF jsonb_typeof(el) <> 'object'
       OR jsonb_typeof(el->'up_to') <> 'number' OR jsonb_typeof(el->'price') <> 'number' THEN
      RETURN false;
    END IF;
    up := (el->>'up_to')::numeric;
    pr := (el->>'price')::numeric;
    IF up <= 0 OR up <> trunc(up) OR up <= prev OR pr < 0 THEN
      RETURN false;
    END IF;
    prev := up;
  END LOOP;
  RETURN true;
END;
$$;

-- First tier whose limit >= headcount (tiers are already ascending); NULL if none.
CREATE OR REPLACE FUNCTION public.terms_pick_price(p_tiers jsonb, p_headcount integer)
RETURNS numeric
LANGUAGE sql IMMUTABLE
AS $$
  SELECT (e.value->>'price')::numeric
  FROM   jsonb_array_elements(p_tiers) WITH ORDINALITY e(value, ord)
  WHERE  (e.value->>'up_to')::numeric >= p_headcount
  ORDER  BY ord
  LIMIT  1
$$;

-- ── 3. Tables ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.client_commercial_terms (
  id                        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                    UUID        NOT NULL DEFAULT public.current_org_id()
                                        REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id                 UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  recurring_type            TEXT        NOT NULL CHECK (recurring_type IN ('mmc','amc')),
  headcount                 INTEGER     NOT NULL CHECK (headcount > 0),
  tiers                     JSONB       NOT NULL CHECK (public.terms_tiers_valid(tiers)),
  selected_price            NUMERIC     NOT NULL CHECK (selected_price >= 0),
  otc_amount                NUMERIC     NOT NULL DEFAULT 0 CHECK (otc_amount >= 0),
  start_date                DATE        NOT NULL,
  lock_months               INTEGER     NOT NULL CHECK (lock_months > 0),
  increase_percent          NUMERIC     NOT NULL CHECK (increase_percent >= 0 AND increase_percent <= 100),
  billing_frequency_months  INTEGER     NOT NULL CHECK (billing_frequency_months > 0),
  payment_due_days          INTEGER     NOT NULL DEFAULT 0 CHECK (payment_due_days >= 0),
  advance_percent           NUMERIC     CHECK (advance_percent IS NULL OR (advance_percent >= 0 AND advance_percent <= 100)),
  payment_note              TEXT,
  price_review_date         DATE        NOT NULL,
  status                    TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded')),
  created_by                TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS client_terms_one_active_idx
  ON public.client_commercial_terms (client_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS client_terms_org_idx    ON public.client_commercial_terms (org_id);
CREATE INDEX IF NOT EXISTS client_terms_client_idx ON public.client_commercial_terms (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS client_terms_review_idx ON public.client_commercial_terms (org_id, price_review_date) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.client_commercial_terms_history (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id()
                          REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id   UUID        NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  terms_id    UUID        REFERENCES public.client_commercial_terms(id) ON DELETE SET NULL,
  action      TEXT        NOT NULL CHECK (action IN ('created','edited','price_increase_applied')),
  actor       TEXT        NOT NULL DEFAULT '',
  actor_id    TEXT,
  old_values  JSONB,
  new_values  JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_terms_hist_client_idx ON public.client_commercial_terms_history (client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS client_terms_hist_org_idx    ON public.client_commercial_terms_history (org_id);

CREATE OR REPLACE FUNCTION public.client_terms_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;
DROP TRIGGER IF EXISTS client_terms_updated_at ON public.client_commercial_terms;
CREATE TRIGGER client_terms_updated_at
  BEFORE UPDATE ON public.client_commercial_terms
  FOR EACH ROW EXECUTE FUNCTION public.client_terms_set_updated_at();

DROP TRIGGER IF EXISTS client_terms_fill_org ON public.client_commercial_terms;
CREATE TRIGGER client_terms_fill_org
  BEFORE INSERT ON public.client_commercial_terms
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');
DROP TRIGGER IF EXISTS client_terms_hist_fill_org ON public.client_commercial_terms_history;
CREATE TRIGGER client_terms_hist_fill_org
  BEFORE INSERT ON public.client_commercial_terms_history
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('actor_id');

-- ── 4. Role helpers (same rules as the clients policies in 032) ────────────
-- SECURITY DEFINER only so they can read clients/profiles for the check; they
-- return a boolean about the CALLER (auth.uid()) and nothing else.
CREATE OR REPLACE FUNCTION public.can_write_client(p_client UUID)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = p_client
      AND c.org_id = public.current_org_id()
      AND public.is_org_member(c.org_id)
      AND (
        public.current_org_role() IN ('Admin', 'AGM')
        OR c.owner_id = auth.uid()::text
        OR c.assignee = (SELECT p.name FROM public.profiles p WHERE p.id = auth.uid())
        OR (
          public.current_org_role() = 'Manager'
          AND (
            c.owner_id IN (SELECT v.profile_id::text FROM public.get_visible_profile_ids(auth.uid()) v)
            OR c.assignee IN (SELECT p.name FROM public.profiles p
                              WHERE p.id IN (SELECT v.profile_id FROM public.get_visible_profile_ids(auth.uid()) v))
          )
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_delete_client(p_client UUID)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = p_client
      AND c.org_id = public.current_org_id()
      AND public.is_org_member(c.org_id)
      AND (public.current_org_role() IN ('Admin', 'AGM') OR c.owner_id = auth.uid()::text)
  )
$$;

-- Supabase's default privileges grant EXECUTE to anon/authenticated on every new
-- function, and REVOKE ... FROM PUBLIC does not remove those direct grants, so anon
-- is revoked by name. Grants for ALL functions in this file are in section 7c.


-- ── 5. RLS (042 pattern: RESTRICTIVE tenant + role-scoped; no open writes) ─
ALTER TABLE public.client_commercial_terms         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_commercial_terms_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_commercial_terms_tenant_isolation ON public.client_commercial_terms;
CREATE POLICY client_commercial_terms_tenant_isolation
  ON public.client_commercial_terms AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS client_commercial_terms_history_tenant_isolation ON public.client_commercial_terms_history;
CREATE POLICY client_commercial_terms_history_tenant_isolation
  ON public.client_commercial_terms_history AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS "Terms SELECT — org members" ON public.client_commercial_terms;
CREATE POLICY "Terms SELECT — org members" ON public.client_commercial_terms FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));
DROP POLICY IF EXISTS "Terms INSERT — client editors" ON public.client_commercial_terms;
CREATE POLICY "Terms INSERT — client editors" ON public.client_commercial_terms FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
DROP POLICY IF EXISTS "Terms UPDATE — client editors" ON public.client_commercial_terms;
CREATE POLICY "Terms UPDATE — client editors" ON public.client_commercial_terms FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.can_write_client(client_id))
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
DROP POLICY IF EXISTS "Terms DELETE — admin or owner" ON public.client_commercial_terms;
CREATE POLICY "Terms DELETE — admin or owner" ON public.client_commercial_terms FOR DELETE
  USING (org_id = public.current_org_id() AND public.can_delete_client(client_id));

DROP POLICY IF EXISTS "Terms history SELECT — org members" ON public.client_commercial_terms_history;
CREATE POLICY "Terms history SELECT — org members" ON public.client_commercial_terms_history FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));
DROP POLICY IF EXISTS "Terms history INSERT — client editors" ON public.client_commercial_terms_history;
CREATE POLICY "Terms history INSERT — client editors" ON public.client_commercial_terms_history FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
-- No UPDATE / DELETE policy on history: append-only.

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_commercial_terms         TO authenticated;
GRANT SELECT, INSERT                 ON public.client_commercial_terms_history TO authenticated;

-- ── 6. Internal worker: write one terms version + history + reminders ─────
-- Internal worker. SECURITY INVOKER, so the signed-in user runs it (called by
-- save_client_terms / convert_lead_to_client) and needs EXECUTE; anon and PUBLIC do not.
-- p_terms keys: recurring_type, headcount, tiers, otc_amount, start_date,
--   lock_months, increase_percent, billing_frequency_months, payment_due_days,
--   advance_percent, payment_note.   p_reminders: [{title, due_date}]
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
  r          JSONB;
BEGIN
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;
  IF NOT public.can_write_client(p_client_id) THEN
    RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.';
  END IF;
  IF NOT public.terms_tiers_valid(p_terms->'tiers') THEN
    RAISE EXCEPTION 'BAD_TIERS: price tiers must be ascending whole-number limits with prices of 0 or more.';
  END IF;
  v_price := public.terms_pick_price(p_terms->'tiers', v_hc);
  IF v_price IS NULL THEN
    RAISE EXCEPTION 'NO_TIER: no price tier covers % employees.', v_hc;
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
    payment_due_days, advance_percent, payment_note, price_review_date, status, created_by
  ) VALUES (
    v_client.org_id, p_client_id, v_type, v_hc, p_terms->'tiers', v_price,
    COALESCE((p_terms->>'otc_amount')::numeric, 0),
    v_start, v_lock, (p_terms->>'increase_percent')::numeric,
    (p_terms->>'billing_frequency_months')::integer,
    COALESCE((p_terms->>'payment_due_days')::integer, 0),
    NULLIF(p_terms->>'advance_percent', '')::numeric,
    NULLIF(p_terms->>'payment_note', ''),
    (v_start + make_interval(months => v_lock))::date,
    'active', v_actor
  ) RETURNING * INTO v_new;

  INSERT INTO public.client_commercial_terms_history (org_id, client_id, terms_id, action, actor, actor_id, old_values, new_values)
  VALUES (v_client.org_id, p_client_id, v_new.id, p_action, v_actor, auth.uid()::text,
          CASE WHEN v_old.id IS NULL THEN NULL ELSE to_jsonb(v_old) - 'org_id' END,
          to_jsonb(v_new) - 'org_id');

  -- The client row keeps what the existing Clients screens read (monthly fee,
  -- headcount, OTC) so list totals stay consistent. AMC is stored per month.
  UPDATE public.clients SET
    headcount     = v_hc,
    pricing_model = 'fixed',
    fixed_fee     = CASE WHEN v_type = 'amc' THEN round(v_price / 12) ELSE v_price END,
    otc           = NULLIF(v_new.otc_amount, 0)
  WHERE id = p_client_id;

  -- Reminders: open price-review tasks go, completed stay, then recreate.
  DELETE FROM public.tasks
   WHERE related_type = 'Client' AND related_id = p_client_id::text
     AND 'price_review' = ANY (tags) AND status <> 'Completed';

  IF p_reminders IS NOT NULL AND jsonb_typeof(p_reminders) = 'array' THEN
    FOR r IN SELECT value FROM jsonb_array_elements(p_reminders) LOOP
      INSERT INTO public.tasks (org_id, title, description, status, priority, due_date, assignee,
                                related_type, related_id, related_label, tags, type, created_by)
      VALUES (v_client.org_id, left(r->>'title', 300),
              'Tell the client about the new price. Use “Copy client message” on the client page.',
              'Todo', 'High', (r->>'due_date')::date, COALESCE(v_client.assignee, v_actor),
              'Client', p_client_id::text, COALESCE(v_client.name, ''),
              array_append(ARRAY[]::text[], 'price_review'), 'Follow-up', v_actor);
    END LOOP;
  END IF;

  RETURN v_new;
END;
$$;

-- ── 7. Public RPCs ─────────────────────────────────────────────────────────
-- Add or edit terms on an existing client.
CREATE OR REPLACE FUNCTION public.save_client_terms(p_client_id UUID, p_terms JSONB, p_reminders JSONB)
RETURNS public.client_commercial_terms
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE v_had BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.client_commercial_terms WHERE client_id = p_client_id AND status = 'active') INTO v_had;
  RETURN public._write_client_terms(p_client_id, p_terms, p_reminders, CASE WHEN v_had THEN 'edited' ELSE 'created' END);
END;
$$;

-- Apply the price increase: new active version at the increased price (tiers
-- raised by the same %), starting on the review date; open reminders cleared.
-- Before the review date only an Admin may do it.
CREATE OR REPLACE FUNCTION public.apply_price_increase(p_client_id UUID)
RETURNS public.client_commercial_terms
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_old   public.client_commercial_terms%ROWTYPE;
  v_new   public.client_commercial_terms%ROWTYPE;
  v_tiers JSONB;
  v_actor TEXT;
  v_start DATE;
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

  SELECT jsonb_agg(jsonb_build_object('up_to', (e.value->>'up_to')::numeric,
                                      'price', round((e.value->>'price')::numeric * (1 + v_old.increase_percent / 100)))
                   ORDER BY e.ord)
    INTO v_tiers
    FROM jsonb_array_elements(v_old.tiers) WITH ORDINALITY e(value, ord);

  v_start := v_old.price_review_date;
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id;
  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  UPDATE public.client_commercial_terms SET status = 'superseded' WHERE id = v_old.id;

  INSERT INTO public.client_commercial_terms (
    org_id, client_id, recurring_type, headcount, tiers, selected_price, otc_amount,
    start_date, lock_months, increase_percent, billing_frequency_months,
    payment_due_days, advance_percent, payment_note, price_review_date, status, created_by
  ) VALUES (
    v_old.org_id, p_client_id, v_old.recurring_type, v_old.headcount, v_tiers,
    public.terms_pick_price(v_tiers, v_old.headcount), 0,
    v_start, v_old.lock_months, v_old.increase_percent, v_old.billing_frequency_months,
    v_old.payment_due_days, v_old.advance_percent, v_old.payment_note,
    (v_start + make_interval(months => v_old.lock_months))::date, 'active', v_actor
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

-- Convert a lead to a client in ONE transaction.
-- p_client: name, modules(text[] as json), assignee, contact_id, notes, status.
-- Raises ALREADY_CONVERTED:<client id>, LEAD_NOT_FOUND, LEAD_LOST (needs p_force),
-- LEAD_NOT_UPDATABLE (caller cannot set the lead's status) — each rolls back everything.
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
  v_price   NUMERIC;
  v_type    TEXT := lower(p_terms->>'recurring_type');
  v_mods    TEXT[];
BEGIN
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND: lead not found or not visible.'; END IF;

  SELECT id INTO v_exist FROM public.clients WHERE lead_id = p_lead_id LIMIT 1;
  IF v_exist IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_CONVERTED:%', v_exist; END IF;

  IF v_lead.status = 'lost' AND NOT COALESCE(p_force, false) THEN
    RAISE EXCEPTION 'LEAD_LOST: this lead is Cancelled / Lost. Confirm to convert it anyway.';
  END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;
  SELECT COALESCE(array_agg(m), ARRAY[]::text[]) INTO v_mods
    FROM jsonb_array_elements_text(COALESCE(p_client->'modules', '[]'::jsonb)) m;

  v_price := public.terms_pick_price(p_terms->'tiers', (p_terms->>'headcount')::integer);

  INSERT INTO public.clients (
    name, modules, assignee, contact_id, lead_id, status, currency, headcount,
    pricing_model, fixed_fee, otc, notes, created_by, owner_id
  ) VALUES (
    NULLIF(p_client->>'name', ''), v_mods, NULLIF(p_client->>'assignee', ''),
    NULLIF(p_client->>'contact_id', '')::uuid, p_lead_id, 'Active', 'BDT',
    (p_terms->>'headcount')::integer, 'fixed',
    CASE WHEN v_price IS NULL THEN NULL WHEN v_type = 'amc' THEN round(v_price / 12) ELSE v_price END,
    NULLIF(COALESCE((p_terms->>'otc_amount')::numeric, 0), 0),
    NULLIF(p_client->>'notes', ''), v_actor, auth.uid()::text
  ) RETURNING * INTO v_client;

  v_terms := public._write_client_terms(v_client.id, p_terms, p_reminders, 'created');

  UPDATE public.leads SET status = 'onboarded' WHERE id = p_lead_id;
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

-- ── 7c. Function privileges (every function this file creates) ─────────────
-- Nobody but signed-in users: PUBLIC and anon are revoked, authenticated is granted
-- the ones a browser session (or a policy / CHECK / SECURITY INVOKER caller) must run.
REVOKE ALL ON FUNCTION public.terms_tiers_valid(jsonb)                                       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.terms_pick_price(jsonb, integer)                               FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.client_terms_set_updated_at()                                  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_write_client(uuid)                                         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_delete_client(uuid)                                        FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._write_client_terms(uuid, jsonb, jsonb, text)                  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_client_terms(uuid, jsonb, jsonb)                          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_price_increase(uuid)                                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.terms_tiers_valid(jsonb)                                    TO authenticated;  -- CHECK constraint + RPCs
GRANT EXECUTE ON FUNCTION public.terms_pick_price(jsonb, integer)                            TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_client(uuid)                                      TO authenticated;  -- RLS policies
GRANT EXECUTE ON FUNCTION public.can_delete_client(uuid)                                     TO authenticated;
GRANT EXECUTE ON FUNCTION public._write_client_terms(uuid, jsonb, jsonb, text)               TO authenticated;  -- called by the RPCs as the user
GRANT EXECUTE ON FUNCTION public.save_client_terms(uuid, jsonb, jsonb)                       TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_price_increase(uuid)                                  TO authenticated;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) TO authenticated;
-- client_terms_set_updated_at() is a trigger function: no caller needs EXECUTE.

COMMENT ON TABLE public.client_commercial_terms IS
  'step109. One active version per client (partial unique index); older versions superseded.';

-- ── 7b. One client per lead, enforced by the database ─────────────────────
-- Closes the two-tabs race. Skipped (with a NOTICE) if duplicates already exist.
DO $$
BEGIN
  IF EXISTS (SELECT lead_id FROM public.clients WHERE lead_id IS NOT NULL GROUP BY lead_id HAVING count(*) > 1) THEN
    RAISE NOTICE '050: some leads already have more than one client; unique index clients_one_per_lead_idx NOT created. Clean those up, then re-run.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS clients_one_per_lead_idx ON public.clients (lead_id) WHERE lead_id IS NOT NULL;
  END IF;
END $$;

-- ── 8. Post-check ──────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.client_commercial_terms') IS NULL
     OR to_regclass('public.client_commercial_terms_history') IS NULL
     OR to_regprocedure('public.convert_lead_to_client(uuid,jsonb,jsonb,jsonb,text,boolean)') IS NULL THEN
    RAISE EXCEPTION '050 did not apply completely. Rolled back.';
  END IF;
  RAISE NOTICE '050: applied.';
END $$;

COMMIT;
