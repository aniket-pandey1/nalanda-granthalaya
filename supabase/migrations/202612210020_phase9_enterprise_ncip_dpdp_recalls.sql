-- Migration 020: Phase 9 Capabilities — Smart Lockers & Curbside Holds, High-Demand Item Recalls,
-- Closed-Stack Reading Room Call Slips (Aeon / FOLIO), Koha Bug 9762 Circulation Overrides,
-- InvenioRDM Versioning & Concept DOIs, Retraction Watch Integrity Columns,
-- and India DPDP §8(7) / GDPR Art. 17-20 Patron Consent & Erasure Governance.

-- 1. Smart Lockers & Curbside Fulfillment Columns on Reservations
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS fulfillment_mode TEXT NOT NULL DEFAULT 'Desk'
    CHECK (fulfillment_mode IN ('Desk', 'SmartLocker', 'Curbside')),
  ADD COLUMN IF NOT EXISTS locker_code TEXT,
  ADD COLUMN IF NOT EXISTS pickup_pin TEXT,
  ADD COLUMN IF NOT EXISTS curbside_arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS curbside_bay TEXT;

-- 2. Recall Metadata on Loans
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS recalled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recall_due_date DATE;

-- 3. InvenioRDM Versioning & Retraction Watch Columns on Repository Items
ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS concept_doi TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  ADD COLUMN IF NOT EXISTS parent_item_id UUID REFERENCES public.repository_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS version_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS retraction_status TEXT NOT NULL DEFAULT 'Clear'
    CHECK (retraction_status IN ('Clear', 'Retracted', 'Correction', 'ExpressionOfConcern')),
  ADD COLUMN IF NOT EXISTS retraction_notice_url TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_repo_items_parent_item_id
  ON public.repository_items(parent_item_id);

-- 4. High-Demand Item Recalls (Koha 25.05 / 25.11 Recalls)
CREATE TABLE IF NOT EXISTS public.item_recalls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  copy_id UUID REFERENCES public.copies(id) ON DELETE SET NULL,
  loan_id UUID NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Fulfilled', 'Cancelled')),
  original_due_date DATE,
  shortened_due_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_item_recalls_book_id ON public.item_recalls(book_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_item_recalls_copy_id ON public.item_recalls(copy_id);
CREATE INDEX IF NOT EXISTS idx_item_recalls_loan_id ON public.item_recalls(loan_id);
CREATE INDEX IF NOT EXISTS idx_item_recalls_requested_by ON public.item_recalls(requested_by);

-- 5. Closed-Stack Special Collections & Archival Reading Room Call Slips (Aeon / FOLIO Reading Room)
CREATE TABLE IF NOT EXISTS public.reading_room_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Researcher',
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  archival_node_id UUID REFERENCES public.archival_ead_nodes(id) ON DELETE SET NULL,
  call_number TEXT NOT NULL DEFAULT '',
  table_assignment TEXT NOT NULL DEFAULT 'Pending Vault Pull',
  status TEXT NOT NULL DEFAULT 'Requested'
    CHECK (status IN ('Requested', 'Paged', 'InReadingRoom', 'ReturnedToVault', 'Cancelled')),
  purpose TEXT NOT NULL DEFAULT '',
  scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
  checked_in_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reading_room_calls_member_id ON public.reading_room_calls(member_id, scheduled_date DESC);
CREATE INDEX IF NOT EXISTS idx_reading_room_calls_book_id ON public.reading_room_calls(book_id);
CREATE INDEX IF NOT EXISTS idx_reading_room_calls_archival_node_id ON public.reading_room_calls(archival_node_id);

-- 6. Structured Circulation Restriction Overrides & Audit Ledger (Koha Bug 9762)
CREATE TABLE IF NOT EXISTS public.circulation_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  copy_id UUID REFERENCES public.copies(id) ON DELETE SET NULL,
  override_code TEXT NOT NULL CHECK (
    override_code IN (
      'DEBT_WAIVER_PENDING',
      'FACULTY_COURTESY',
      'COURSE_RESERVE_EXCEPTION',
      'GUARDIAN_CONSENT',
      'MANUAL_DESK_DISCRETION'
    )
  ),
  reason TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_circ_overrides_staff_id ON public.circulation_overrides(staff_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_circ_overrides_member_id ON public.circulation_overrides(member_id);
CREATE INDEX IF NOT EXISTS idx_circ_overrides_book_id ON public.circulation_overrides(book_id);
CREATE INDEX IF NOT EXISTS idx_circ_overrides_copy_id ON public.circulation_overrides(copy_id);

-- 7. Patron Consent Purpose Ledger (India DPDP Act & GDPR Art. 7)
CREATE TABLE IF NOT EXISTS public.patron_consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (
    purpose IN ('email_alerts', 'reading_history', 'personalized_recs', 'community_directory')
  ),
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_patron_consent_purpose UNIQUE (member_id, purpose)
);

-- 8. Guard renew_loan against active Recalls
CREATE OR REPLACE FUNCTION public.renew_loan(p_loan_id UUID)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_loan public.loans;
  v_member public.members;
  v_settings public.library_settings;
  v_unpaid NUMERIC(10, 2);
  v_base_date DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;
  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan % not found.', p_loan_id;
  END IF;

  IF NOT private.is_staff() AND v_loan.member_id <> auth.uid() THEN
    RAISE EXCEPTION 'Permission denied: you may only renew your own loans.';
  END IF;

  IF v_loan.status NOT IN ('Active', 'Overdue') THEN
    RAISE EXCEPTION 'Only active loans can be renewed (current status: %).', v_loan.status;
  END IF;

  IF v_loan.recalled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Renewal blocked: this loan has been recalled for another patron.';
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = v_loan.member_id;
  IF v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Member account is %.', v_member.status;
  END IF;

  IF v_loan.renewal_count >= v_settings.max_renewals THEN
    RAISE EXCEPTION 'Maximum renewals reached (%/ %).', v_loan.renewal_count, v_settings.max_renewals;
  END IF;

  SELECT COALESCE(SUM(GREATEST(0, amount - paid_amount)), 0)
  INTO v_unpaid
  FROM public.fines
  WHERE member_id = v_loan.member_id AND status = 'Unpaid';

  IF v_unpaid > v_settings.max_unpaid_fine_threshold THEN
    RAISE EXCEPTION 'Unpaid fines (% %) exceed renewal threshold.', v_settings.currency, v_unpaid;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.reservations
    WHERE book_id = v_loan.book_id
      AND member_id <> v_loan.member_id
      AND status IN ('Queued', 'ReadyForPickup')
  ) THEN
    RAISE EXCEPTION 'Renewal blocked: another patron is waiting in the reservation queue.';
  END IF;

  v_base_date := GREATEST(COALESCE(v_loan.due_date, CURRENT_DATE), CURRENT_DATE);
  UPDATE public.loans
  SET
    due_date = v_base_date + v_settings.loan_period_days,
    renewal_count = renewal_count + 1,
    status = 'Active'
  WHERE id = v_loan.id
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

-- 9. Smart Locker / Curbside Staging & Curbside Arrival RPCs
CREATE OR REPLACE FUNCTION public.stage_reservation_fulfillment(
  p_reservation_id UUID,
  p_mode TEXT,
  p_locker_code TEXT DEFAULT NULL,
  p_curbside_bay TEXT DEFAULT NULL
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_res public.reservations;
  v_pin TEXT;
  v_locker TEXT;
  v_bay TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_mode NOT IN ('Desk', 'SmartLocker', 'Curbside') THEN
    RAISE EXCEPTION 'Invalid fulfillment mode: %.', p_mode;
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found.';
  END IF;

  IF NOT private.is_staff() AND v_res.member_id <> auth.uid() THEN
    RAISE EXCEPTION 'Permission denied for hold fulfillment routing.';
  END IF;

  IF p_mode = 'SmartLocker' THEN
    v_pin := COALESCE(v_res.pickup_pin, lpad(((floor(random() * 900000)::int) + 100000)::text, 6, '0'));
    v_locker := COALESCE(NULLIF(TRIM(p_locker_code), ''), v_res.locker_code, 'LKR-A04');
    v_bay := NULL;
  ELSIF p_mode = 'Curbside' THEN
    v_pin := NULL;
    v_locker := NULL;
    v_bay := COALESCE(NULLIF(TRIM(p_curbside_bay), ''), v_res.curbside_bay, 'Bay #1');
  ELSE
    v_pin := NULL;
    v_locker := NULL;
    v_bay := NULL;
  END IF;

  UPDATE public.reservations
  SET
    fulfillment_mode = p_mode,
    locker_code = v_locker,
    pickup_pin = v_pin,
    curbside_bay = v_bay
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_curbside_arrived(
  p_reservation_id UUID,
  p_bay TEXT DEFAULT 'Bay #1'
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_res public.reservations;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found.';
  END IF;

  IF NOT private.is_staff() AND v_res.member_id <> auth.uid() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  UPDATE public.reservations
  SET
    fulfillment_mode = 'Curbside',
    curbside_bay = COALESCE(NULLIF(TRIM(p_bay), ''), 'Bay #1'),
    curbside_arrived_at = now()
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

-- 10. Atomic High-Demand Item Recall RPC
CREATE OR REPLACE FUNCTION public.issue_item_recall(
  p_loan_id UUID,
  p_reason TEXT DEFAULT 'High-demand curriculum recall'
)
RETURNS public.item_recalls
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_loan public.loans;
  v_short_due DATE;
  v_recall public.item_recalls;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND OR v_loan.status NOT IN ('Active', 'Overdue') THEN
    RAISE EXCEPTION 'Only active or overdue loans can be recalled.';
  END IF;

  v_short_due := LEAST(COALESCE(v_loan.due_date, CURRENT_DATE + 3), CURRENT_DATE + 3);

  INSERT INTO public.item_recalls (book_id, copy_id, loan_id, requested_by, status, original_due_date, shortened_due_date, notes)
  VALUES (v_loan.book_id, v_loan.copy_id, v_loan.id, auth.uid(), 'Active', v_loan.due_date, v_short_due, COALESCE(NULLIF(TRIM(p_reason), ''), 'Item Recall'))
  RETURNING * INTO v_recall;

  UPDATE public.loans
  SET
    recalled_at = now(),
    recall_due_date = v_short_due,
    due_date = v_short_due
  WHERE id = v_loan.id;

  IF v_loan.member_id IS NOT NULL THEN
    INSERT INTO public.notifications (member_id, type, title, message)
    VALUES (
      v_loan.member_id,
      'upcoming_due',
      'Loan Recalled — Priority Return Requested',
      format('An item on loan has been recalled for academic reserve/hold. New due date: %s.', v_short_due)
    );
  END IF;

  RETURN v_recall;
END;
$$;

-- 11. India DPDP §8(7) & GDPR Art. 17 Patron Right-to-Erasure RPC (Privileged Loan Anonymization;
-- owner-scoped notes, reading_logs & saved_searches are erased via owner RLS in the client adapter)
CREATE OR REPLACE FUNCTION public.execute_dpdp_erasure()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_erased_loans INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required for DPDP erasure.';
  END IF;

  UPDATE public.loans
  SET
    member_id = NULL,
    issued_by = NULL,
    request_notes = '',
    is_anonymized = TRUE
  WHERE member_id = v_uid
    AND status = 'Returned'
    AND NOT EXISTS (
      SELECT 1 FROM public.fines f WHERE f.loan_id = public.loans.id AND f.status = 'Unpaid'
    );
  GET DIAGNOSTICS v_erased_loans = ROW_COUNT;

  UPDATE public.members SET auto_purge_loan_history = TRUE WHERE id = v_uid;

  RETURN jsonb_build_object('erasedLoans', v_erased_loans, 'erasedNotes', 0);
END;
$$;

-- 12. Strict Advisor-Clean RLS Policies (Authenticated Only, Wrapped auth.uid(), Zero anon private.* usage)
ALTER TABLE public.item_recalls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_room_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circulation_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patron_consent_records ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.item_recalls,
  public.reading_room_calls,
  public.circulation_overrides,
  public.patron_consent_records
TO authenticated;

DO $policies_020$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'item_recalls' AND policyname = 'item_recalls_auth_select') THEN
    EXECUTE $sql$CREATE POLICY item_recalls_auth_select ON public.item_recalls FOR SELECT TO authenticated USING (requested_by = (SELECT auth.uid()) OR private.is_staff() OR EXISTS (SELECT 1 FROM public.loans l WHERE l.id = item_recalls.loan_id AND l.member_id = (SELECT auth.uid())))$sql$;
    EXECUTE $sql$CREATE POLICY item_recalls_auth_insert ON public.item_recalls FOR INSERT TO authenticated WITH CHECK (requested_by = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY item_recalls_staff_update ON public.item_recalls FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_room_calls' AND policyname = 'rr_calls_auth_select') THEN
    EXECUTE $sql$CREATE POLICY rr_calls_auth_select ON public.reading_room_calls FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY rr_calls_auth_insert ON public.reading_room_calls FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY rr_calls_staff_update ON public.reading_room_calls FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'circulation_overrides' AND policyname = 'circ_overrides_staff_select') THEN
    EXECUTE $sql$CREATE POLICY circ_overrides_staff_select ON public.circulation_overrides FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY circ_overrides_staff_insert ON public.circulation_overrides FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_consent_records' AND policyname = 'patron_consent_owner_select') THEN
    EXECUTE $sql$CREATE POLICY patron_consent_owner_select ON public.patron_consent_records FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY patron_consent_owner_insert ON public.patron_consent_records FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY patron_consent_owner_update ON public.patron_consent_records FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid())) WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
  END IF;
END
$policies_020$;

-- 13. Function Execute Grants
REVOKE ALL ON FUNCTION public.stage_reservation_fulfillment(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stage_reservation_fulfillment(UUID, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_curbside_arrived(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_curbside_arrived(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.issue_item_recall(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_item_recall(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.execute_dpdp_erasure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_dpdp_erasure() TO authenticated;

NOTIFY pgrst, 'reload schema';
