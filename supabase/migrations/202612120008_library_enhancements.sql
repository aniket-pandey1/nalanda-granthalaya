-- Migration 008: Enhanced Cataloging (Ebooks), Patron Reviews, Reading Shelves & Goals, Book Suggestions, UPI Policy & Realtime

-- 1. Extend existing tables cleanly
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS digital_url TEXT NOT NULL DEFAULT '';

ALTER TABLE public.library_settings
  ADD COLUMN IF NOT EXISTS upi_id TEXT NOT NULL DEFAULT '';

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS reading_goal_yearly INTEGER NOT NULL DEFAULT 12
    CHECK (reading_goal_yearly BETWEEN 1 AND 200);

ALTER TABLE public.reading_lists
  ADD COLUMN IF NOT EXISTS shelf TEXT NOT NULL DEFAULT 'want_to_read'
    CHECK (shelf IN ('want_to_read', 'reading', 'finished'));

-- 2. Patron Book Reviews & Star Ratings Table
CREATE TABLE IF NOT EXISTS public.book_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL DEFAULT 'Reader',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT NOT NULL DEFAULT '' CHECK (char_length(review_text) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_book_member_review UNIQUE (book_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_book_reviews_book_id ON public.book_reviews (book_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_reviews_member_id ON public.book_reviews (member_id);

-- 3. Patron Book Suggestions / Acquisition Requests & Upvotes
CREATE TABLE IF NOT EXISTS public.book_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  requester_name TEXT NOT NULL DEFAULT 'Reader',
  isbn TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 300),
  authors TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1000),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Ordered', 'Added', 'Rejected')),
  staff_notes TEXT NOT NULL DEFAULT '',
  added_book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_book_suggestions_requested_by ON public.book_suggestions (requested_by);
CREATE INDEX IF NOT EXISTS idx_book_suggestions_status_created ON public.book_suggestions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_suggestions_added_book_id ON public.book_suggestions (added_book_id);

CREATE TABLE IF NOT EXISTS public.suggestion_upvotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  suggestion_id UUID NOT NULL REFERENCES public.book_suggestions(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_suggestion_member_upvote UNIQUE (suggestion_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_suggestion_upvotes_member_id ON public.suggestion_upvotes (member_id);

-- 4. Server-side display name & timestamp triggers (never expose member email/PII to anon)
CREATE OR REPLACE FUNCTION private.sync_review_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  SELECT COALESCE(NULLIF(trim(full_name), ''), 'Reader')
  INTO NEW.reviewer_name
  FROM public.members
  WHERE id = NEW.member_id;

  NEW.reviewer_name := COALESCE(NEW.reviewer_name, 'Reader');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_book_reviews_sync_meta
  BEFORE INSERT OR UPDATE ON public.book_reviews
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_review_metadata();

CREATE OR REPLACE FUNCTION private.sync_suggestion_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), 'Reader')
    INTO NEW.requester_name
    FROM public.members
    WHERE id = NEW.requested_by;
    NEW.requester_name := COALESCE(NEW.requester_name, 'Reader');
  ELSE
    NEW.requester_name := OLD.requester_name;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_book_suggestions_sync_meta
  BEFORE INSERT OR UPDATE ON public.book_suggestions
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_suggestion_metadata();

-- Append audit entries on new core tables
CREATE OR REPLACE TRIGGER trg_audit_book_reviews AFTER INSERT OR UPDATE OR DELETE ON public.book_reviews
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

CREATE OR REPLACE TRIGGER trg_audit_book_suggestions AFTER INSERT OR UPDATE OR DELETE ON public.book_suggestions
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

-- 5. Grants & Row-Level Security (RLS)
GRANT UPDATE ON public.reading_lists TO authenticated;
GRANT SELECT ON public.book_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.book_reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_suggestions, public.suggestion_upvotes TO authenticated;

ALTER TABLE public.book_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suggestion_upvotes ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  -- BOOK REVIEWS: Public read, authenticated owner write, owner or staff delete
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_reviews' AND policyname = 'book_reviews_public_select') THEN
    EXECUTE $sql$CREATE POLICY book_reviews_public_select ON public.book_reviews FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_reviews' AND policyname = 'book_reviews_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY book_reviews_owner_insert ON public.book_reviews FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_reviews' AND policyname = 'book_reviews_owner_update') THEN
    EXECUTE $sql$CREATE POLICY book_reviews_owner_update ON public.book_reviews FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = member_id) WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_reviews' AND policyname = 'book_reviews_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY book_reviews_delete_own_or_staff ON public.book_reviews FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;

  -- BOOK SUGGESTIONS: Authenticated read all, owner insert pending, staff update/triage, owner/staff delete
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_suggestions' AND policyname = 'book_suggestions_auth_select') THEN
    EXECUTE $sql$CREATE POLICY book_suggestions_auth_select ON public.book_suggestions FOR SELECT TO authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_suggestions' AND policyname = 'book_suggestions_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY book_suggestions_owner_insert ON public.book_suggestions FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = requested_by AND status = 'Pending')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_suggestions' AND policyname = 'book_suggestions_staff_update') THEN
    EXECUTE $sql$CREATE POLICY book_suggestions_staff_update ON public.book_suggestions FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_suggestions' AND policyname = 'book_suggestions_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY book_suggestions_delete_own_or_staff ON public.book_suggestions FOR DELETE TO authenticated USING ((SELECT auth.uid()) = requested_by OR private.is_staff())$sql$;
  END IF;

  -- SUGGESTION UPVOTES: Authenticated read, owner insert/delete
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'suggestion_upvotes' AND policyname = 'suggestion_upvotes_auth_select') THEN
    EXECUTE $sql$CREATE POLICY suggestion_upvotes_auth_select ON public.suggestion_upvotes FOR SELECT TO authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'suggestion_upvotes' AND policyname = 'suggestion_upvotes_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY suggestion_upvotes_owner_insert ON public.suggestion_upvotes FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'suggestion_upvotes' AND policyname = 'suggestion_upvotes_owner_delete') THEN
    EXECUTE $sql$CREATE POLICY suggestion_upvotes_owner_delete ON public.suggestion_upvotes FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
END
$policies$;

-- 6. Protect digital_url & reading_goal_yearly safely in protect_member_privileged_columns (already handles role/status/code)
-- Also create storage bucket for open-access digital Ebook PDFs/EPUBs (<= 5 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'book-files',
  'book-files',
  TRUE,
  5242880,
  ARRAY['application/pdf', 'application/epub+zip']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $storage_policies$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_files_public_read') THEN
    EXECUTE $sql$CREATE POLICY book_files_public_read ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'book-files')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_files_staff_upload') THEN
    EXECUTE $sql$CREATE POLICY book_files_staff_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'book-files' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_files_staff_update') THEN
    EXECUTE $sql$CREATE POLICY book_files_staff_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'book-files' AND private.is_staff()) WITH CHECK (bucket_id = 'book-files' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_files_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY book_files_staff_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'book-files' AND private.is_staff())$sql$;
  END IF;
END
$storage_policies$;

-- 7. Enable Supabase Realtime publication on live inventory, circulation, notifications, and community tables
DO $realtime$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'books',
    'copies',
    'loans',
    'reservations',
    'notifications',
    'book_reviews',
    'book_suggestions',
    'suggestion_upvotes'
  ] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END
$realtime$;
