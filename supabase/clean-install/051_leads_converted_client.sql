-- ═══════════════════════════════════════════════════════════════════════════
-- 051 — CONVERTED LEADS LEAVE THE LEADS SECTION   (step113)
-- Accord CRM
-- ═══════════════════════════════════════════════════════════════════════════
-- Run once in Supabase → SQL Editor, after 050. Idempotent and transactional.
-- Does NOT change any RLS policy, grant, role or custom_access_token_hook.
--
-- ADDS
--   leads.converted_client_id   uuid NULL, FK clients(id) ON DELETE SET NULL
--   leads.converted_at          timestamptz NULL
--   leads_org_converted_idx     (org_id, converted_client_id)
--   BACKFILL                    from clients.lead_id; those leads become 'onboarded'
--   convert_lead_to_client()    now also sets both columns, same transaction
--                               (still SECURITY INVOKER, same signature)
--   clients_return_lead()       BEFORE DELETE trigger on clients: the lead goes back
--                               to 'active' (the FK then clears converted_client_id)
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Pre-check ───────────────────────────────────────────────────────────
DO $$
DECLARE
  missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.clients') IS NULL THEN missing := array_append(missing, 'table clients (032)'); END IF;
  IF to_regclass('public.leads')   IS NULL THEN missing := array_append(missing, 'table leads (003)'); END IF;
  IF to_regclass('public.client_commercial_terms') IS NULL THEN missing := array_append(missing, 'table client_commercial_terms (050)'); END IF;
  IF to_regprocedure('public.convert_lead_to_client(uuid,jsonb,jsonb,jsonb,text,boolean)') IS NULL THEN missing := array_append(missing, 'convert_lead_to_client() (050)'); END IF;
  IF to_regprocedure('public._write_client_terms(uuid,jsonb,jsonb,text)') IS NULL THEN missing := array_append(missing, '_write_client_terms() (050)'); END IF;
  IF cardinality(missing) > 0 THEN
    RAISE EXCEPTION '051 needs these first: %. Run the earlier migrations, then re-run this one.', array_to_string(missing, ', ');
  END IF;
END;
$$;

-- ── 2. Columns, FK, index ──────────────────────────────────────────────────
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS converted_client_id UUID NULL;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_converted_client_id_fkey' AND conrelid = 'public.leads'::regclass) THEN
    ALTER TABLE public.leads
      ADD CONSTRAINT leads_converted_client_id_fkey
      FOREIGN KEY (converted_client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS leads_org_converted_idx ON public.leads (org_id, converted_client_id);

-- ── 3. Backfill from clients.lead_id ───────────────────────────────────────
DO $$
DECLARE
  v_linked INTEGER;
  v_status INTEGER;
BEGIN
  WITH src AS (
    SELECT DISTINCT ON (c.lead_id) c.lead_id, c.id AS client_id, c.created_at
      FROM public.clients c
     WHERE c.lead_id IS NOT NULL
     ORDER BY c.lead_id, c.created_at ASC
  )
  UPDATE public.leads l
     SET converted_client_id = src.client_id,
         converted_at        = COALESCE(l.converted_at, src.created_at, now())
    FROM src
   WHERE l.id = src.lead_id AND l.converted_client_id IS NULL;
  GET DIAGNOSTICS v_linked = ROW_COUNT;

  UPDATE public.leads SET status = 'onboarded'
   WHERE converted_client_id IS NOT NULL AND status IS DISTINCT FROM 'onboarded';
  GET DIAGNOSTICS v_status = ROW_COUNT;

  RAISE NOTICE '051: backfill linked % lead(s) to their client; % of them were set to Onboarded.', v_linked, v_status;
END $$;

-- ── 4. convert_lead_to_client: also records the link ───────────────────────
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

  SELECT COALESCE(v_lead.converted_client_id, (SELECT id FROM public.clients WHERE lead_id = p_lead_id LIMIT 1)) INTO v_exist;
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

-- ── 5. Client deleted → lead returns to Active ─────────────────────────────
-- SECURITY INVOKER: runs as the deleting user under the existing leads UPDATE
-- policy. The ON DELETE SET NULL FK clears converted_client_id right after.
CREATE OR REPLACE FUNCTION public.clients_return_lead()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  UPDATE public.leads
     SET status = 'active', converted_at = NULL
   WHERE converted_client_id = OLD.id AND status = 'onboarded';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS clients_return_lead_trg ON public.clients;
CREATE TRIGGER clients_return_lead_trg
  BEFORE DELETE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_return_lead();

-- ── 6. Function privileges (everything this file creates or replaces) ──────
REVOKE ALL ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client(uuid, jsonb, jsonb, jsonb, text, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.clients_return_lead() FROM PUBLIC, anon;
-- clients_return_lead() is a trigger function: no caller needs EXECUTE.

COMMENT ON COLUMN public.leads.converted_client_id IS
  'step113. Set when the lead is converted; converted leads are hidden from the Leads section.';

-- ── 7. Post-check ──────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='converted_client_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='converted_at')
     OR to_regclass('public.leads_org_converted_idx') IS NULL THEN
    RAISE EXCEPTION '051 did not apply completely. Rolled back.';
  END IF;
  RAISE NOTICE '051: applied.';
END $$;

COMMIT;
