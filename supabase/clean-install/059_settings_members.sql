-- ═══════════════════════════════════════════════════════════════════════════
-- 059 · Settings and Members (Step 118, parts B and C)
-- Run in Supabase → SQL Editor AFTER 058. Safe to run twice. One transaction.
--
-- WHAT IT ADDS (nothing existing is dropped or changed in meaning)
--   profiles          avatar_path, job_title, bio.  (phone, department and avatar_url already exist and are reused;
--                     avatar_url keeps the public URL so every reader of avatar_url keeps working.)
--   company_settings  logo_path, default_vat_rate.  (website, phone, address, tax_id (= VAT or BIN), currency (= default currency)
--                     and fiscal_year (= the month the financial year starts) already exist and are reused. This table is the
--                     company's details; there is no second place for them on organizations.)
--   org_invitations   emailed_at, last_emailed_at, email_status, emailed_by. Written by the Edge Functions only (the browser
--                     guard below refuses a browser changing them).
--   storage           buckets avatars (public read, 5 MB, jpeg/png/webp) and company-logos (public read, 2 MB, png/svg/webp),
--                     with policies: a person writes / deletes only objects under their own user id; only an Admin writes /
--                     deletes company logos, under their own company id.
--   public_company_logo_path()  the sign-in page asks this (anon) for the logo path when exactly one company exists.
--
-- PER-USER PREFERENCES are NOT a new column: user_preferences (015) already holds them, one row per person, own row only:
--   notifications (bell + email switches), preferences (first page, tasks sort, rows per page, export format).
-- Who may change what: profiles keeps its column guard (040/041): a person can save their own name, phone, department,
-- job title, bio and photo, but not role, email, manager, team or active flag. company_settings keeps its Admin/AGM write policy.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
DECLARE missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF to_regclass('public.profiles')          IS NULL THEN missing := array_append(missing, 'table profiles (001)'); END IF;
  IF to_regclass('public.company_settings')  IS NULL THEN missing := array_append(missing, 'table company_settings (015)'); END IF;
  IF to_regclass('public.user_preferences')  IS NULL THEN missing := array_append(missing, 'table user_preferences (015)'); END IF;
  IF to_regclass('public.org_invitations')   IS NULL THEN missing := array_append(missing, 'table org_invitations (024)'); END IF;
  IF to_regclass('storage.buckets')          IS NULL THEN missing := array_append(missing, 'storage.buckets'); END IF;
  IF to_regprocedure('public.current_org_id()')   IS NULL THEN missing := array_append(missing, 'function current_org_id()'); END IF;
  IF to_regprocedure('public.current_org_role()') IS NULL THEN missing := array_append(missing, 'function current_org_role()'); END IF;
  IF to_regprocedure('public.org_invitations_client_guard()') IS NULL THEN missing := array_append(missing, 'function org_invitations_client_guard() (049)'); END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION '059 cannot run: missing prerequisite(s): %. Run the earlier migrations first. Nothing was changed.', array_to_string(missing, '; ');
  END IF;
END $$;

-- ── 1. profiles ──────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS job_title   TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio         TEXT NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_job_title_len') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_job_title_len CHECK (char_length(job_title) <= 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_bio_len') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_bio_len CHECK (char_length(bio) <= 500);
  END IF;
END $$;

-- ── 2. company_settings ──────────────────────────────────────────────────────
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS logo_path        TEXT;
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS default_vat_rate NUMERIC(5,2);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'company_settings_vat_rate_range') THEN
    ALTER TABLE public.company_settings ADD CONSTRAINT company_settings_vat_rate_range
      CHECK (default_vat_rate IS NULL OR (default_vat_rate >= 0 AND default_vat_rate <= 100));
  END IF;
END $$;

-- ── 3. org_invitations ───────────────────────────────────────────────────────
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS emailed_at      TIMESTAMPTZ;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS last_emailed_at TIMESTAMPTZ;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS email_status    TEXT;
ALTER TABLE public.org_invitations ADD COLUMN IF NOT EXISTS emailed_by      UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'org_invitations_email_status_chk') THEN
    ALTER TABLE public.org_invitations ADD CONSTRAINT org_invitations_email_status_chk
      CHECK (email_status IS NULL OR email_status IN ('sent', 'failed'));
  END IF;
END $$;

-- Same guard as 049, plus: a browser can never set or change the e-mail columns (only the Edge Functions record them).
CREATE OR REPLACE FUNCTION public.org_invitations_client_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.role = 'Admin' AND public.current_org_role() IS DISTINCT FROM 'Admin'
     AND (TG_OP = 'INSERT' OR NEW.role IS DISTINCT FROM OLD.role) THEN
    RAISE EXCEPTION 'Only an Admin can invite someone as Admin.' USING ERRCODE = '42501';
  END IF;

  IF NEW.token_hash IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.token_hash IS DISTINCT FROM OLD.token_hash) THEN
    RAISE EXCEPTION 'Invite links are issued by the server only.' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'accepted' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'accepted') THEN
    RAISE EXCEPTION 'An invitation can only be accepted by the person invited.' USING ERRCODE = '42501';
  END IF;

  IF (TG_OP = 'INSERT' AND (NEW.emailed_at IS NOT NULL OR NEW.last_emailed_at IS NOT NULL OR NEW.email_status IS NOT NULL OR NEW.emailed_by IS NOT NULL))
     OR (TG_OP = 'UPDATE' AND (NEW.emailed_at IS DISTINCT FROM OLD.emailed_at OR NEW.last_emailed_at IS DISTINCT FROM OLD.last_emailed_at
                               OR NEW.email_status IS DISTINCT FROM OLD.email_status OR NEW.emailed_by IS DISTINCT FROM OLD.emailed_by)) THEN
    RAISE EXCEPTION 'Invitation e-mails are recorded by the server only.' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- ── 4. storage buckets ───────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = TRUE, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('company-logos', 'company-logos', TRUE, 2097152, ARRAY['image/png', 'image/svg+xml', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = TRUE, file_size_limit = 2097152, allowed_mime_types = ARRAY['image/png', 'image/svg+xml', 'image/webp'];

-- avatars: anyone can read (the bucket is public); a person writes / replaces / deletes only under their own user id: <uid>/<file>.
DROP POLICY IF EXISTS "avatars: public read" ON storage.objects;
CREATE POLICY "avatars: public read" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars: write own" ON storage.objects;
CREATE POLICY "avatars: write own" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars: update own" ON storage.objects;
CREATE POLICY "avatars: update own" ON storage.objects FOR UPDATE
  USING      (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars: delete own" ON storage.objects;
CREATE POLICY "avatars: delete own" ON storage.objects FOR DELETE
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- company-logos: anyone can read; only an Admin of the active company writes / deletes, under <company id>/<file>.
DROP POLICY IF EXISTS "company-logos: public read" ON storage.objects;
CREATE POLICY "company-logos: public read" ON storage.objects FOR SELECT
  USING (bucket_id = 'company-logos');

DROP POLICY IF EXISTS "company-logos: admin write" ON storage.objects;
CREATE POLICY "company-logos: admin write" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'company-logos' AND public.current_org_role() = 'Admin'
              AND (storage.foldername(name))[1] = public.current_org_id()::text);

DROP POLICY IF EXISTS "company-logos: admin update" ON storage.objects;
CREATE POLICY "company-logos: admin update" ON storage.objects FOR UPDATE
  USING      (bucket_id = 'company-logos' AND public.current_org_role() = 'Admin' AND (storage.foldername(name))[1] = public.current_org_id()::text)
  WITH CHECK (bucket_id = 'company-logos' AND public.current_org_role() = 'Admin' AND (storage.foldername(name))[1] = public.current_org_id()::text);

DROP POLICY IF EXISTS "company-logos: admin delete" ON storage.objects;
CREATE POLICY "company-logos: admin delete" ON storage.objects FOR DELETE
  USING (bucket_id = 'company-logos' AND public.current_org_role() = 'Admin' AND (storage.foldername(name))[1] = public.current_org_id()::text);

-- ── 5. the sign-in page's logo (before anyone is signed in) ─────────────────
-- Returns the logo path ONLY when exactly one company exists (so it can never show another company's logo on a shared install).
CREATE OR REPLACE FUNCTION public.public_company_logo_path()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN (SELECT count(*) FROM public.organizations) = 1
              THEN (SELECT cs.logo_path FROM public.company_settings cs LIMIT 1) END
$$;
REVOKE ALL ON FUNCTION public.public_company_logo_path() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_company_logo_path() TO anon, authenticated;

COMMIT;
