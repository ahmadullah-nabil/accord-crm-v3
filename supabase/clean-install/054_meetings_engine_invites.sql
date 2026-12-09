-- ═══════════════════════════════════════════════════════════════════════════
-- 054 · Meetings engine, Batch 2: invitations                         (step116)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 053 (already applied). Safe to re-run. One transaction. 053 is NOT edited.
--
-- TWO SEPARATE BLOCKS. They do not depend on each other; run the whole file.
--
-- BLOCK A: the browser can no longer delete an attendee.
--   Removing an attendee now goes through the Edge Function send-meeting-invites, which sends that person a
--   cancellation (METHOD:CANCEL) while the row still exists, then deletes it with the service role. A direct
--   delete from the browser would skip the cancellation and leave the event in their calendar.
--   Deleting a whole MEETING still cascades to its attendees (that is the meeting's own delete policy, not this one).
--
-- BLOCK B: two bookkeeping columns the invitation function writes (service role only; the browser may read them).
--   last_invite_method  'REQUEST' | 'CANCEL'  what the last successful email to this person was
--   last_invite_key     the start, end and place that email carried. When a later change alters this key it was a
--                       reschedule, and the person's answer is reset to pending. A change that does not alter it
--                       (a title or agenda fix) still sends an updated invitation but keeps their answer.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.meeting_attendees') IS NULL THEN
    RAISE EXCEPTION '054 cannot run: table meeting_attendees is missing (run 053 first). Nothing was changed.';
  END IF;
END $$;

-- ── BLOCK A: no browser delete on attendees ─────────────────────────────────
DROP POLICY IF EXISTS "Meeting attendees DELETE — visible meetings" ON public.meeting_attendees;
REVOKE DELETE ON public.meeting_attendees FROM authenticated;
-- (service_role keeps ALL; it bypasses RLS, so the function can delete.)

-- ── BLOCK B: bookkeeping columns ────────────────────────────────────────────
ALTER TABLE public.meeting_attendees
  ADD COLUMN IF NOT EXISTS last_invite_method TEXT,
  ADD COLUMN IF NOT EXISTS last_invite_key    TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meeting_attendees_invite_method_check') THEN
    ALTER TABLE public.meeting_attendees
      ADD CONSTRAINT meeting_attendees_invite_method_check
      CHECK (last_invite_method IS NULL OR last_invite_method IN ('REQUEST', 'CANCEL'));
  END IF;
END $$;

GRANT SELECT (last_invite_method, last_invite_key) ON public.meeting_attendees TO authenticated;
-- No INSERT / UPDATE grant on the two new columns: only the service role writes them.

COMMIT;
