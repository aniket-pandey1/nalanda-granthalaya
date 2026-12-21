-- Migration 029: Phase 13 NISO RP-8-2026 JAV, DataCite 4.6, NISO ARM, IFLA ISBDM, Research Cart, Communities & EBA

-- 1. Extend Books, Members & Repository Items
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS audio_duration_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS isbdm_statement TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fast_add_profile TEXT NOT NULL DEFAULT '';

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS hide_patron_name_on_slips BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS jav_stage TEXT NOT NULL DEFAULT 'VoR'
    CHECK (jav_stage IN ('AO', 'SMUR', 'AM', 'P', 'VoR', 'CVoR', 'EVoR')),
  ADD COLUMN IF NOT EXISTS datacite_rrid TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS datacite_cstr TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS community_slug TEXT;

-- 2. NISO Accessibility Remediation Metadata (ARM) Shared Registry
CREATE TABLE IF NOT EXISTS public.accessibility_remediation_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  book_title TEXT NOT NULL,
  remediation_type TEXT NOT NULL DEFAULT 'ScreenReaderPDF'
    CHECK (remediation_type IN ('MathML', 'TactileGraphics', 'AltTextLongDesc', 'ScreenReaderPDF', 'DaisyAudio')),
  conformance_wcag TEXT NOT NULL DEFAULT 'WCAG 2.2 AA',
  remediation_source TEXT NOT NULL DEFAULT 'Nalanda Accessibility Lab',
  notes TEXT NOT NULL DEFAULT '',
  verified_by TEXT NOT NULL DEFAULT 'Accessibility Coordinator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_arm_records_book_id ON public.accessibility_remediation_records(book_id);

-- 3. Persistent OPAC Research Book Bag / Patron Cart
CREATE TABLE IF NOT EXISTS public.book_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  notes TEXT NOT NULL DEFAULT '',
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_book_cart_member_book UNIQUE (member_id, book_id)
);
CREATE INDEX IF NOT EXISTS idx_book_cart_book_id ON public.book_cart_items(book_id);

-- 4. InvenioRDM v13/v14 Themed Research Communities
CREATE TABLE IF NOT EXISTS public.collection_communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  theme_accent TEXT NOT NULL DEFAULT 'emerald',
  curation_query TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  member_count INTEGER NOT NULL DEFAULT 1,
  is_open_join BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Evidence-Based Acquisition (EBA / EBS) Usage & Permanent Retention Ledger
CREATE TABLE IF NOT EXISTS public.eba_selection_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  book_title TEXT NOT NULL,
  pool_name TEXT NOT NULL DEFAULT 'STEM & Systems Consortial EBA 2026',
  deposit_inr NUMERIC(10, 2) NOT NULL DEFAULT 1800,
  usage_clicks INTEGER NOT NULL DEFAULT 1,
  selected_permanent BOOLEAN NOT NULL DEFAULT FALSE,
  fiscal_year TEXT NOT NULL DEFAULT 'FY2026-27',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_eba_alloc_book_id ON public.eba_selection_allocations(book_id);

-- 6. Hardened Security-Definer Phase 13 RPCs
CREATE OR REPLACE FUNCTION public.toggle_hide_patron_name_preference(p_hide BOOLEAN)
RETURNS public.members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_member public.members;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required to update hold privacy settings.';
  END IF;
  UPDATE public.members
  SET hide_patron_name_on_slips = COALESCE(p_hide, FALSE), updated_at = now()
  WHERE id = (SELECT auth.uid())
  RETURNING * INTO v_member;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member profile not found.';
  END IF;
  RETURN v_member;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_collection_community(p_slug TEXT)
RETURNS public.collection_communities
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_comm public.collection_communities;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required to join a themed research community.';
  END IF;
  UPDATE public.collection_communities
  SET member_count = member_count + 1
  WHERE slug = p_slug AND is_open_join = TRUE
  RETURNING * INTO v_comm;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Open community (%) not found.', p_slug;
  END IF;
  RETURN v_comm;
END;
$$;

CREATE OR REPLACE FUNCTION public.select_eba_permanent_title(p_allocation_id UUID)
RETURNS public.eba_selection_allocations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_row public.eba_selection_allocations;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required for EBA permanent title acquisition selection.';
  END IF;
  UPDATE public.eba_selection_allocations
  SET selected_permanent = TRUE, updated_at = now()
  WHERE id = p_allocation_id
  RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EBA allocation entry not found.';
  END IF;
  RETURN v_row;
END;
$$;

-- 7. Advisor-Clean RLS Policies
ALTER TABLE public.accessibility_remediation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eba_selection_allocations ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.accessibility_remediation_records, public.collection_communities TO anon;
GRANT SELECT, INSERT, UPDATE ON
  public.accessibility_remediation_records,
  public.collection_communities,
  public.eba_selection_allocations
TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_cart_items TO authenticated;

DO $policies_029$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'accessibility_remediation_records' AND policyname = 'arm_anon_select') THEN
    EXECUTE $sql$CREATE POLICY arm_anon_select ON public.accessibility_remediation_records FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY arm_auth_select ON public.accessibility_remediation_records FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY arm_staff_ins ON public.accessibility_remediation_records FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY arm_staff_upd ON public.accessibility_remediation_records FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_cart_items' AND policyname = 'cart_owner_select') THEN
    EXECUTE $sql$CREATE POLICY cart_owner_select ON public.book_cart_items FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY cart_owner_ins ON public.book_cart_items FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY cart_owner_upd ON public.book_cart_items FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid())) WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY cart_owner_del ON public.book_cart_items FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()))$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'collection_communities' AND policyname = 'communities_anon_select') THEN
    EXECUTE $sql$CREATE POLICY communities_anon_select ON public.collection_communities FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY communities_auth_select ON public.collection_communities FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY communities_staff_ins ON public.collection_communities FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY communities_staff_upd ON public.collection_communities FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'eba_selection_allocations' AND policyname = 'eba_staff_select') THEN
    EXECUTE $sql$CREATE POLICY eba_staff_select ON public.eba_selection_allocations FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY eba_staff_ins ON public.eba_selection_allocations FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY eba_staff_upd ON public.eba_selection_allocations FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
END
$policies_029$;

REVOKE ALL ON FUNCTION public.toggle_hide_patron_name_preference(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_hide_patron_name_preference(BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.join_collection_community(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_collection_community(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.select_eba_permanent_title(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_eba_permanent_title(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
