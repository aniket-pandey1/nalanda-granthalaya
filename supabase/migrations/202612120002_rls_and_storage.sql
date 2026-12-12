-- Migration 002: Row-Level Security (RLS) Policies, Grants & Supabase Storage Policies

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Helper Functions in unexposed private schema (prevents direct Data API exposure & RLS recursion)
CREATE OR REPLACE FUNCTION private.current_member_role()
RETURNS public.member_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role FROM public.members WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role IN ('librarian', 'admin') FROM public.members WHERE id = (SELECT auth.uid())),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin' FROM public.members WHERE id = (SELECT auth.uid())),
    FALSE
  );
$$;

REVOKE ALL ON FUNCTION private.current_member_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_member_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_staff() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

-- Explicit schema & table grants for Data API compatibility
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.books, public.copies, public.library_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.books, public.copies TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.members, public.loans, public.reservations, public.fines, public.notifications TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.reading_lists TO authenticated;
GRANT UPDATE ON public.library_settings TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Enable RLS across all tables
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  -- BOOKS: Public read, Staff write
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'books' AND policyname = 'books_public_select') THEN
    EXECUTE $sql$CREATE POLICY books_public_select ON public.books FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'books' AND policyname = 'books_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY books_staff_insert ON public.books FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'books' AND policyname = 'books_staff_update') THEN
    EXECUTE $sql$CREATE POLICY books_staff_update ON public.books FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'books' AND policyname = 'books_admin_delete') THEN
    EXECUTE $sql$CREATE POLICY books_admin_delete ON public.books FOR DELETE TO authenticated USING (private.is_admin())$sql$;
  END IF;

  -- COPIES: Public read, Staff write
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copies' AND policyname = 'copies_public_select') THEN
    EXECUTE $sql$CREATE POLICY copies_public_select ON public.copies FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copies' AND policyname = 'copies_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY copies_staff_insert ON public.copies FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copies' AND policyname = 'copies_staff_update') THEN
    EXECUTE $sql$CREATE POLICY copies_staff_update ON public.copies FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copies' AND policyname = 'copies_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY copies_staff_delete ON public.copies FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- MEMBERS: Self-read/update contact fields OR Staff management (no anon access to PII)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'members' AND policyname = 'members_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY members_select_own_or_staff ON public.members FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'members' AND policyname = 'members_insert_self_or_staff') THEN
    EXECUTE $sql$CREATE POLICY members_insert_self_or_staff ON public.members FOR INSERT TO authenticated WITH CHECK (private.is_staff() OR ((SELECT auth.uid()) = id AND role = 'patron'))$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'members' AND policyname = 'members_update_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY members_update_own_or_staff ON public.members FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = id OR private.is_staff()) WITH CHECK ((SELECT auth.uid()) = id OR private.is_staff())$sql$;
  END IF;

  -- LOANS: Patron sees own loans; Staff sees and manages all
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'loans' AND policyname = 'loans_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY loans_select_own_or_staff ON public.loans FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'loans' AND policyname = 'loans_staff_write') THEN
    EXECUTE $sql$CREATE POLICY loans_staff_write ON public.loans FOR ALL TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  -- RESERVATIONS: Patron sees own reservations; Staff sees and manages all
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reservations' AND policyname = 'reservations_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY reservations_select_own_or_staff ON public.reservations FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reservations' AND policyname = 'reservations_staff_write') THEN
    EXECUTE $sql$CREATE POLICY reservations_staff_write ON public.reservations FOR ALL TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  -- FINES: Patron sees own fines; Staff manages ledger
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fines' AND policyname = 'fines_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY fines_select_own_or_staff ON public.fines FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fines' AND policyname = 'fines_staff_write') THEN
    EXECUTE $sql$CREATE POLICY fines_staff_write ON public.fines FOR ALL TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  -- READING LISTS: Strict owner-only access
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_lists' AND policyname = 'reading_lists_owner_all') THEN
    EXECUTE $sql$CREATE POLICY reading_lists_owner_all ON public.reading_lists FOR ALL TO authenticated USING ((SELECT auth.uid()) = member_id) WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;

  -- NOTIFICATIONS: Member sees and marks own notifications read; Staff can view/manage
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notifications' AND policyname = 'notifications_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY notifications_select_own_or_staff ON public.notifications FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notifications' AND policyname = 'notifications_update_own') THEN
    EXECUTE $sql$CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff()) WITH CHECK ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;

  -- LIBRARY SETTINGS: Public read, Admin write only
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_settings' AND policyname = 'settings_public_select') THEN
    EXECUTE $sql$CREATE POLICY settings_public_select ON public.library_settings FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_settings' AND policyname = 'settings_admin_update') THEN
    EXECUTE $sql$CREATE POLICY settings_admin_update ON public.library_settings FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin())$sql$;
  END IF;

  -- AUDIT LOGS: Append-only; Admins can inspect; NO UPDATE/DELETE policies permitted
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'audit_logs_admin_select') THEN
    EXECUTE $sql$CREATE POLICY audit_logs_admin_select ON public.audit_logs FOR SELECT TO authenticated USING (private.is_admin())$sql$;
  END IF;
END
$policies$;

-- SUPABASE STORAGE: Public book-covers bucket (<= 200 KiB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'book-covers',
  'book-covers',
  TRUE,
  204800,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $storage_policies$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_covers_public_read') THEN
    EXECUTE $sql$CREATE POLICY book_covers_public_read ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'book-covers')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_covers_staff_upload') THEN
    EXECUTE $sql$CREATE POLICY book_covers_staff_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'book-covers' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_covers_staff_update') THEN
    EXECUTE $sql$CREATE POLICY book_covers_staff_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'book-covers' AND private.is_staff()) WITH CHECK (bucket_id = 'book-covers' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_covers_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY book_covers_staff_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'book-covers' AND private.is_staff())$sql$;
  END IF;
END
$storage_policies$;
