-- ═══════════════════════════════════════════════════════════════════════════
-- 053 · Meetings engine, Batch 1: data model                          (step116)
-- ═══════════════════════════════════════════════════════════════════════════
-- Run order: after 052. Safe to re-run. One transaction. Do NOT edit 052.
--
-- WHAT THIS ADDS (nothing here sends an email; Batches 2-4 do that)
--
--   meetings           + ics_uid        stable calendar UID, never changes
--                      + ics_sequence   starts 0; +1 on every calendar-visible change
--                      + outcome_notes  filled by "Complete meeting" (Batch 4)
--                      + starts_at / ends_at   UTC instants computed from
--                        scheduled_date + scheduled_time + timezone (default
--                        Asia/Dhaka) + duration_mins. The local columns stay the
--                        source of truth the app edits; these two are what the
--                        calendar file and the reminder job read.
--
--   meeting_attendees  one row per person on a meeting. kind = 'user' (a CRM user)
--                      or 'external' (a typed email). rsvp pending|yes|maybe|no.
--                      TENANT: org_id, fill_org_id(), RESTRICTIVE
--                      meeting_attendees_tenant_isolation, current_org_id() /
--                      is_org_member().
--
--   RSVP TOKEN RULE (owner decision A):
--     only the SHA-256 HASH of a token is stored (rsvp_token_hash). The raw token
--     exists only inside the email that carries it. So every send (first invite,
--     resend, reschedule) makes a NEW raw token, stores its hash and moves the old
--     hash into rsvp_token_prev_hashes: the old link stops working and the RSVP
--     page can say "this link was replaced by a newer invitation".
--     token_expires_at = meeting end + 7 days (set by the Edge Function).
--
--   BROWSER ACCESS IS NARROW ON PURPOSE
--     The signed-in browser may read attendees (not the token columns), add an
--     attendee (meeting_id, kind, user_id, email, name, legacy only) and delete one.
--     It can NOT update a row, so it cannot give itself an answer, change a token or
--     clear a send error. Answers, tokens and send results are written by Edge
--     Functions with the service role, through the two functions at the end.
--
--   MEETINGS VISIBILITY: "Meetings SELECT — role-scoped" (041) found a CRM user by
--     their NAME in meetings.participants. We no longer write participants, so the
--     policy is replaced by the same policy plus ONE extra branch: "I am an
--     attendee of this meeting" (through a SECURITY DEFINER function, so the two
--     tables' policies cannot recurse into each other).
--
--   BACKFILL (owner decision B)
--     meetings.participants holds CRM user NAMES. For each name: match it,
--     case-insensitive and trimmed, to ACTIVE members of the meeting's company
--     (profiles + memberships).
--       exactly one match with an email  -> attendee kind 'user', user_id + email
--       none, or several, or no email    -> legacy attendee: name only, no email,
--                                           legacy = true. Nothing is ever sent to it.
--     No guessing. meetings.attendees (the older JSONB list of typed emails) is NOT
--     copied: it stays a read-only fallback in the app and is adopted when someone
--     edits and saves that meeting. The counts and the unmatched names are printed
--     as NOTICEs here and can be listed again with
--     supabase/verification/053_meetings_engine_state.sql.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.meetings')      IS NULL THEN missing := array_append(missing, 'table meetings'); END IF;
  IF to_regclass('public.profiles')      IS NULL THEN missing := array_append(missing, 'table profiles'); END IF;
  IF to_regclass('public.memberships')   IS NULL THEN missing := array_append(missing, 'table memberships (022)'); END IF;
  IF to_regclass('public.organizations') IS NULL THEN missing := array_append(missing, 'table organizations (022)'); END IF;
  IF to_regprocedure('public.current_org_id()')    IS NULL THEN missing := array_append(missing, 'function current_org_id() (030)'); END IF;
  IF to_regprocedure('public.is_org_member(uuid)') IS NULL THEN missing := array_append(missing, 'function is_org_member(uuid) (022)'); END IF;
  IF to_regprocedure('public.current_org_role()')  IS NULL THEN missing := array_append(missing, 'function current_org_role() (022)'); END IF;
  IF to_regprocedure('public.fill_org_id()')       IS NULL THEN missing := array_append(missing, 'function fill_org_id() (022a)'); END IF;
  IF to_regprocedure('public.get_visible_profile_ids(uuid)') IS NULL THEN missing := array_append(missing, 'function get_visible_profile_ids(uuid) (008)'); END IF;
  IF to_regprocedure('public.tenant_isolation_excluded()') IS NULL THEN missing := array_append(missing, 'function tenant_isolation_excluded() (030)'); END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leads' AND column_name='lost_reason') THEN
    missing := array_append(missing, 'migration 052 (leads.lost_reason): run it first');
  END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '053 cannot run: missing prerequisite(s): %. Nothing was changed.', array_to_string(missing, '; ');
  END IF;
  IF 'meeting_attendees' = ANY (public.tenant_isolation_excluded()) THEN
    RAISE EXCEPTION '053: meeting_attendees must not be in tenant_isolation_excluded(). Nothing was changed.';
  END IF;
END $$;


-- ═══════════════════════════════════════════════════════════════════════════
-- 1. meetings: calendar identity, outcome, UTC instants
-- ═══════════════════════════════════════════════════════════════════════════
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS ics_uid       TEXT,
  ADD COLUMN IF NOT EXISTS ics_sequence  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS outcome_notes TEXT,
  ADD COLUMN IF NOT EXISTS starts_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ends_at       TIMESTAMPTZ;

UPDATE public.meetings SET ics_uid = gen_random_uuid()::text || '@accord-crm' WHERE ics_uid IS NULL;
ALTER TABLE public.meetings ALTER COLUMN ics_uid SET DEFAULT (gen_random_uuid()::text || '@accord-crm');
ALTER TABLE public.meetings ALTER COLUMN ics_uid SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS meetings_ics_uid_key ON public.meetings (ics_uid);
CREATE INDEX IF NOT EXISTS meetings_starts_at_idx ON public.meetings (starts_at) WHERE starts_at IS NOT NULL;

COMMENT ON COLUMN public.meetings.ics_uid IS
  'Stable calendar UID. Set once, never changes (a trigger freezes it): every invite, update and cancel for this meeting carries the same UID.';
COMMENT ON COLUMN public.meetings.ics_sequence IS
  'Calendar SEQUENCE. 0 when created; +1 (by trigger, never by the browser) on every change a calendar shows: title, start, end, place, link, agenda, or the meeting being cancelled.';
COMMENT ON COLUMN public.meetings.starts_at IS
  'UTC instant: scheduled_date + scheduled_time read in meetings.timezone (default Asia/Dhaka). NULL until both date and time are set. Computed by trigger.';

-- Computes starts_at / ends_at, freezes ics_uid, and bumps ics_sequence.
CREATE OR REPLACE FUNCTION public.meetings_engine_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  tz TEXT := COALESCE(NULLIF(btrim(NEW.timezone), ''), 'Asia/Dhaka');
BEGIN
  -- An unknown zone name would make AT TIME ZONE raise and block the save; fall back to the default.
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names n WHERE n.name = tz) THEN
    tz := 'Asia/Dhaka';
  END IF;

  IF NEW.scheduled_date IS NOT NULL AND NEW.scheduled_time IS NOT NULL THEN
    NEW.starts_at := (NEW.scheduled_date::timestamp + NEW.scheduled_time) AT TIME ZONE tz;
    NEW.ends_at   := NEW.starts_at + make_interval(mins => COALESCE(NEW.duration_mins, 60));
  ELSE
    NEW.starts_at := NULL;
    NEW.ends_at   := NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.ics_sequence := 0;
    RETURN NEW;
  END IF;

  -- UPDATE: the UID never changes, and the sequence is ours alone.
  NEW.ics_uid      := OLD.ics_uid;
  NEW.ics_sequence := OLD.ics_sequence;

  IF OLD.starts_at IS NOT NULL AND (
       NEW.starts_at    IS DISTINCT FROM OLD.starts_at
    OR NEW.ends_at      IS DISTINCT FROM OLD.ends_at
    OR NEW.title        IS DISTINCT FROM OLD.title
    OR NEW.location     IS DISTINCT FROM OLD.location
    OR NEW.location_url IS DISTINCT FROM OLD.location_url
    OR NEW.description  IS DISTINCT FROM OLD.description
    OR (NEW.status = 'Cancelled' AND OLD.status IS DISTINCT FROM 'Cancelled')
  ) THEN
    NEW.ics_sequence := OLD.ics_sequence + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS meetings_engine_before_write ON public.meetings;
CREATE TRIGGER meetings_engine_before_write
  BEFORE INSERT OR UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.meetings_engine_before_write();

-- Fill starts_at / ends_at for the meetings that already exist (the trigger does the work; the
-- first fill does not bump the sequence because OLD.starts_at is NULL).
UPDATE public.meetings
   SET scheduled_date = scheduled_date
 WHERE starts_at IS NULL AND scheduled_date IS NOT NULL AND scheduled_time IS NOT NULL;


-- ═══════════════════════════════════════════════════════════════════════════
-- 2. meeting_attendees
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.meeting_attendees (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL DEFAULT public.current_org_id()
                          REFERENCES public.organizations(id) ON DELETE CASCADE,
  meeting_id  UUID        NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,

  kind        TEXT        NOT NULL CHECK (kind IN ('user', 'external')),
  user_id     UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  email       TEXT,
  name        TEXT        NOT NULL DEFAULT '',
  -- A name-only row made from an old meeting that could not be matched to one person.
  -- No email, never mailed, shown as "no email on file".
  legacy      BOOLEAN     NOT NULL DEFAULT false,

  rsvp        TEXT        NOT NULL DEFAULT 'pending' CHECK (rsvp IN ('pending', 'yes', 'maybe', 'no')),
  rsvp_at     TIMESTAMPTZ,

  -- Hash only. See the header: every send replaces the token.
  rsvp_token_hash        TEXT,
  rsvp_token_prev_hashes TEXT[]      NOT NULL DEFAULT '{}',
  token_expires_at       TIMESTAMPTZ,

  last_invited_at        TIMESTAMPTZ,
  last_invite_sequence   INTEGER,
  last_send_error        TEXT,

  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID        DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,

  CONSTRAINT meeting_attendees_email_or_legacy CHECK (legacy OR email IS NOT NULL),
  CONSTRAINT meeting_attendees_legacy_has_no_email CHECK (NOT legacy OR (email IS NULL AND user_id IS NULL AND btrim(name) <> '')),
  CONSTRAINT meeting_attendees_email_shape CHECK (
    email IS NULL OR (email = lower(btrim(email)) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS meeting_attendees_email_key  ON public.meeting_attendees (meeting_id, email)   WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS meeting_attendees_user_key   ON public.meeting_attendees (meeting_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS meeting_attendees_legacy_key ON public.meeting_attendees (meeting_id, lower(name)) WHERE legacy;
CREATE INDEX        IF NOT EXISTS meeting_attendees_meeting_idx ON public.meeting_attendees (meeting_id);
CREATE INDEX        IF NOT EXISTS meeting_attendees_org_idx     ON public.meeting_attendees (org_id);
CREATE INDEX        IF NOT EXISTS meeting_attendees_user_idx    ON public.meeting_attendees (user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS meeting_attendees_token_key   ON public.meeting_attendees (rsvp_token_hash) WHERE rsvp_token_hash IS NOT NULL;
CREATE INDEX        IF NOT EXISTS meeting_attendees_prev_gin    ON public.meeting_attendees USING GIN (rsvp_token_prev_hashes);

COMMENT ON TABLE public.meeting_attendees IS
  'Who is on a meeting. Written by the browser only through insert (a fixed column list) and delete; answers, tokens and send results are written by Edge Functions (service role).';

-- Normalise, and make a CRM-user row trustworthy: the email always comes from that person's profile.
CREATE OR REPLACE FUNCTION public.meeting_attendees_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  prof_email TEXT;
BEGIN
  NEW.name := btrim(COALESCE(NEW.name, ''));

  IF TG_OP = 'UPDATE' THEN
    IF NEW.meeting_id IS DISTINCT FROM OLD.meeting_id OR NEW.org_id IS DISTINCT FROM OLD.org_id THEN
      RAISE EXCEPTION 'An attendee cannot be moved to another meeting or company.' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.legacy THEN
    NEW.email := NULL;
    NEW.user_id := NULL;
    NEW.kind := 'external';
    RETURN NEW;
  END IF;

  IF NEW.kind = 'user' AND NEW.user_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    IF NOT EXISTS (SELECT 1 FROM public.memberships ms WHERE ms.user_id = NEW.user_id AND ms.org_id = NEW.org_id AND ms.is_active) THEN
      RAISE EXCEPTION 'That person is not an active member of this company.' USING ERRCODE = '23514';
    END IF;
    SELECT lower(btrim(p.email)), COALESCE(NULLIF(btrim(NEW.name), ''), NULLIF(btrim(p.name), ''), '')
      INTO prof_email, NEW.name
      FROM public.profiles p WHERE p.id = NEW.user_id;
    IF prof_email IS NULL OR prof_email = '' THEN
      RAISE EXCEPTION 'That person has no email address on file, so they cannot be invited.' USING ERRCODE = '23514';
    END IF;
    NEW.email := prof_email;
  ELSIF NEW.kind = 'user' AND NEW.user_id IS NULL AND TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'A CRM user attendee needs a user.' USING ERRCODE = '23514';
  END IF;

  IF NEW.email IS NOT NULL THEN NEW.email := lower(btrim(NEW.email)); END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.meeting_attendees_before_write() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS meeting_attendees_before_write ON public.meeting_attendees;
CREATE TRIGGER meeting_attendees_before_write
  BEFORE INSERT OR UPDATE ON public.meeting_attendees
  FOR EACH ROW EXECUTE FUNCTION public.meeting_attendees_before_write();

DROP TRIGGER IF EXISTS meeting_attendees_fill_org ON public.meeting_attendees;
CREATE TRIGGER meeting_attendees_fill_org
  BEFORE INSERT ON public.meeting_attendees
  FOR EACH ROW EXECUTE FUNCTION public.fill_org_id('created_by');

-- The meeting must belong to the attendee's own company (a plain FK would accept another company's meeting).
CREATE OR REPLACE FUNCTION public.meeting_attendees_check_parent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = NEW.meeting_id AND m.org_id = NEW.org_id) THEN
    RAISE EXCEPTION 'That meeting does not belong to this company.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.meeting_attendees_check_parent() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS meeting_attendees_check_parent ON public.meeting_attendees;
CREATE TRIGGER meeting_attendees_check_parent
  BEFORE INSERT ON public.meeting_attendees
  FOR EACH ROW EXECUTE FUNCTION public.meeting_attendees_check_parent();

-- "Am I an attendee of this meeting?" SECURITY DEFINER so that the meetings policy can ask it without
-- re-entering the attendees policy (which itself asks "can I see the meeting?").
CREATE OR REPLACE FUNCTION public.is_meeting_attendee(p_meeting_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.meeting_attendees a
    WHERE a.meeting_id = p_meeting_id AND a.user_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.is_meeting_attendee(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_meeting_attendee(UUID) TO authenticated;


-- ── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.meeting_attendees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meeting_attendees_tenant_isolation ON public.meeting_attendees;
CREATE POLICY meeting_attendees_tenant_isolation
  ON public.meeting_attendees
  AS RESTRICTIVE
  FOR ALL
  USING      (org_id = public.current_org_id() AND public.is_org_member(org_id))
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id));

-- You can read, add and remove attendees on a meeting you can see. (The EXISTS goes through the meetings
-- policies, so it follows exactly who may see that meeting.)
DROP POLICY IF EXISTS "Meeting attendees SELECT — visible meetings" ON public.meeting_attendees;
CREATE POLICY "Meeting attendees SELECT — visible meetings"
  ON public.meeting_attendees FOR SELECT
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id));

DROP POLICY IF EXISTS "Meeting attendees INSERT — visible meetings" ON public.meeting_attendees;
CREATE POLICY "Meeting attendees INSERT — visible meetings"
  ON public.meeting_attendees FOR INSERT
  WITH CHECK (org_id = public.current_org_id() AND public.is_org_member(org_id)
              AND public.current_org_role() IS NOT NULL
              AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id));

DROP POLICY IF EXISTS "Meeting attendees DELETE — visible meetings" ON public.meeting_attendees;
CREATE POLICY "Meeting attendees DELETE — visible meetings"
  ON public.meeting_attendees FOR DELETE
  USING (org_id = public.current_org_id() AND public.is_org_member(org_id)
         AND public.current_org_role() IS NOT NULL
         AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id));
-- There is deliberately NO UPDATE policy.

-- Grants are column-level. Supabase gives new tables ALL privileges to anon and authenticated by default; take
-- them away and give back only what the browser needs. The token columns are not readable by the browser at all.
REVOKE ALL ON public.meeting_attendees FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, org_id, meeting_id, kind, user_id, email, name, legacy, rsvp, rsvp_at, token_expires_at,
              last_invited_at, last_invite_sequence, last_send_error, created_at, created_by)
  ON public.meeting_attendees TO authenticated;
GRANT INSERT (meeting_id, kind, user_id, email, name, legacy) ON public.meeting_attendees TO authenticated;
GRANT DELETE ON public.meeting_attendees TO authenticated;
GRANT ALL ON public.meeting_attendees TO service_role;


-- ── meetings SELECT: + "I am an attendee" ─────────────────────────────────────
-- Identical to 041's policy plus the last OR branch.
DROP POLICY IF EXISTS "Meetings SELECT — role-scoped" ON public.meetings;
CREATE POLICY "Meetings SELECT — role-scoped"
  ON public.meetings
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      public.current_org_role() IN ('Admin', 'AGM')
      OR organizer = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      OR created_by = (
        SELECT name FROM public.profiles WHERE id = auth.uid() LIMIT 1
      )
      OR auth.uid()::text = ANY(
        SELECT p.id::text
        FROM public.profiles p
        WHERE p.name = ANY(participants)
          AND p.id IN (
            SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
          )
      )
      OR organizer IN (
        SELECT p.name
        FROM public.profiles p
        WHERE p.id IN (
          SELECT profile_id FROM public.get_visible_profile_ids(auth.uid())
        )
      )
      -- step116: a CRM user added as an attendee can see the meeting.
      OR public.is_meeting_attendee(id)
    )
  );


-- ═══════════════════════════════════════════════════════════════════════════
-- 3. Token functions (Edge Functions only: service role)
-- ═══════════════════════════════════════════════════════════════════════════
-- Replace an attendee's token. The old hash is kept in rsvp_token_prev_hashes (newest 20) so the RSVP page
-- can tell "replaced by a newer invitation" apart from "never existed".
CREATE OR REPLACE FUNCTION public.meeting_attendee_rotate_token(
  p_attendee_id UUID,
  p_new_hash    TEXT,
  p_expires_at  TIMESTAMPTZ
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_new_hash IS NULL OR length(p_new_hash) < 32 THEN
    RAISE EXCEPTION 'A token hash is required.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.meeting_attendees a
     SET rsvp_token_prev_hashes =
           CASE WHEN a.rsvp_token_hash IS NULL THEN a.rsvp_token_prev_hashes
                ELSE (array_append(a.rsvp_token_prev_hashes, a.rsvp_token_hash))
                     [GREATEST(1, cardinality(a.rsvp_token_prev_hashes) + 1 - 19):]
           END,
         rsvp_token_hash  = p_new_hash,
         token_expires_at = p_expires_at
   WHERE a.id = p_attendee_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such attendee.' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- Look a presented token hash up. state: 'current' | 'replaced' | 'none'.
CREATE OR REPLACE FUNCTION public.meeting_rsvp_lookup(p_hash TEXT)
RETURNS TABLE (attendee_id UUID, meeting_id UUID, state TEXT, token_expires_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT a.id, a.meeting_id,
         CASE WHEN a.rsvp_token_hash = p_hash THEN 'current' ELSE 'replaced' END,
         a.token_expires_at
    FROM public.meeting_attendees a
   WHERE a.rsvp_token_hash = p_hash OR a.rsvp_token_prev_hashes @> ARRAY[p_hash]
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.meeting_attendee_rotate_token(UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meeting_rsvp_lookup(TEXT)                              FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meeting_attendee_rotate_token(UUID, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.meeting_rsvp_lookup(TEXT)                              TO service_role;


-- ═══════════════════════════════════════════════════════════════════════════
-- 4. Backfill from meetings.participants (decision B). Idempotent: a meeting that already has attendee rows is skipped.
-- ═══════════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  r         RECORD;
  nm        TEXT;
  n_match   INTEGER;
  pid       UUID;
  pemail    TEXT;
  matched   INTEGER := 0;
  unmatched INTEGER := 0;
  names     TEXT[]  := ARRAY[]::TEXT[];
BEGIN
  FOR r IN
    SELECT m.id AS meeting_id, m.org_id, btrim(p.name) AS pname, m.title
      FROM public.meetings m
      CROSS JOIN LATERAL unnest(m.participants) AS p(name)
     WHERE m.org_id IS NOT NULL
       AND btrim(p.name) <> ''
       AND NOT EXISTS (SELECT 1 FROM public.meeting_attendees a WHERE a.meeting_id = m.id)
  LOOP
    SELECT count(DISTINCT pr.id), min(pr.id::text)::uuid, min(lower(btrim(pr.email)))
      INTO n_match, pid, pemail
      FROM public.profiles pr
      JOIN public.memberships ms ON ms.user_id = pr.id AND ms.org_id = r.org_id AND ms.is_active
     WHERE lower(btrim(pr.name)) = lower(r.pname);

    IF n_match = 1 AND pemail IS NOT NULL AND pemail ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
      INSERT INTO public.meeting_attendees (org_id, meeting_id, kind, user_id, email, name, legacy)
      VALUES (r.org_id, r.meeting_id, 'user', pid, pemail, r.pname, false)
      ON CONFLICT DO NOTHING;
      matched := matched + 1;
    ELSE
      INSERT INTO public.meeting_attendees (org_id, meeting_id, kind, name, legacy)
      VALUES (r.org_id, r.meeting_id, 'external', r.pname, true)
      ON CONFLICT DO NOTHING;
      unmatched := unmatched + 1;
      names := array_append(names, r.pname || CASE WHEN n_match = 0 THEN ' (no member by that name)'
                                                    WHEN n_match > 1 THEN ' (' || n_match || ' members by that name)'
                                                    ELSE ' (member has no usable email)' END);
    END IF;
  END LOOP;

  RAISE NOTICE '053 backfill: % participant name(s) matched to exactly one member, % kept as legacy (name only, no email).', matched, unmatched;
  IF unmatched > 0 THEN
    RAISE NOTICE '053 backfill unmatched names: %', array_to_string(names, '; ');
  END IF;
END $$;

COMMIT;
