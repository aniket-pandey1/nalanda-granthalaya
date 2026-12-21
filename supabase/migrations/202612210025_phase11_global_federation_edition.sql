-- Migration 025: Phase 11 Global Standards, Indic AI, Consortia, OER & Institutional Resilience
-- Extends books/reservations/fines/courses/repository_items/members/library_settings,
-- creates 8 advisor-clean Phase 11 operational tables, and adds atomic RPCs.

-- 1. Extend Core Catalog, Circulation, Repository & Settings Columns
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS shelving_hold_policy TEXT NOT NULL DEFAULT 'Allow'
    CHECK (shelving_hold_policy IN ('Allow', 'ReferenceBlocked', 'StaffOnly')),
  ADD COLUMN IF NOT EXISTS hard_due_date DATE,
  ADD COLUMN IF NOT EXISTS bookplate_donor TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bookplate_endowment TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_challenged BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS challenge_context TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS openaire_grant_id TEXT NOT NULL DEFAULT '';

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS hold_group_batch_id TEXT;

ALTER TABLE public.fines
  ADD COLUMN IF NOT EXISTS is_nonrefundable BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS enrolled_students INTEGER NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS commercial_textbook_price NUMERIC(10, 2) NOT NULL DEFAULT 950;

ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS peer_review_status TEXT NOT NULL DEFAULT 'Submitted'
    CHECK (peer_review_status IN ('Submitted', 'ReviewerAssigned', 'ChangesRequested', 'Approved')),
  ADD COLUMN IF NOT EXISTS assigned_reviewer_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewer_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pps_risk_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS imrad_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS takedown_status TEXT NOT NULL DEFAULT 'None'
    CHECK (takedown_status IN ('None', 'NoticeReceived', 'UnderReview', 'Embargoed')),
  ADD COLUMN IF NOT EXISTS takedown_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS codemeta_json TEXT NOT NULL DEFAULT '';

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS virtual_card_code TEXT,
  ADD COLUMN IF NOT EXISTS virtual_card_expires_at DATE,
  ADD COLUMN IF NOT EXISTS notice_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.library_settings
  ADD COLUMN IF NOT EXISTS global_alert_banner TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS staff_idle_timeout_mins INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS eresource_click_stats JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Patron Behavioral Safety & Incident Tracking (Quipu PITS / Springshare Pattern)
CREATE TABLE IF NOT EXISTS public.patron_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  patron_label TEXT NOT NULL DEFAULT 'Visitor',
  category TEXT NOT NULL DEFAULT 'Conduct'
    CHECK (category IN ('Conduct', 'Safety', 'Facility', 'Medical', 'Trespass')),
  severity TEXT NOT NULL DEFAULT 'Low' CHECK (severity IN ('Low', 'Medium', 'High')),
  description TEXT NOT NULL DEFAULT '',
  suspension_until DATE,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'UnderReview', 'Resolved')),
  reported_by TEXT NOT NULL DEFAULT 'Staff',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_patron_incidents_member_id ON public.patron_incidents(member_id);
CREATE INDEX IF NOT EXISTS idx_patron_incidents_created_at ON public.patron_incidents(created_at DESC);

-- 3. Staff Opening / Closing Shift Handover Ledger
CREATE TABLE IF NOT EXISTS public.shift_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_label TEXT NOT NULL,
  staff_name TEXT NOT NULL DEFAULT 'Desk Staff',
  bookdrop_swept BOOLEAN NOT NULL DEFAULT TRUE,
  lockers_audited BOOLEAN NOT NULL DEFAULT TRUE,
  unreturned_keys_count INTEGER NOT NULL DEFAULT 0,
  pinned_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shift_handovers_created_at ON public.shift_handovers(created_at DESC);

-- 4. Public DIY Memory Lab Digitization Bookings (VHS / Cassette / Film)
CREATE TABLE IF NOT EXISTS public.diy_memory_lab_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Patron',
  station_name TEXT NOT NULL,
  media_format TEXT NOT NULL DEFAULT 'VHS-to-MP4'
    CHECK (media_format IN ('VHS-to-MP4', 'AudioCassette-to-WAV', 'SlideFilm-Scan', '8mm-Reel')),
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  slot TEXT NOT NULL DEFAULT 'Afternoon' CHECK (slot IN ('Morning', 'Afternoon', 'Evening')),
  usb_checklist_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (status IN ('Confirmed', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_memory_lab_member_id ON public.diy_memory_lab_bookings(member_id, created_at DESC);

-- 5. Print Serials Routing Lists (Koha Serials)
CREATE TABLE IF NOT EXISTS public.serial_routing_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.serial_subscriptions(id) ON DELETE CASCADE,
  journal_title TEXT NOT NULL,
  issue_label TEXT NOT NULL DEFAULT '',
  subscribers JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_holder_idx INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_serial_routing_sub_id ON public.serial_routing_lists(subscription_id);

-- 6. Sugamya Pustakalaya / DAISY India Alternative-Format Requests
CREATE TABLE IF NOT EXISTS public.alternative_format_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Patron',
  requested_format TEXT NOT NULL DEFAULT 'DAISY_Audio'
    CHECK (requested_format IN ('DAISY_Audio', 'BRF_Braille', 'LargePrint_EPUB', 'Tagged_PDF_UA2')),
  sugamya_reference TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'InRemediation', 'Ready')),
  download_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_alt_format_book_id ON public.alternative_format_requests(book_id);
CREATE INDEX IF NOT EXISTS idx_alt_format_member_id ON public.alternative_format_requests(member_id, created_at DESC);

-- 7. FOLIO Trillium Repeatable Bulk-Edit Profiles
CREATE TABLE IF NOT EXISTS public.bulk_edit_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_name TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'Books' CHECK (target_type IN ('Books', 'Copies', 'PurchaseOrders')),
  query_filter TEXT NOT NULL DEFAULT '',
  target_field TEXT NOT NULL,
  new_value TEXT NOT NULL,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Koha 26.05 Multi-Stage Preservation Trains
CREATE TABLE IF NOT EXISTS public.preservation_trains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  train_name TEXT NOT NULL,
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'Waitlist'
    CHECK (stage IN ('Waitlist', 'InTrain', 'Bindery', 'QualityCheck', 'Shelved')),
  technician TEXT NOT NULL DEFAULT 'Conservator',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_preservation_trains_book_id ON public.preservation_trains(book_id);

-- 9. Multi-Asset Equipment Bundles
CREATE TABLE IF NOT EXISTS public.equipment_bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_name TEXT NOT NULL,
  equipment_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Atomic Phase 11 RPCs
CREATE OR REPLACE FUNCTION public.issue_virtual_library_card()
RETURNS public.members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_member public.members;
  v_code TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required to issue virtual card.';
  END IF;
  v_code := 'NL-VC-' || upper(substr(replace(auth.uid()::text, '-', ''), 1, 6));
  UPDATE public.members
  SET
    virtual_card_code = COALESCE(virtual_card_code, v_code),
    virtual_card_expires_at = CURRENT_DATE + 90,
    updated_at = now()
  WHERE id = (SELECT auth.uid())
  RETURNING * INTO v_member;
  RETURN v_member;
END;
$$;

CREATE OR REPLACE FUNCTION public.fulfill_batch_group_hold(p_winning_reservation_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_winner public.reservations;
  v_cancelled INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required to resolve batch group holds.';
  END IF;
  SELECT * INTO v_winner FROM public.reservations WHERE id = p_winning_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found.';
  END IF;

  UPDATE public.reservations SET status = 'Fulfilled' WHERE id = v_winner.id;

  IF v_winner.hold_group_batch_id IS NOT NULL THEN
    WITH upd AS (
      UPDATE public.reservations
      SET status = 'Cancelled'
      WHERE id <> v_winner.id
        AND hold_group_batch_id = v_winner.hold_group_batch_id
        AND status IN ('Queued', 'ReadyForPickup')
      RETURNING id
    )
    SELECT count(*) INTO v_cancelled FROM upd;
  END IF;

  RETURN v_cancelled;
END;
$$;

CREATE OR REPLACE FUNCTION public.pseudonymize_closed_loans()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_updated INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required to run circulation pseudonymization.';
  END IF;
  WITH upd AS (
    UPDATE public.loans
    SET
      request_notes = 'pseudo_' || substr(md5(id::text || COALESCE(member_id::text, '')), 1, 10),
      is_anonymized = TRUE,
      member_id = NULL
    WHERE status = 'Returned'
      AND member_id IS NOT NULL
    RETURNING id
  )
  SELECT count(*) INTO v_updated FROM upd;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.track_eresource_click(p_channel TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_clean TEXT := left(regexp_replace(COALESCE(p_channel, 'catalog'), '[^a-zA-Z0-9_-]', '', 'g'), 40);
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  IF v_clean = '' THEN v_clean := 'catalog'; END IF;
  UPDATE public.library_settings
  SET eresource_click_stats = jsonb_set(
    COALESCE(eresource_click_stats, '{}'::jsonb),
    ARRAY[v_clean],
    to_jsonb(COALESCE((eresource_click_stats ->> v_clean)::integer, 0) + 1),
    TRUE
  )
  WHERE id = 1;
END;
$$;

-- 11. Advisor-Clean RLS & Grants
ALTER TABLE public.patron_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diy_memory_lab_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.serial_routing_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alternative_format_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_edit_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preservation_trains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_bundles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.equipment_bundles, public.preservation_trains TO anon;
GRANT SELECT, INSERT, UPDATE ON
  public.patron_incidents,
  public.shift_handovers,
  public.diy_memory_lab_bookings,
  public.serial_routing_lists,
  public.alternative_format_requests,
  public.bulk_edit_profiles,
  public.preservation_trains,
  public.equipment_bundles
TO authenticated;

DO $policies_025$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_incidents' AND policyname = 'incidents_staff_select') THEN
    EXECUTE $sql$CREATE POLICY incidents_staff_select ON public.patron_incidents FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY incidents_staff_insert ON public.patron_incidents FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY incidents_staff_update ON public.patron_incidents FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shift_handovers' AND policyname = 'handovers_staff_select') THEN
    EXECUTE $sql$CREATE POLICY handovers_staff_select ON public.shift_handovers FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY handovers_staff_insert ON public.shift_handovers FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'diy_memory_lab_bookings' AND policyname = 'memory_lab_select') THEN
    EXECUTE $sql$CREATE POLICY memory_lab_select ON public.diy_memory_lab_bookings FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY memory_lab_insert ON public.diy_memory_lab_bookings FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY memory_lab_update ON public.diy_memory_lab_bookings FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'serial_routing_lists' AND policyname = 'routing_staff_select') THEN
    EXECUTE $sql$CREATE POLICY routing_staff_select ON public.serial_routing_lists FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY routing_staff_insert ON public.serial_routing_lists FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY routing_staff_update ON public.serial_routing_lists FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'alternative_format_requests' AND policyname = 'alt_format_select') THEN
    EXECUTE $sql$CREATE POLICY alt_format_select ON public.alternative_format_requests FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY alt_format_insert ON public.alternative_format_requests FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY alt_format_update ON public.alternative_format_requests FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bulk_edit_profiles' AND policyname = 'bulk_profiles_staff_select') THEN
    EXECUTE $sql$CREATE POLICY bulk_profiles_staff_select ON public.bulk_edit_profiles FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY bulk_profiles_staff_insert ON public.bulk_edit_profiles FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'preservation_trains' AND policyname = 'preserv_trains_anon_select') THEN
    EXECUTE $sql$CREATE POLICY preserv_trains_anon_select ON public.preservation_trains FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY preserv_trains_auth_select ON public.preservation_trains FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY preserv_trains_staff_write ON public.preservation_trains FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY preserv_trains_staff_upd ON public.preservation_trains FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'equipment_bundles' AND policyname = 'equip_bundles_anon_select') THEN
    EXECUTE $sql$CREATE POLICY equip_bundles_anon_select ON public.equipment_bundles FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY equip_bundles_auth_select ON public.equipment_bundles FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY equip_bundles_staff_write ON public.equipment_bundles FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
END
$policies_025$;

REVOKE ALL ON FUNCTION public.issue_virtual_library_card() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_virtual_library_card() TO authenticated;

REVOKE ALL ON FUNCTION public.fulfill_batch_group_hold(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fulfill_batch_group_hold(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.pseudonymize_closed_loans() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pseudonymize_closed_loans() TO authenticated;

REVOKE ALL ON FUNCTION public.track_eresource_click(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_eresource_click(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
