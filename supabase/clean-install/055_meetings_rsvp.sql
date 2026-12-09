-- ═══════════════════════════════════════════════════════════════════════════
-- 055 — MEETINGS ENGINE, BATCH 3: ANSWER LINKS (RSVP)
-- Accord CRM · Run in Supabase → SQL Editor AFTER 053 and 054. Safe to run twice.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- WHAT THIS ADDS
--   public.meeting_rsvp_failures        a tiny log of FAILED answer-link lookups, one row per failure, per IP.
--   public.meeting_rsvp_blocked(ip)     true when that IP has 10 or more failed lookups in the last 10 minutes.
--   public.meeting_rsvp_note_failure(ip) records one failure (and tidies rows older than an hour).
--
-- Only the meeting-rsvp Edge Function (service role) can touch any of it. The browser has no access at all:
-- the table has row level security on with no policy, and every right is revoked from PUBLIC / anon / authenticated.
-- The table holds an IP address and a time, nothing about meetings, people or tokens. Rows older than an hour are
-- deleted by the function above, so it never grows.
--
-- WHY NO org_id / tenant policy: this table is not company data. A failed lookup, by definition, belongs to no
-- company (the token matched nothing). It is infrastructure, like invite_attempts (049), which also has no org_id.
-- The tenant-isolation sweep (028) only looks at tables that HAVE an org_id column, so nothing needs excluding.
--
-- NOTHING ELSE CHANGES. Answers are written by the function with the existing service-role rights on
-- meeting_attendees (053); the browser still cannot write rsvp, rsvp_at or any token column.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE IF NOT EXISTS public.meeting_rsvp_failures (
  id  BIGSERIAL   PRIMARY KEY,
  ip  TEXT        NOT NULL,
  at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meeting_rsvp_failures_ip_at_idx ON public.meeting_rsvp_failures (ip, at DESC);

ALTER TABLE public.meeting_rsvp_failures ENABLE ROW LEVEL SECURITY;   -- no policy: nobody but the service role
REVOKE ALL ON public.meeting_rsvp_failures FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.meeting_rsvp_failures TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.meeting_rsvp_failures_id_seq TO service_role;

-- true = this IP has failed 10 or more lookups in the last 10 minutes: the function answers 429 without looking anything up.
CREATE OR REPLACE FUNCTION public.meeting_rsvp_blocked(p_ip TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*) >= 10
    FROM public.meeting_rsvp_failures
   WHERE ip = COALESCE(p_ip, '?') AND at > now() - interval '10 minutes';
$$;

CREATE OR REPLACE FUNCTION public.meeting_rsvp_note_failure(p_ip TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.meeting_rsvp_failures WHERE at < now() - interval '1 hour';
  INSERT INTO public.meeting_rsvp_failures (ip) VALUES (COALESCE(p_ip, '?'));
END;
$$;

REVOKE ALL ON FUNCTION public.meeting_rsvp_blocked(TEXT)       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meeting_rsvp_note_failure(TEXT)  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meeting_rsvp_blocked(TEXT)      TO service_role;
GRANT EXECUTE ON FUNCTION public.meeting_rsvp_note_failure(TEXT) TO service_role;

COMMIT;
