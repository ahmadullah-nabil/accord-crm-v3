-- ═══════════════════════════════════════════════════════════════════════════
-- 058 · Client offboarding, reactivation, delete rule                      (step117b)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 057b. Safe to re-run. One transaction. No existing migration is edited. No client is changed.
-- Run supabase/verification/058_preview.sql FIRST (read only), and 058_state.sql AFTER.
--
--   A  client_offboardings      one row per time a client left: reason, note, left_on, who, when; reactivated_at / _by when it
--                               came back. Final except the reactivated_* columns. Never deleted by users.
--   B  clients.status           'Offboarded' (the existing free-text status column; nothing new on clients). The value can only be
--                               set or cleared by offboard_client() / reactivate_client() (a trigger refuses a hand edit or an import).
--   C  offboard_client()        one transaction: row + status + closes the client's open tasks/reminders + History lines.
--   D  reactivate_client()      one transaction: closes the offboarding, status back to 'Active', new contract start / term / end on
--                               the client, a NEW commercial-terms version copied from the last one (old versions and the terms
--                               history are never edited), History line.
--   E  client_delete_allowed()  the delete rule. The clients DELETE policy now calls it: Admin only, client created in the last
--                               14 days, never offboarded. The app asks the same function before it shows Delete.
--
-- Both RPCs are SECURITY INVOKER (like 050/052/057): every statement runs under the caller's own RLS. A task the caller may not
-- update is therefore not closed; the History line says how many were.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Pre-check + baseline ────────────────────────────────────────────────
CREATE TEMP TABLE _058_baseline ON COMMIT DROP AS
  SELECT (SELECT count(*) FROM public.clients) AS clients,
         (SELECT count(*) FROM public.clients WHERE status IS DISTINCT FROM 'Offboarded') AS not_offboarded,
         (SELECT count(*) FROM public.client_commercial_terms) AS terms,
         (SELECT count(*) FROM public.client_commercial_terms_history) AS terms_history;

DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regprocedure('public.current_org_id()')    IS NULL THEN missing := array_append(missing, 'current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)') IS NULL THEN missing := array_append(missing, 'is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')  IS NULL THEN missing := array_append(missing, 'current_org_role() (022)'); END IF;
  IF to_regprocedure('public.can_write_client(uuid)') IS NULL THEN missing := array_append(missing, 'can_write_client(uuid) (050)'); END IF;
  IF to_regclass('public.organizations')  IS NULL THEN missing := array_append(missing, 'table organizations'); END IF;
  IF to_regclass('public.clients')        IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF to_regclass('public.tasks')          IS NULL THEN missing := array_append(missing, 'table tasks (004)'); END IF;
  IF to_regclass('public.activities')     IS NULL THEN missing := array_append(missing, 'table activities (006)'); END IF;
  IF to_regclass('public.client_commercial_terms')         IS NULL THEN missing := array_append(missing, 'table client_commercial_terms (050)'); END IF;
  IF to_regclass('public.client_commercial_terms_history') IS NULL THEN missing := array_append(missing, 'table client_commercial_terms_history (050)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='clients' AND column_name='contract_end_date')
    THEN missing := array_append(missing, 'clients.contract_end_date (052)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '058 cannot run: missing prerequisite(s): %. Run the earlier migrations first. Nothing was changed.', array_to_string(missing, '; ');
  END IF;
END $$;

-- ── 2. Table ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.client_offboardings (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE RESTRICT,
  client_id       UUID        NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  reason          TEXT        NOT NULL CHECK (btrim(reason) <> ''),
  reason_note     TEXT,
  left_on         DATE        NOT NULL,
  created_by      TEXT        NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  reactivated_at  TIMESTAMPTZ,
  reactivated_by  TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS client_offboardings_one_open_idx ON public.client_offboardings (client_id) WHERE reactivated_at IS NULL;
CREATE INDEX IF NOT EXISTS client_offboardings_org_idx    ON public.client_offboardings (org_id, left_on DESC);
CREATE INDEX IF NOT EXISTS client_offboardings_client_idx ON public.client_offboardings (client_id, created_at DESC);

-- Final except reactivated_*: once reactivated nothing changes any more, and a reactivation is set once.
CREATE OR REPLACE FUNCTION public.client_offboardings_final()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF (NEW.id, NEW.org_id, NEW.client_id, NEW.reason, NEW.reason_note, NEW.left_on, NEW.created_by, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.org_id, OLD.client_id, OLD.reason, OLD.reason_note, OLD.left_on, OLD.created_by, OLD.created_at) THEN
    RAISE EXCEPTION 'FINAL: an offboarding record cannot be edited; only its reactivation is recorded.';
  END IF;
  IF OLD.reactivated_at IS NOT NULL AND (NEW.reactivated_at, NEW.reactivated_by) IS DISTINCT FROM (OLD.reactivated_at, OLD.reactivated_by) THEN
    RAISE EXCEPTION 'FINAL: this offboarding was already reactivated.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS client_offboardings_final_trg ON public.client_offboardings;
CREATE TRIGGER client_offboardings_final_trg
  BEFORE UPDATE ON public.client_offboardings
  FOR EACH ROW EXECUTE FUNCTION public.client_offboardings_final();

-- ── 3. RLS and grants ──────────────────────────────────────────────────────
ALTER TABLE public.client_offboardings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_offboardings_tenant_isolation ON public.client_offboardings;
CREATE POLICY client_offboardings_tenant_isolation ON public.client_offboardings AS RESTRICTIVE FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS client_offboardings_select ON public.client_offboardings;
CREATE POLICY client_offboardings_select ON public.client_offboardings FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id));

DROP POLICY IF EXISTS client_offboardings_insert ON public.client_offboardings;
CREATE POLICY client_offboardings_insert ON public.client_offboardings FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));

DROP POLICY IF EXISTS client_offboardings_update ON public.client_offboardings;
CREATE POLICY client_offboardings_update ON public.client_offboardings FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.can_write_client(client_id))
  WITH CHECK (org_id = public.current_org_id() AND public.can_write_client(client_id));
-- No DELETE policy, on purpose.

REVOKE ALL ON public.client_offboardings FROM PUBLIC, anon;
REVOKE ALL ON public.client_offboardings FROM authenticated;
GRANT SELECT, INSERT ON public.client_offboardings TO authenticated;
GRANT UPDATE (reactivated_at, reactivated_by) ON public.client_offboardings TO authenticated;

-- ── 4. 'Offboarded' can only come from the two functions ───────────────────
CREATE OR REPLACE FUNCTION public.clients_offboard_status_guard()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_new BOOLEAN := NEW.status IS NOT DISTINCT FROM 'Offboarded';
  v_old BOOLEAN := (TG_OP = 'UPDATE') AND (OLD.status IS NOT DISTINCT FROM 'Offboarded');
BEGIN
  IF v_new <> v_old AND COALESCE(current_setting('app.offboarding', true), '') <> 'on' THEN
    RAISE EXCEPTION 'USE_OFFBOARD: the Offboarded status is set by Offboard client and cleared by Reactivate, not edited by hand.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS clients_offboard_status_guard_trg ON public.clients;
CREATE TRIGGER clients_offboard_status_guard_trg
  BEFORE INSERT OR UPDATE OF status ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_offboard_status_guard();

-- ── 5. The delete rule ─────────────────────────────────────────────────────
-- Admin only, created in the last 14 days, never offboarded. SECURITY DEFINER so it can look at offboardings whatever the
-- caller's own policies say; it answers about the CALLER (auth.uid / JWT org) and one client, nothing else.
CREATE OR REPLACE FUNCTION public.client_delete_allowed(p_client UUID)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients c
     WHERE c.id = p_client
       AND c.org_id = public.current_org_id()
       AND public.is_org_member(c.org_id)
       AND public.current_org_role() = 'Admin'
       AND c.created_at > now() - interval '14 days'
       AND NOT EXISTS (SELECT 1 FROM public.client_offboardings o WHERE o.client_id = c.id)
  )
$$;

DROP POLICY IF EXISTS "Clients DELETE — admin or owner" ON public.clients;
DROP POLICY IF EXISTS "Clients DELETE — admin, new, never offboarded" ON public.clients;
CREATE POLICY "Clients DELETE — admin, new, never offboarded"
  ON public.clients FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id) AND public.client_delete_allowed(id));

-- ── 6. offboard_client ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.offboard_client(p_client_id UUID, p_reason TEXT, p_left_on DATE, p_note TEXT DEFAULT NULL)
RETURNS public.client_offboardings
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client  public.clients%ROWTYPE;
  v_row     public.client_offboardings%ROWTYPE;
  v_actor   TEXT;
  v_today   DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_closed  INTEGER;
  v_reason  TEXT := btrim(COALESCE(p_reason, ''));
  v_note    TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;
  IF v_client.org_id IS DISTINCT FROM public.current_org_id() THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;
  IF NOT public.can_write_client(p_client_id) THEN RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.'; END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'REASON_REQUIRED: choose why the client left.'; END IF;
  IF p_left_on IS NULL THEN RAISE EXCEPTION 'DATE_REQUIRED: enter the date the client left.'; END IF;
  IF p_left_on > v_today THEN RAISE EXCEPTION 'DATE_IN_FUTURE: the date the client left cannot be after today.'; END IF;
  IF v_client.status IS NOT DISTINCT FROM 'Offboarded'
     OR EXISTS (SELECT 1 FROM public.client_offboardings WHERE client_id = p_client_id AND reactivated_at IS NULL) THEN
    RAISE EXCEPTION 'ALREADY_OFFBOARDED: this client is already offboarded.';
  END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  INSERT INTO public.client_offboardings (org_id, client_id, reason, reason_note, left_on, created_by)
  VALUES (v_client.org_id, p_client_id, v_reason, v_note, p_left_on, v_actor)
  RETURNING * INTO v_row;

  PERFORM set_config('app.offboarding', 'on', true);
  UPDATE public.clients SET status = 'Offboarded' WHERE id = p_client_id;
  PERFORM set_config('app.offboarding', '', true);

  -- Open tasks and reminders of this client are closed (the browser's invoice scan and the 90/60/30 reminders skip offboarded clients).
  UPDATE public.tasks
     SET status = 'Completed',
         completed_at = v_today,
         description = CASE WHEN COALESCE(description, '') = '' THEN 'Closed: client offboarded' ELSE description || E'\n\nClosed: client offboarded' END
   WHERE related_type = 'Client' AND related_id = p_client_id::text AND status <> 'Completed';
  GET DIAGNOSTICS v_closed = ROW_COUNT;

  INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail, entity_type, entity_id, entity_label, occurred_at, metadata)
  VALUES (v_client.org_id, 'client_offboarded', v_actor, auth.uid()::text, 'Offboarded: ' || v_reason,
          COALESCE(v_client.name, ''),
          'Left on ' || to_char(p_left_on, 'FMDD Mon YYYY') || COALESCE('. ' || v_note, ''),
          'client', p_client_id::text, COALESCE(v_client.name, ''), now(),
          jsonb_build_object('offboarding_id', v_row.id, 'reason', v_reason, 'left_on', p_left_on, 'note', v_note, 'closed_tasks', v_closed));

  IF v_closed > 0 THEN
    INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail, entity_type, entity_id, entity_label, occurred_at, metadata)
    VALUES (v_client.org_id, 'client_offboarded', 'System', NULL,
            'closed ' || v_closed || ' open ' || CASE WHEN v_closed = 1 THEN 'reminder or task' ELSE 'reminders and tasks' END,
            COALESCE(v_client.name, ''), 'client offboarded',
            'client', p_client_id::text, COALESCE(v_client.name, ''), now(),
            jsonb_build_object('offboarding_id', v_row.id, 'system', true));
  END IF;

  RETURN v_row;
END;
$$;

-- ── 7. reactivate_client ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.reactivate_client(p_client_id UUID, p_contract_start DATE, p_term INTEGER, p_note TEXT DEFAULT NULL)
RETURNS public.client_offboardings
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client  public.clients%ROWTYPE;
  v_row     public.client_offboardings%ROWTYPE;
  v_old     public.client_commercial_terms%ROWTYPE;
  v_new     public.client_commercial_terms%ROWTYPE;
  v_actor   TEXT;
  v_end     DATE;
  v_note    TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_has_old BOOLEAN;
BEGIN
  SELECT * INTO v_client FROM public.clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND OR v_client.org_id IS DISTINCT FROM public.current_org_id() THEN RAISE EXCEPTION 'CLIENT_NOT_FOUND: client not found or not visible.'; END IF;
  IF NOT public.can_write_client(p_client_id) THEN RAISE EXCEPTION 'NOT_ALLOWED: you cannot edit this client.'; END IF;
  IF p_contract_start IS NULL THEN RAISE EXCEPTION 'START_REQUIRED: enter the new contract start date.'; END IF;
  IF p_term IS NULL OR p_term < 1 OR p_term > 120 THEN RAISE EXCEPTION 'TERM_REQUIRED: choose the contract term (1 to 120 months).'; END IF;

  SELECT * INTO v_row FROM public.client_offboardings WHERE client_id = p_client_id AND reactivated_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_OFFBOARDED: this client is not offboarded.'; END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;
  v_end := ((p_contract_start + make_interval(months => p_term))::date - 1);

  UPDATE public.client_offboardings SET reactivated_at = now(), reactivated_by = v_actor WHERE id = v_row.id
  RETURNING * INTO v_row;

  PERFORM set_config('app.offboarding', 'on', true);
  UPDATE public.clients
     SET status = 'Active', contract_start_date = p_contract_start, term_months = p_term, contract_end_date = v_end
   WHERE id = p_client_id;
  PERFORM set_config('app.offboarding', '', true);

  -- A NEW terms version from the last one (its commercial terms carried over, dated from the new start). Old versions and the
  -- terms history are never edited: the active one becomes 'superseded' exactly as a normal terms save does.
  SELECT * INTO v_old FROM public.client_commercial_terms
   WHERE client_id = p_client_id ORDER BY (status = 'active') DESC, created_at DESC LIMIT 1;
  v_has_old := FOUND;
  IF v_has_old THEN
    UPDATE public.client_commercial_terms SET status = 'superseded' WHERE client_id = p_client_id AND status = 'active';
    INSERT INTO public.client_commercial_terms
      SELECT (jsonb_populate_record(NULL::public.client_commercial_terms,
                to_jsonb(v_old) || jsonb_build_object(
                  'id', gen_random_uuid(), 'status', 'active', 'start_date', p_contract_start, 'lock_months', p_term,
                  'price_review_date', (p_contract_start + make_interval(months => p_term))::date,
                  'otc_amount', 0, 'otc_waived', false, 'otc_plan', NULL, 'created_by', v_actor,
                  'created_at', now(), 'updated_at', now()))).*
    RETURNING * INTO v_new;
    INSERT INTO public.client_commercial_terms_history (org_id, client_id, terms_id, action, actor, actor_id, old_values, new_values)
    VALUES (v_client.org_id, p_client_id, v_new.id, 'created', v_actor, auth.uid()::text,
            to_jsonb(v_old) - 'org_id', to_jsonb(v_new) - 'org_id');
  END IF;

  INSERT INTO public.activities (org_id, type, actor, actor_id, action, subject, detail, entity_type, entity_id, entity_label, occurred_at, metadata)
  VALUES (v_client.org_id, 'client_reactivated', v_actor, auth.uid()::text, 'Reactivated',
          COALESCE(v_client.name, ''),
          'New contract from ' || to_char(p_contract_start, 'FMDD Mon YYYY') || ', ' || p_term || ' months, ends ' || to_char(v_end, 'FMDD Mon YYYY')
            || '.' || COALESCE(' ' || v_note, ''),
          'client', p_client_id::text, COALESCE(v_client.name, ''), now(),
          jsonb_build_object('offboarding_id', v_row.id, 'contract_start', p_contract_start, 'term_months', p_term, 'contract_end', v_end,
                             'note', v_note, 'new_terms_id', v_new.id));
  RETURN v_row;
END;
$$;

-- ── 8. Function privileges ─────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.client_delete_allowed(uuid)                       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.offboard_client(uuid, text, date, text)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reactivate_client(uuid, date, integer, text)       FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.client_delete_allowed(uuid)                    TO authenticated;
GRANT EXECUTE ON FUNCTION public.offboard_client(uuid, text, date, text)         TO authenticated;
GRANT EXECUTE ON FUNCTION public.reactivate_client(uuid, date, integer, text)    TO authenticated;
REVOKE ALL ON FUNCTION public.client_offboardings_final()      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clients_offboard_status_guard()  FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.client_offboardings IS 'step117b. One row per time a client left. Final except reactivated_at / reactivated_by. clients.status = ''Offboarded'' while a row is open.';

-- ── 9. Post-check: nothing about existing clients changed ──────────────────
DO $$
DECLARE b RECORD;
BEGIN
  SELECT * INTO b FROM _058_baseline;
  IF b.clients <> (SELECT count(*) FROM public.clients)
     OR b.not_offboarded <> (SELECT count(*) FROM public.clients WHERE status IS DISTINCT FROM 'Offboarded')
     OR b.terms <> (SELECT count(*) FROM public.client_commercial_terms)
     OR b.terms_history <> (SELECT count(*) FROM public.client_commercial_terms_history) THEN
    RAISE EXCEPTION '058 changed existing client data. Rolled back.';
  END IF;
  IF to_regclass('public.client_offboardings') IS NULL OR to_regprocedure('public.offboard_client(uuid,text,date,text)') IS NULL
     OR to_regprocedure('public.reactivate_client(uuid,date,integer,text)') IS NULL OR to_regprocedure('public.client_delete_allowed(uuid)') IS NULL THEN
    RAISE EXCEPTION '058 did not apply completely. Rolled back.';
  END IF;
  RAISE NOTICE '058: applied (% clients, none changed).', b.clients;
END $$;

COMMIT;
