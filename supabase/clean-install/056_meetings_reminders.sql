-- ═══════════════════════════════════════════════════════════════════════════
-- 056 · Meetings engine, Batch 4: 30-minute reminders                  (step116)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 055. Safe to re-run. One transaction. 053, 054 and 055 are NOT edited.
-- This file needs NO extension. The pg_cron / pg_net block is a SEPARATE file: 056b_meetings_reminders_cron.sql
-- (run it on its own, after this one and after you have set the CRON_SECRET secret).
--
-- NO NEW TABLE. The reminder record is four columns on meeting_attendees, which already has org_id, the RESTRICTIVE
-- meeting_attendees_tenant_isolation policy and fill_org_id() (053). A new table would have needed all of that again.
--
--   reminder_for     the meeting START this reminder was sent (or tried) for. A reminder is sent once per attendee per start
--                    time: when the start changes, reminder_for no longer equals it and a new reminder is allowed.
--   reminder_at      when the last attempt began / finished
--   reminder_status  'sending' | 'sent' | 'failed'
--   reminder_error   why it failed (a short, safe message; never a password or a body)
--   last_send_error_at   when last_send_error (invitations) was written, kept by a trigger so the "Email sending" card in
--                    Settings can show the newest errors first without touching the 054 function code.
--
-- WHO WRITES THEM: only Edge Functions with the service role (send-meeting-reminders, send-meeting-invites). The browser may
-- READ the columns (to draw the Reminders card) and cannot write them (053's column-level grants stay as they are).
--
-- meeting_reminder_claim(attendee, starts_at, retry) is the ONE place a reminder is "taken" before it is sent: a single
-- UPDATE ... WHERE reminder_for IS DISTINCT FROM starts_at, so two overlapping runs (or a double click on Retry) cannot both
-- send. A crash between the claim and the send leaves the row 'sending'; the card shows that as "Not sent" with Retry after
-- 10 minutes, and the next run does NOT send it again on its own (at most once, never twice).
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.meeting_attendees') IS NULL THEN
    RAISE EXCEPTION '056 cannot run: table meeting_attendees is missing (run 053 first). Nothing was changed.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='meeting_attendees' AND column_name='last_invite_method') THEN
    RAISE EXCEPTION '056 cannot run: 054 has not been applied. Nothing was changed.';
  END IF;
END $$;

ALTER TABLE public.meeting_attendees
  ADD COLUMN IF NOT EXISTS reminder_for       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_status    TEXT,
  ADD COLUMN IF NOT EXISTS reminder_error     TEXT,
  ADD COLUMN IF NOT EXISTS last_send_error_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meeting_attendees_reminder_status_check') THEN
    ALTER TABLE public.meeting_attendees
      ADD CONSTRAINT meeting_attendees_reminder_status_check
      CHECK (reminder_status IS NULL OR reminder_status IN ('sending', 'sent', 'failed'));
  END IF;
END $$;

-- The browser may read them; nobody but the service role writes them.
GRANT SELECT (reminder_for, reminder_at, reminder_status, reminder_error, last_send_error_at)
  ON public.meeting_attendees TO authenticated;

-- ── last_send_error_at: kept by a trigger ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.meeting_attendees_stamp_send_error()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.last_send_error IS NULL THEN
    NEW.last_send_error_at := NULL;
  ELSIF TG_OP = 'INSERT' OR NEW.last_send_error IS DISTINCT FROM OLD.last_send_error THEN
    NEW.last_send_error_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS meeting_attendees_stamp_send_error ON public.meeting_attendees;
CREATE TRIGGER meeting_attendees_stamp_send_error
  BEFORE INSERT OR UPDATE OF last_send_error ON public.meeting_attendees
  FOR EACH ROW EXECUTE FUNCTION public.meeting_attendees_stamp_send_error();

-- ── the claim ───────────────────────────────────────────────────────────────
-- p_retry = false: first reminder for this start time (reminder_for differs, or was never set).
-- p_retry = true : the manual Retry button. Only a reminder that FAILED, or has been 'sending' for over 10 minutes.
CREATE OR REPLACE FUNCTION public.meeting_reminder_claim(
  p_attendee_id UUID,
  p_starts_at   TIMESTAMPTZ,
  p_retry       BOOLEAN DEFAULT FALSE
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  n INTEGER;
BEGIN
  IF p_starts_at IS NULL THEN RETURN FALSE; END IF;
  IF p_retry THEN
    UPDATE public.meeting_attendees
       SET reminder_status = 'sending', reminder_at = now(), reminder_error = NULL
     WHERE id = p_attendee_id
       AND reminder_for = p_starts_at
       AND (reminder_status = 'failed' OR (reminder_status = 'sending' AND reminder_at < now() - interval '10 minutes'));
  ELSE
    UPDATE public.meeting_attendees
       SET reminder_for = p_starts_at, reminder_status = 'sending', reminder_at = now(), reminder_error = NULL
     WHERE id = p_attendee_id
       AND reminder_for IS DISTINCT FROM p_starts_at;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.meeting_reminder_claim(UUID, TIMESTAMPTZ, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meeting_reminder_claim(UUID, TIMESTAMPTZ, BOOLEAN) TO service_role;

COMMIT;
