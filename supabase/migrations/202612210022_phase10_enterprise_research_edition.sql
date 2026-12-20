-- Migration 022: Phase 10 Capabilities — Claims Returned / Declared Lost / Aged-to-Lost Billing,
-- Title-Group & Move Holds, Proxy Borrowers, Article Scan-on-Demand, POS Register Shifts,
-- Fiscal Year Rollover (FYRO), Soft-Delete Undelete Vault, Mukurtu Cultural Protocols,
-- Vault Conservation Logs, InvenioRDM Tombstones & OpenAlex CERIF Grants, and JCDL Link-Rot Audits.

-- 1. Extend Books, Copies, Loans, Reservations & Repository Items
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS cultural_protocol TEXT NOT NULL DEFAULT 'Open'
    CHECK (cultural_protocol IN ('Open', 'CommunityOnly', 'ElderApprovalRequired', 'SeasonalRestriction')),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.members(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_books_deleted_by ON public.books(deleted_by);

ALTER TABLE public.copies
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.members(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_copies_deleted_by ON public.copies(deleted_by);

ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS claim_status TEXT NOT NULL DEFAULT 'None'
    CHECK (claim_status IN ('None', 'ClaimsReturned', 'DeclaredLost', 'AgedToLost', 'Resolved')),
  ADD COLUMN IF NOT EXISTS claimed_returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS replacement_fee_billed NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS work_group_id TEXT,
  ADD COLUMN IF NOT EXISTS is_group_hold BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS tombstone_status TEXT NOT NULL DEFAULT 'Active'
    CHECK (tombstone_status IN ('Active', 'Tombstoned')),
  ADD COLUMN IF NOT EXISTS tombstone_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tombstoned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS funder_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS grant_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS openalex_work_id TEXT NOT NULL DEFAULT '';

-- 2. Proxy Borrower Authorizations & Authorized Hold Pickup Wallet (FOLIO Users)
CREATE TABLE IF NOT EXISTS public.proxy_authorizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patron_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  proxy_member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  proxy_name TEXT NOT NULL,
  pickup_token TEXT NOT NULL,
  can_checkout BOOLEAN NOT NULL DEFAULT TRUE,
  can_pickup_holds BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at DATE NOT NULL DEFAULT (CURRENT_DATE + 90),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proxy_auth_patron_id ON public.proxy_authorizations(patron_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proxy_auth_proxy_member_id ON public.proxy_authorizations(proxy_member_id);

-- 3. Article & Chapter Scan-on-Demand / Document Delivery (Koha Article Requests / DSpace 9)
CREATE TABLE IF NOT EXISTS public.article_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Patron',
  chapter_or_article TEXT NOT NULL,
  page_range TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Scanning', 'Ready', 'Declined')),
  scan_url TEXT NOT NULL DEFAULT '',
  expires_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_article_req_book_id ON public.article_requests(book_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_article_req_member_id ON public.article_requests(member_id, created_at DESC);

-- 4. Point-of-Sale (POS) Cash Drawer & Shift Reconciliation (Koha POS)
CREATE TABLE IF NOT EXISTS public.pos_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  register_name TEXT NOT NULL DEFAULT 'Main Circulation Desk Till #1',
  staff_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  staff_name TEXT NOT NULL DEFAULT 'Staff',
  opening_float NUMERIC(10, 2) NOT NULL DEFAULT 0,
  cash_collected NUMERIC(10, 2) NOT NULL DEFAULT 0,
  upi_collected NUMERIC(10, 2) NOT NULL DEFAULT 0,
  card_collected NUMERIC(10, 2) NOT NULL DEFAULT 0,
  expected_closing_cash NUMERIC(10, 2) NOT NULL DEFAULT 0,
  actual_counted_cash NUMERIC(10, 2),
  variance NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_pos_shifts_staff_id ON public.pos_shifts(staff_id, opened_at DESC);

-- 5. Physical Conservation Treatments, Bindery & ASHRAE Vault Environmental Logs
CREATE TABLE IF NOT EXISTS public.conservation_treatments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  copy_id UUID REFERENCES public.copies(id) ON DELETE SET NULL,
  archival_node_id UUID REFERENCES public.archival_ead_nodes(id) ON DELETE SET NULL,
  treatment_type TEXT NOT NULL DEFAULT 'Deacidification'
    CHECK (treatment_type IN ('Deacidification', 'Rebinding', 'MylarEncapsulation', 'MoldRemediation', 'BinderyBatch')),
  vault_temp_c NUMERIC(5, 2) NOT NULL DEFAULT 19.5,
  vault_rh_pct NUMERIC(5, 2) NOT NULL DEFAULT 45.0,
  condition_before TEXT NOT NULL DEFAULT '',
  condition_after TEXT NOT NULL DEFAULT '',
  technician TEXT NOT NULL DEFAULT 'Conservator',
  notes TEXT NOT NULL DEFAULT '',
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conservation_book_id ON public.conservation_treatments(book_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_conservation_copy_id ON public.conservation_treatments(copy_id);
CREATE INDEX IF NOT EXISTS idx_conservation_archival_id ON public.conservation_treatments(archival_node_id);

-- 6. Cross-Format Scholarly URL Link-Rot & Wayback Snapshot Audits (JCDL 2025/2026)
CREATE TABLE IF NOT EXISTS public.link_rot_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL CHECK (source_type IN ('Book', 'Repository', 'Archival')),
  source_id UUID,
  url TEXT NOT NULL,
  http_status INTEGER NOT NULL DEFAULT 0,
  wayback_snapshot_url TEXT,
  wayback_timestamp TEXT,
  status TEXT NOT NULL DEFAULT 'Healthy' CHECK (status IN ('Healthy', 'ArchivedOnly', 'Broken')),
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_link_rot_source_id ON public.link_rot_audits(source_id, checked_at DESC);

-- 7. Atomic Claims Returned / Declared Lost / Aged-to-Lost / Resolved RPC
CREATE OR REPLACE FUNCTION public.update_loan_claim_status(
  p_loan_id UUID,
  p_action TEXT,
  p_replacement_fee NUMERIC DEFAULT NULL
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_loan public.loans;
  v_book public.books;
  v_settings public.library_settings;
  v_fee NUMERIC(10, 2) := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_action NOT IN ('ClaimsReturned', 'DeclaredLost', 'AgedToLost', 'FoundInLibrary', 'PaidReplacement') THEN
    RAISE EXCEPTION 'Unsupported claim action: %.', p_action;
  END IF;

  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan % not found.', p_loan_id;
  END IF;

  IF NOT private.is_staff() AND v_loan.member_id <> auth.uid() THEN
    RAISE EXCEPTION 'Permission denied for loan claim update.';
  END IF;

  SELECT * INTO v_book FROM public.books WHERE id = v_loan.book_id;
  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;

  IF p_action IN ('DeclaredLost', 'AgedToLost') THEN
    v_fee := COALESCE(p_replacement_fee, GREATEST(COALESCE(v_book.replacement_cost, 500), 1) + 100);
    IF v_loan.copy_id IS NOT NULL THEN
      UPDATE public.copies SET status = 'Lost' WHERE id = v_loan.copy_id;
    END IF;
    IF v_loan.member_id IS NOT NULL AND v_fee > 0 THEN
      INSERT INTO public.fines (loan_id, member_id, amount, paid_amount, currency, status, notes)
      VALUES (v_loan.id, v_loan.member_id, v_fee, 0, COALESCE(v_settings.currency, 'INR'), 'Unpaid', format('%s replacement + processing charge', p_action));
    END IF;
  ELSIF p_action = 'FoundInLibrary' AND v_loan.copy_id IS NOT NULL THEN
    UPDATE public.copies SET status = 'Available' WHERE id = v_loan.copy_id;
  END IF;

  UPDATE public.loans
  SET
    claim_status = CASE WHEN p_action IN ('FoundInLibrary', 'PaidReplacement') THEN 'Resolved' ELSE p_action END,
    claimed_returned_at = CASE WHEN p_action = 'ClaimsReturned' THEN now() ELSE claimed_returned_at END,
    replacement_fee_billed = CASE WHEN v_fee > 0 THEN v_fee ELSE replacement_fee_billed END,
    status = CASE WHEN p_action IN ('FoundInLibrary', 'PaidReplacement') THEN 'Returned' ELSE status END,
    returned_date = CASE WHEN p_action IN ('FoundInLibrary', 'PaidReplacement') THEN CURRENT_DATE ELSE returned_date END
  WHERE id = v_loan.id
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

-- 8. Staff Move-Hold RPC (Koha 25.11)
CREATE OR REPLACE FUNCTION public.move_hold_target(
  p_reservation_id UUID,
  p_target_book_id UUID,
  p_target_copy_id UUID DEFAULT NULL
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_res public.reservations;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required to reassign holds.';
  END IF;

  UPDATE public.reservations
  SET
    book_id = p_target_book_id,
    assigned_copy_id = COALESCE(p_target_copy_id, assigned_copy_id)
  WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation % not found.', p_reservation_id;
  END IF;
  RETURN v_res;
END;
$$;

-- 9. Soft-Delete & Undelete Vault RPCs (Koha 26.05)
CREATE OR REPLACE FUNCTION public.soft_delete_book(p_book_id UUID)
RETURNS public.books
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_book public.books;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required for soft delete.';
  END IF;
  UPDATE public.books
  SET is_archived = TRUE, deleted_at = now(), deleted_by = auth.uid(), updated_at = now()
  WHERE id = p_book_id
  RETURNING * INTO v_book;
  IF NOT FOUND THEN RAISE EXCEPTION 'Book not found.'; END IF;
  RETURN v_book;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_deleted_book(p_book_id UUID)
RETURNS public.books
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_book public.books;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required for record restoration.';
  END IF;
  UPDATE public.books
  SET is_archived = FALSE, deleted_at = NULL, deleted_by = NULL, updated_at = now()
  WHERE id = p_book_id
  RETURNING * INTO v_book;
  IF NOT FOUND THEN RAISE EXCEPTION 'Book not found.'; END IF;
  RETURN v_book;
END;
$$;

-- 10. Atomic Fiscal Year Rollover (FYRO) RPC (FOLIO Finance)
CREATE OR REPLACE FUNCTION public.execute_fiscal_year_rollover(
  p_new_year TEXT,
  p_rollover_encumbrances BOOLEAN DEFAULT TRUE,
  p_carryover_pct NUMERIC DEFAULT 50,
  p_inflation_pct NUMERIC DEFAULT 5
)
RETURNS SETOF public.fiscal_budgets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required for fiscal year rollover.';
  END IF;

  RETURN QUERY
  INSERT INTO public.fiscal_budgets (fiscal_year, department, branch, allocated_amount, encumbered_amount, spent_amount, currency)
  SELECT
    TRIM(p_new_year),
    b.department,
    b.branch,
    ROUND(
      (b.allocated_amount * (1 + (COALESCE(p_inflation_pct, 5) / 100.0)))
      + (GREATEST(0, b.allocated_amount - b.spent_amount - b.encumbered_amount) * (COALESCE(p_carryover_pct, 50) / 100.0)),
      2
    ),
    CASE WHEN COALESCE(p_rollover_encumbrances, TRUE) THEN b.encumbered_amount ELSE 0 END,
    0,
    b.currency
  FROM public.fiscal_budgets b
  WHERE b.fiscal_year <> TRIM(p_new_year)
    AND NOT EXISTS (
      SELECT 1 FROM public.fiscal_budgets ex
      WHERE ex.fiscal_year = TRIM(p_new_year) AND ex.department = b.department AND ex.branch = b.branch
    )
  RETURNING *;
END;
$$;

-- 11. Strict Advisor-Clean RLS Policies (Authenticated/Public Anon Read Only Without private.* on anon)
ALTER TABLE public.proxy_authorizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conservation_treatments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.link_rot_audits ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.conservation_treatments, public.link_rot_audits TO anon;
GRANT SELECT, INSERT, UPDATE ON
  public.proxy_authorizations,
  public.article_requests,
  public.pos_shifts,
  public.conservation_treatments,
  public.link_rot_audits
TO authenticated;

DO $policies_022$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'proxy_authorizations' AND policyname = 'proxy_auth_select') THEN
    EXECUTE $sql$CREATE POLICY proxy_auth_select ON public.proxy_authorizations FOR SELECT TO authenticated USING (patron_id = (SELECT auth.uid()) OR proxy_member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY proxy_auth_insert ON public.proxy_authorizations FOR INSERT TO authenticated WITH CHECK (patron_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY proxy_auth_update ON public.proxy_authorizations FOR UPDATE TO authenticated USING (patron_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (patron_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'article_requests' AND policyname = 'article_req_select') THEN
    EXECUTE $sql$CREATE POLICY article_req_select ON public.article_requests FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY article_req_insert ON public.article_requests FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY article_req_update ON public.article_requests FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pos_shifts' AND policyname = 'pos_shifts_staff_select') THEN
    EXECUTE $sql$CREATE POLICY pos_shifts_staff_select ON public.pos_shifts FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY pos_shifts_staff_insert ON public.pos_shifts FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY pos_shifts_staff_update ON public.pos_shifts FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'conservation_treatments' AND policyname = 'conservation_anon_select') THEN
    EXECUTE $sql$CREATE POLICY conservation_anon_select ON public.conservation_treatments FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY conservation_auth_select ON public.conservation_treatments FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY conservation_staff_insert ON public.conservation_treatments FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'link_rot_audits' AND policyname = 'link_rot_anon_select') THEN
    EXECUTE $sql$CREATE POLICY link_rot_anon_select ON public.link_rot_audits FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY link_rot_auth_select ON public.link_rot_audits FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY link_rot_auth_insert ON public.link_rot_audits FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL)$sql$;
  END IF;
END
$policies_022$;

-- 12. Function Execute Grants
REVOKE ALL ON FUNCTION public.update_loan_claim_status(UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_loan_claim_status(UUID, TEXT, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.move_hold_target(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_hold_target(UUID, UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.soft_delete_book(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_book(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.restore_deleted_book(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_deleted_book(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.execute_fiscal_year_rollover(TEXT, BOOLEAN, NUMERIC, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_fiscal_year_rollover(TEXT, BOOLEAN, NUMERIC, NUMERIC) TO authenticated;

NOTIFY pgrst, 'reload schema';
