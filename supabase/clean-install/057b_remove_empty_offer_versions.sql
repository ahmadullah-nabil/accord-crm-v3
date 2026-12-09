-- ═══════════════════════════════════════════════════════════════════════════
-- 057b · No empty offer versions                                          (step117a-fix)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 057. Safe to run twice. One transaction. 057 is NOT edited.
-- Run supabase/verification/057b_preview.sql FIRST to see which rows go.
--
-- Why: leads.proposal_version had a default of 'V1' on the live database, so every lead "had proposal data". The 057 backfill
-- (and the app) then stored a version 1 with all dashes for leads that never had an offer. A proposal is sent later in the
-- pipeline; a new lead has NO offer.
--
-- "Offer data" from now on = one_time > 0, or a recurring amount > 0, or rate_per_employee > 0, or a sent date.
-- A pricing mode, a headcount or a proposal label alone is NOT an offer.
--
--   1  leads.proposal_version        default dropped (the column stays).
--   2  empty version rows            deleted, but only when the lead has no other version with data.
--   3  leads.proposal_version        set to NULL for leads left with no version and no offer data.
--   4  revise_lead_offer             refuses an empty offer (EMPTY_OFFER); no v1 from a label / pricing mode alone;
--                                    a change to ONLY the sent date, the label or the note updates the current version in place
--                                    and creates NO new version (any amount, pricing mode, fee type, headcount or billing start does).
--   5  lead_offer_versions           UPDATE is now allowed for exactly three columns (sent_date, proposal_label, change_note) so
--                                    that point 4 works. Prices of a version stay final: the trigger still refuses everything else.
--
-- NOTE on the delete: the "versions are final" trigger fires on UPDATE only (057 says so: DELETE is blocked by the missing
-- grant/policy, not by a trigger). This script runs as the SQL Editor owner, so the delete needs no trigger switched off and
-- the trigger is never disabled here.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. Pre-check ───────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.lead_offer_versions') IS NULL THEN
    RAISE EXCEPTION '057b cannot run: table lead_offer_versions is missing. Run 057_offer_versions_headcount.sql first. Nothing was changed.';
  END IF;
  IF to_regprocedure('public.revise_lead_offer(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION '057b cannot run: function revise_lead_offer is missing. Run 057 first. Nothing was changed.';
  END IF;
END $$;

-- ── 1. No default on leads.proposal_version ────────────────────────────────
ALTER TABLE public.leads ALTER COLUMN proposal_version DROP DEFAULT;

-- ── 2. Delete the empty versions ───────────────────────────────────────────
-- Empty = one_time, recurring_amount and rate_per_employee all null or 0, and no sent date.
-- A lead that has ANY other version with data keeps all of its rows (history is never thinned out).
DO $$
DECLARE v_deleted BIGINT;
BEGIN
  DELETE FROM public.lead_offer_versions v
   WHERE COALESCE(v.one_time, 0) = 0 AND COALESCE(v.recurring_amount, 0) = 0 AND COALESCE(v.rate_per_employee, 0) = 0
     AND v.sent_date IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions o
                      WHERE o.lead_id = v.lead_id AND o.id <> v.id
                        AND (COALESCE(o.one_time, 0) > 0 OR COALESCE(o.recurring_amount, 0) > 0
                             OR COALESCE(o.rate_per_employee, 0) > 0 OR o.sent_date IS NOT NULL));
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RAISE NOTICE '057b: % empty offer version(s) deleted this run.', v_deleted;
END $$;

-- ── 3. Leads left with no version and no offer data: no proposal label ─────
DO $$
DECLARE v_n BIGINT;
BEGIN
  UPDATE public.leads l SET proposal_version = NULL
   WHERE l.proposal_version IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.lead_offer_versions v WHERE v.lead_id = l.id)
     AND COALESCE(l.otc, 0) = 0 AND COALESCE(l.mmc, 0) = 0 AND COALESCE(l.amc, 0) = 0
     AND COALESCE(l.rate_per_employee, 0) = 0 AND l.proposal_sent_date IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE '057b: proposal_version cleared on % lead(s) with no offer.', v_n;
END $$;

-- ── 4a. UPDATE of sent_date / proposal_label / change_note only ────────────
CREATE OR REPLACE FUNCTION public.lead_offer_versions_final()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.id, NEW.org_id, NEW.lead_id, NEW.version, NEW.recurring_type, NEW.one_time, NEW.recurring_amount, NEW.pricing_mode,
      NEW.rate_per_employee, NEW.covers_up_to, NEW.billing_start_offset_months, NEW.created_by, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.org_id, OLD.lead_id, OLD.version, OLD.recurring_type, OLD.one_time, OLD.recurring_amount, OLD.pricing_mode,
      OLD.rate_per_employee, OLD.covers_up_to, OLD.billing_start_offset_months, OLD.created_by, OLD.created_at) THEN
    RAISE EXCEPTION 'VERSIONS_ARE_FINAL: the prices of an offer version cannot be edited. Revise the offer to create the next version.';
  END IF;
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS lead_offer_versions_update ON public.lead_offer_versions;
CREATE POLICY lead_offer_versions_update ON public.lead_offer_versions FOR UPDATE
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_id));
GRANT UPDATE (sent_date, proposal_label, change_note) ON TABLE public.lead_offer_versions TO authenticated;

-- ── 4b. revise_lead_offer, redefined ───────────────────────────────────────
-- Same contract as in 057, plus: EMPTY_OFFER; a version is only ever stored from real offer data; a sent-date / label / note-only
-- change edits the current version in place (and the lead's own columns) instead of creating a new one.
-- In the in-place case a sent_date / label / note that is null or empty in p_offer is IGNORED (it never clears what is stored).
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
  v_in_sent  DATE;
  v_in_label TEXT;
BEGIN
  IF p_offer IS NULL OR jsonb_typeof(p_offer) <> 'object' THEN
    RAISE EXCEPTION 'BAD_OFFER: the offer must be a JSON object.';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND: lead not found or not visible.'; END IF;

  SELECT COALESCE((SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()), '') INTO v_actor;

  SELECT * INTO v_cur FROM public.lead_offer_versions WHERE lead_id = p_lead_id ORDER BY version DESC LIMIT 1;
  v_has := FOUND;

  -- A lead whose own columns hold REAL offer data (a price, a rate or a sent date) but has no version yet: write v1 from them
  -- first (no History line). A proposal label or a pricing mode alone is not offer data.
  IF NOT v_has AND (COALESCE(v_lead.otc, 0) > 0 OR COALESCE(v_lead.mmc, 0) > 0 OR COALESCE(v_lead.amc, 0) > 0
                    OR COALESCE(v_lead.rate_per_employee, 0) > 0 OR v_lead.proposal_sent_date IS NOT NULL) THEN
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
    v_label := NULL;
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
  v_in_sent  := CASE WHEN p_offer ? 'sent_date'      THEN NULLIF(p_offer->>'sent_date', '')::date END;
  v_in_label := CASE WHEN p_offer ? 'proposal_label' THEN NULLIF(btrim(p_offer->>'proposal_label'), '') END;
  IF p_offer ? 'sent_date'      THEN v_sent  := v_in_sent;  END IF;
  IF p_offer ? 'proposal_label' THEN v_label := v_in_label; END IF;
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

  -- An offer with nothing in it is not stored.
  IF COALESCE(v_one, 0) = 0 AND COALESCE(v_rec, 0) = 0 AND COALESCE(v_rate, 0) = 0 AND v_sent IS NULL THEN
    RAISE EXCEPTION 'EMPTY_OFFER: enter a one-time cost, a recurring amount, a rate per employee or the date the proposal was sent. Nothing was saved.';
  END IF;

  IF v_has
     AND v_one   IS NOT DISTINCT FROM v_cur.one_time
     AND v_rec   IS NOT DISTINCT FROM v_cur.recurring_amount
     AND v_rt    IS NOT DISTINCT FROM v_cur.recurring_type
     AND v_pm    IS NOT DISTINCT FROM v_cur.pricing_mode
     AND v_rate  IS NOT DISTINCT FROM v_cur.rate_per_employee
     AND v_cov   IS NOT DISTINCT FROM v_cur.covers_up_to
     AND v_off   IS NOT DISTINCT FROM v_cur.billing_start_offset_months THEN
    -- Nothing that prices the offer changed. Only a sent date / label / note typed in can still be applied, IN PLACE.
    IF (v_in_sent  IS NOT NULL AND v_in_sent  IS DISTINCT FROM v_cur.sent_date)
    OR (v_in_label IS NOT NULL AND v_in_label IS DISTINCT FROM v_cur.proposal_label)
    OR (v_note     IS NOT NULL AND v_note     IS DISTINCT FROM v_cur.change_note) THEN
      UPDATE public.lead_offer_versions SET
        sent_date      = COALESCE(v_in_sent,  sent_date),
        proposal_label = COALESCE(v_in_label, proposal_label),
        change_note    = COALESCE(v_note,     change_note)
      WHERE id = v_cur.id
      RETURNING * INTO v_new;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 0 THEN
        RAISE EXCEPTION 'LEAD_NOT_UPDATABLE: you cannot change this lead, so nothing was saved.';
      END IF;
      UPDATE public.leads SET
        proposal_sent_date = COALESCE(v_in_sent, proposal_sent_date),
        proposal_version   = COALESCE(v_in_label, proposal_version)
      WHERE id = p_lead_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 0 THEN
        RAISE EXCEPTION 'LEAD_NOT_UPDATABLE: you cannot change this lead, so nothing was saved.';
      END IF;
      RETURN v_new;
    END IF;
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

REVOKE ALL ON FUNCTION public.revise_lead_offer(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revise_lead_offer(uuid, jsonb) TO authenticated;

COMMIT;
