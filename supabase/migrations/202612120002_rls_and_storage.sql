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

-- BOOKS: Public read, Staff write
DROP POLICY IF EXISTS books_public_select ON public.books;
CREATE POLICY books_public_select ON public.books
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS books_staff_insert ON public.books;
CREATE POLICY books_staff_insert ON public.books
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

DROP POLICY IF EXISTS books_staff_update ON public.books;
CREATE POLICY books_staff_update ON public.books
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

DROP POLICY IF EXISTS books_admin_delete ON public.books;
CREATE POLICY books_admin_delete ON public.books
  FOR DELETE TO authenticated
  USING (private.is_admin());

-- COPIES: Public read, Staff write
DROP POLICY IF EXISTS copies_public_select ON public.copies;
CREATE POLICY copies_public_select ON public.copies
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS copies_staff_insert ON public.copies;
CREATE POLICY copies_staff_insert ON public.copies
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

DROP POLICY IF EXISTS copies_staff_update ON public.copies;
CREATE POLICY copies_staff_update ON public.copies
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

DROP POLICY IF EXISTS copies_staff_delete ON public.copies;
CREATE POLICY copies_staff_delete ON public.copies
  FOR DELETE TO authenticated
  USING (private.is_staff());

-- MEMBERS: Self-read/update contact fields OR Staff management (no anon access to PII)
DROP POLICY IF EXISTS members_select_own_or_staff ON public.members;
CREATE POLICY members_select_own_or_staff ON public.members
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR private.is_staff());

DROP POLICY IF EXISTS members_insert_self_or_staff ON public.members;
CREATE POLICY members_insert_self_or_staff ON public.members
  FOR INSERT TO authenticated
  WITH CHECK (
    private.is_staff()
    OR ((SELECT auth.uid()) = id AND role = 'patron')
  );

DROP POLICY IF EXISTS members_update_own_or_staff ON public.members;
CREATE POLICY members_update_own_or_staff ON public.members
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id OR private.is_staff())
  WITH CHECK ((SELECT auth.uid()) = id OR private.is_staff());

-- LOANS: Patron sees own loans; Staff sees and manages all
DROP POLICY IF EXISTS loans_select_own_or_staff ON public.loans;
CREATE POLICY loans_select_own_or_staff ON public.loans
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = member_id OR private.is_staff());

DROP POLICY IF EXISTS loans_staff_write ON public.loans;
CREATE POLICY loans_staff_write ON public.loans
  FOR ALL TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- RESERVATIONS: Patron sees own reservations; Staff sees and manages all
DROP POLICY IF EXISTS reservations_select_own_or_staff ON public.reservations;
CREATE POLICY reservations_select_own_or_staff ON public.reservations
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = member_id OR private.is_staff());

DROP POLICY IF EXISTS reservations_staff_write ON public.reservations;
CREATE POLICY reservations_staff_write ON public.reservations
  FOR ALL TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- FINES: Patron sees own fines; Staff manages ledger
DROP POLICY IF EXISTS fines_select_own_or_staff ON public.fines;
CREATE POLICY fines_select_own_or_staff ON public.fines
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = member_id OR private.is_staff());

DROP POLICY IF EXISTS fines_staff_write ON public.fines;
CREATE POLICY fines_staff_write ON public.fines
  FOR ALL TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- READING LISTS: Strict owner-only access
DROP POLICY IF EXISTS reading_lists_owner_all ON public.reading_lists;
CREATE POLICY reading_lists_owner_all ON public.reading_lists
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = member_id)
  WITH CHECK ((SELECT auth.uid()) = member_id);

-- NOTIFICATIONS: Member sees and marks own notifications read; Staff can view/manage
DROP POLICY IF EXISTS notifications_select_own_or_staff ON public.notifications;
CREATE POLICY notifications_select_own_or_staff ON public.notifications
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = member_id OR private.is_staff());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = member_id OR private.is_staff())
  WITH CHECK ((SELECT auth.uid()) = member_id OR private.is_staff());

-- LIBRARY SETTINGS: Public read, Admin write only
DROP POLICY IF EXISTS settings_public_select ON public.library_settings;
CREATE POLICY settings_public_select ON public.library_settings
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS settings_admin_update ON public.library_settings;
CREATE POLICY settings_admin_update ON public.library_settings
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- AUDIT LOGS: Append-only; Admins can inspect; NO UPDATE/DELETE policies permitted
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_admin_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (private.is_admin());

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

DROP POLICY IF EXISTS book_covers_public_read ON storage.objects;
CREATE POLICY book_covers_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'book-covers');

DROP POLICY IF EXISTS book_covers_staff_upload ON storage.objects;
CREATE POLICY book_covers_staff_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'book-covers' AND private.is_staff());

DROP POLICY IF EXISTS book_covers_staff_update ON storage.objects;
CREATE POLICY book_covers_staff_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'book-covers' AND private.is_staff())
  WITH CHECK (bucket_id = 'book-covers' AND private.is_staff());

DROP POLICY IF EXISTS book_covers_staff_delete ON storage.objects;
CREATE POLICY book_covers_staff_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'book-covers' AND private.is_staff());
