-- Migration 013: Separate anon and authenticated SELECT RLS policies so anon never calls private.is_staff()
-- Prevents Postgres 42501 ("permission denied for function is_staff") on unauthenticated requests
-- without granting anon access to private.* or introducing multiple permissive policies per role.

DROP POLICY IF EXISTS library_exhibits_select ON public.library_exhibits;
DROP POLICY IF EXISTS reading_challenges_select ON public.reading_challenges;
DROP POLICY IF EXISTS repository_items_select ON public.repository_items;

DO $policies_013$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_exhibits' AND policyname = 'library_exhibits_anon_select') THEN
    EXECUTE $sql$CREATE POLICY library_exhibits_anon_select ON public.library_exhibits FOR SELECT TO anon USING (is_published)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_exhibits' AND policyname = 'library_exhibits_auth_select') THEN
    EXECUTE $sql$CREATE POLICY library_exhibits_auth_select ON public.library_exhibits FOR SELECT TO authenticated USING (is_published OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_challenges' AND policyname = 'reading_challenges_anon_select') THEN
    EXECUTE $sql$CREATE POLICY reading_challenges_anon_select ON public.reading_challenges FOR SELECT TO anon USING (is_active)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_challenges' AND policyname = 'reading_challenges_auth_select') THEN
    EXECUTE $sql$CREATE POLICY reading_challenges_auth_select ON public.reading_challenges FOR SELECT TO authenticated USING (is_active OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_items' AND policyname = 'repository_items_anon_select') THEN
    EXECUTE $sql$CREATE POLICY repository_items_anon_select ON public.repository_items FOR SELECT TO anon USING (status = 'Published' AND (embargo_until IS NULL OR embargo_until <= CURRENT_DATE))$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_items' AND policyname = 'repository_items_auth_select') THEN
    EXECUTE $sql$CREATE POLICY repository_items_auth_select ON public.repository_items FOR SELECT TO authenticated USING ((status = 'Published' AND (embargo_until IS NULL OR embargo_until <= CURRENT_DATE)) OR submitted_by = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;
END
$policies_013$;

NOTIFY pgrst, 'reload schema';
