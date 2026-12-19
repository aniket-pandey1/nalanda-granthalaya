-- Migration 012: Phase 2 & 3 — Patron Privacy Auto-Purge & k-Anonymous Aggregates,
-- Study Pod Auto-Release & Occupancy, Equipment Lending (Library of Things),
-- Self-Checkout Kiosk & Intra-Branch Transit, Course Reserves, Acquisitions Budgets & POs,
-- Serials Subscriptions/Prediction, Institutional Repository (Theses + ORCID/DOI),
-- Interlibrary Loan (ILL), and CREW/MUSTIE Weeding & Turnover Forecasting

-- 1. Patron Privacy Auto-Purge & k-Anonymous Subject Analytics (ALA / Code4Lib)
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS auto_purge_loan_history BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS public_profile_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.loans
  ALTER COLUMN member_id DROP NOT NULL;

ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS is_anonymized BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.anonymous_circulation_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stat_month TEXT NOT NULL,
  genre TEXT NOT NULL DEFAULT 'General',
  format TEXT NOT NULL DEFAULT 'Paperback',
  branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  borrow_count INTEGER NOT NULL DEFAULT 1 CHECK (borrow_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_anon_circ_stat UNIQUE (stat_month, genre, format, branch)
);

CREATE OR REPLACE FUNCTION private.handle_loan_privacy_purge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_purge BOOLEAN := FALSE;
  v_unpaid NUMERIC(10, 2) := 0;
  v_genre TEXT := 'General';
  v_format TEXT := 'Paperback';
  v_branch TEXT := 'Main Granthalaya';
  v_month TEXT := to_char(COALESCE(NEW.returned_date, CURRENT_DATE), 'YYYY-MM');
BEGIN
  IF NEW.status = 'Returned' AND COALESCE(OLD.status::text, '') <> 'Returned' THEN
    SELECT COALESCE(b.genres[1], 'General'), b.format::text
    INTO v_genre, v_format
    FROM public.books b
    WHERE b.id = NEW.book_id;

    IF NEW.copy_id IS NOT NULL THEN
      SELECT COALESCE(c.branch, 'Main Granthalaya')
      INTO v_branch
      FROM public.copies c
      WHERE c.id = NEW.copy_id;
    END IF;

    INSERT INTO public.anonymous_circulation_stats (stat_month, genre, format, branch, borrow_count)
    VALUES (v_month, v_genre, v_format, v_branch, 1)
    ON CONFLICT (stat_month, genre, format, branch) DO UPDATE
      SET borrow_count = public.anonymous_circulation_stats.borrow_count + 1,
          updated_at = now();

    IF NEW.member_id IS NOT NULL THEN
      SELECT COALESCE(auto_purge_loan_history, FALSE) INTO v_purge
      FROM public.members
      WHERE id = NEW.member_id;

      SELECT COALESCE(SUM(GREATEST(0, amount - paid_amount)), 0) INTO v_unpaid
      FROM public.fines
      WHERE loan_id = NEW.id AND status = 'Unpaid';

      IF v_purge AND v_unpaid = 0 THEN
        NEW.member_id := NULL;
        NEW.issued_by := NULL;
        NEW.request_notes := '';
        NEW.is_anonymized := TRUE;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_loans_privacy_purge
  BEFORE UPDATE ON public.loans
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_loan_privacy_purge();

-- Prevent scrubbed member IDs from remaining in audit_logs when auto-purge runs
CREATE OR REPLACE FUNCTION private.record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor UUID;
  v_entity_id TEXT;
  v_payload JSONB;
BEGIN
  IF auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.members WHERE id = auth.uid()) THEN
    v_actor := auth.uid();
  ELSE
    v_actor := NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_entity_id := OLD.id::text;
    v_payload := jsonb_build_object('old', to_jsonb(OLD));
  ELSIF TG_OP = 'INSERT' THEN
    v_entity_id := NEW.id::text;
    v_payload := jsonb_build_object('new', to_jsonb(NEW));
  ELSE
    v_entity_id := NEW.id::text;
    IF TG_TABLE_NAME = 'loans' AND (NEW.is_anonymized = TRUE) THEN
      v_actor := NULL;
      v_payload := jsonb_build_object(
        'privacy_purge', TRUE,
        'status', NEW.status,
        'returned_date', NEW.returned_date
      );
    ELSE
      v_payload := jsonb_build_object('old', to_jsonb(OLD), 'new', to_jsonb(NEW));
    END IF;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  VALUES (v_actor, TG_OP, TG_TABLE_NAME, v_entity_id, v_payload);

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_k_anonymous_subject_stats(
  p_k_threshold INTEGER DEFAULT 5
)
RETURNS TABLE (
  cohort_label TEXT,
  borrow_total BIGINT,
  suppressed BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH raw_stats AS (
    SELECT
      COALESCE(genre, 'General') AS genre,
      SUM(borrow_count)::BIGINT AS total_cnt
    FROM public.anonymous_circulation_stats
    GROUP BY COALESCE(genre, 'General')
  ),
  bucketed AS (
    SELECT
      CASE WHEN r.total_cnt >= GREATEST(1, p_k_threshold) THEN r.genre ELSE 'Other (Suppressed k-anonymity cohort)' END AS cohort_label,
      SUM(r.total_cnt)::BIGINT AS borrow_total,
      BOOL_OR(r.total_cnt < GREATEST(1, p_k_threshold)) AS suppressed
    FROM raw_stats r
    GROUP BY 1
  )
  SELECT b.cohort_label, b.borrow_total, b.suppressed
  FROM bucketed b
  ORDER BY b.borrow_total DESC;
$$;

-- 2. Study Space Live Occupancy, 15-Min No-Show Auto-Release & Equipment Lending
ALTER TABLE public.study_spaces
  ADD COLUMN IF NOT EXISTS occupancy_status TEXT NOT NULL DEFAULT 'Open' CHECK (occupancy_status IN ('Open', 'Occupied', 'Maintenance')),
  ADD COLUMN IF NOT EXISTS occupancy_updated_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.release_stale_space_bookings()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_released INTEGER := 0;
  v_hour INTEGER := EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Kolkata'));
  v_min INTEGER := EXTRACT(MINUTE FROM (now() AT TIME ZONE 'Asia/Kolkata'));
  v_mins INTEGER := v_hour * 60 + v_min;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only library staff can sweep un-checked-in study space slots.';
  END IF;

  UPDATE public.space_bookings
  SET status = 'Cancelled',
      purpose = trim(concat(purpose, ' [Auto-released after 15m no-show]'))
  WHERE status = 'Confirmed'
    AND is_maintenance = FALSE
    AND (
      booking_date < CURRENT_DATE
      OR (
        booking_date = CURRENT_DATE AND (
          (slot = 'Morning' AND v_mins >= 8 * 60 + 15) OR
          (slot = 'Afternoon' AND v_mins >= 12 * 60 + 15) OR
          (slot = 'Evening' AND v_mins >= 17 * 60 + 15)
        )
      )
    );

  GET DIAGNOSTICS v_released = ROW_COUNT;
  RETURN v_released;
END;
$$;

CREATE TABLE IF NOT EXISTS public.equipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 140),
  category TEXT NOT NULL DEFAULT 'Hardware',
  branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  condition public.copy_condition NOT NULL DEFAULT 'New',
  status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'CheckedOut', 'Maintenance', 'Lost')),
  max_loan_hours INTEGER NOT NULL DEFAULT 24 CHECK (max_loan_hours BETWEEN 1 AND 720),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.equipment_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  checked_out_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ NOT NULL,
  returned_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Returned')),
  notes TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_equipment_loans_equipment ON public.equipment_loans (equipment_id, status);
CREATE INDEX IF NOT EXISTS idx_equipment_loans_member ON public.equipment_loans (member_id, status);
CREATE INDEX IF NOT EXISTS idx_equipment_loans_checked_out_by ON public.equipment_loans (checked_out_by);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_equipment_loan
  ON public.equipment_loans (equipment_id)
  WHERE status = 'Active';

CREATE OR REPLACE FUNCTION public.checkout_equipment(
  p_equipment_id UUID,
  p_member_id UUID
)
RETURNS public.equipment_loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_item public.equipment_items;
  v_member public.members;
  v_loan public.equipment_loans;
BEGIN
  IF NOT private.is_staff() AND p_member_id <> auth.uid() THEN
    RAISE EXCEPTION 'Patrons may only self-checkout equipment to their own account.';
  END IF;

  SELECT * INTO v_item FROM public.equipment_items WHERE id = p_equipment_id FOR UPDATE;
  IF NOT FOUND OR v_item.status <> 'Available' THEN
    RAISE EXCEPTION 'Equipment item is unavailable (%).', COALESCE(v_item.status, 'missing');
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = p_member_id;
  IF NOT FOUND OR v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Patron must be Active to borrow equipment.';
  END IF;

  UPDATE public.equipment_items SET status = 'CheckedOut' WHERE id = p_equipment_id;

  INSERT INTO public.equipment_loans (equipment_id, member_id, checked_out_by, due_at)
  VALUES (p_equipment_id, p_member_id, auth.uid(), now() + make_interval(hours => v_item.max_loan_hours))
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

CREATE OR REPLACE FUNCTION public.return_equipment(p_equipment_id UUID)
RETURNS public.equipment_loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_loan public.equipment_loans;
BEGIN
  IF NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can return library equipment.';
  END IF;

  UPDATE public.equipment_loans
  SET status = 'Returned', returned_at = now()
  WHERE equipment_id = p_equipment_id AND status = 'Active'
  RETURNING * INTO v_loan;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active loan found for this equipment item.';
  END IF;

  UPDATE public.equipment_items SET status = 'Available' WHERE id = p_equipment_id;
  RETURN v_loan;
END;
$$;

-- 3. Self-Checkout Kiosk & Intra-Branch Transit
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS pickup_branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  ADD COLUMN IF NOT EXISTS transit_status TEXT NOT NULL DEFAULT 'Local' CHECK (transit_status IN ('Local', 'InTransit', 'Arrived'));

CREATE OR REPLACE FUNCTION public.kiosk_checkout_by_codes(
  p_member_code TEXT,
  p_barcode TEXT
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_member public.members;
  v_copy public.copies;
  v_settings public.library_settings;
  v_loan public.loans;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Kiosk requires either a signed-in patron card match or an authorized desk session.';
  END IF;

  SELECT * INTO v_member
  FROM public.members
  WHERE lower(member_code) = lower(trim(COALESCE(p_member_code, '')))
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library card % not found.', p_member_code;
  END IF;

  IF NOT private.is_staff() AND v_member.id <> v_uid THEN
    RAISE EXCEPTION 'Signed-in patrons may only self-checkout using their own card code.';
  END IF;

  SELECT * INTO v_copy
  FROM public.copies
  WHERE lower(barcode) = lower(trim(COALESCE(p_barcode, '')))
     OR lower(copy_code) = lower(trim(COALESCE(p_barcode, '')))
  FOR UPDATE
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Barcode "%" does not match any catalog copy.', p_barcode;
  END IF;

  IF v_copy.status <> 'Available' THEN
    RAISE EXCEPTION 'Copy % cannot be self-checked out (%).', v_copy.copy_code, v_copy.status;
  END IF;

  v_settings := private.assert_member_eligible(v_member.id, v_copy.book_id);

  UPDATE public.copies SET status = 'CheckedOut' WHERE id = v_copy.id;

  INSERT INTO public.loans (
    copy_id, book_id, member_id, issued_by, checkout_date, due_date, status, request_notes
  )
  VALUES (
    v_copy.id,
    v_copy.book_id,
    v_member.id,
    v_uid,
    CURRENT_DATE,
    CURRENT_DATE + v_settings.loan_period_days,
    'Active',
    'Self-service kiosk checkout'
  )
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

-- 4. Academic Course Reserves
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code TEXT UNIQUE NOT NULL,
  course_title TEXT NOT NULL,
  instructor_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Computer Science',
  term TEXT NOT NULL DEFAULT '2026-27 Monsoon',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.course_reserve_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  priority TEXT NOT NULL DEFAULT 'Required' CHECK (priority IN ('Required', 'Recommended')),
  loan_window_hours INTEGER NOT NULL DEFAULT 48 CHECK (loan_window_hours BETWEEN 2 AND 336),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_course_book UNIQUE (course_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_course_reserve_items_course ON public.course_reserve_items (course_id);
CREATE INDEX IF NOT EXISTS idx_course_reserve_items_book ON public.course_reserve_items (book_id);

-- 5. Acquisitions: Vendors, Fiscal Budgets & Purchase Orders
CREATE TABLE IF NOT EXISTS public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  contact_email TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'INR',
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fiscal_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year TEXT NOT NULL DEFAULT 'FY 2026-27',
  department TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  allocated_amount NUMERIC(12, 2) NOT NULL CHECK (allocated_amount >= 0),
  encumbered_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (encumbered_amount >= 0),
  spent_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (spent_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_budget_fy_dept_branch UNIQUE (fiscal_year, department, branch)
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT UNIQUE NOT NULL,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  budget_id UUID NOT NULL REFERENCES public.fiscal_budgets(id) ON DELETE RESTRICT,
  suggestion_id UUID REFERENCES public.book_suggestions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  isbn TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_cost NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  status TEXT NOT NULL DEFAULT 'Ordered' CHECK (status IN ('Draft', 'Ordered', 'Received', 'Cancelled')),
  ordered_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_vendor ON public.purchase_orders (vendor_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_budget ON public.purchase_orders (budget_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_suggestion ON public.purchase_orders (suggestion_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_ordered_by ON public.purchase_orders (ordered_by);

CREATE OR REPLACE FUNCTION private.encumber_budget_on_po()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('Draft', 'Ordered') THEN
    UPDATE public.fiscal_budgets
    SET encumbered_amount = encumbered_amount + COALESCE(NEW.total_cost, NEW.quantity * NEW.unit_price)
    WHERE id = NEW.budget_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_po_encumber_budget
  AFTER INSERT ON public.purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION private.encumber_budget_on_po();

CREATE OR REPLACE FUNCTION public.receive_purchase_order(p_po_id UUID)
RETURNS public.purchase_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_po public.purchase_orders;
BEGIN
  IF NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only library staff can receive purchase orders.';
  END IF;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id FOR UPDATE;
  IF NOT FOUND OR v_po.status = 'Received' THEN
    RAISE EXCEPTION 'Purchase order missing or already received.';
  END IF;

  UPDATE public.purchase_orders
  SET status = 'Received', received_at = now()
  WHERE id = p_po_id
  RETURNING * INTO v_po;

  UPDATE public.fiscal_budgets
  SET encumbered_amount = GREATEST(0, encumbered_amount - v_po.total_cost),
      spent_amount = spent_amount + v_po.total_cost
  WHERE id = v_po.budget_id;

  IF v_po.suggestion_id IS NOT NULL THEN
    UPDATE public.book_suggestions SET status = 'Added' WHERE id = v_po.suggestion_id;
  END IF;

  RETURN v_po;
END;
$$;

-- 6. Serials & Periodicals Management
CREATE TABLE IF NOT EXISTS public.serial_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issn TEXT NOT NULL DEFAULT '',
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  frequency TEXT NOT NULL DEFAULT 'Monthly' CHECK (frequency IN ('Weekly', 'Monthly', 'Quarterly', 'Annual')),
  volume INTEGER NOT NULL DEFAULT 1,
  issue_number INTEGER NOT NULL DEFAULT 1,
  next_expected_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Paused', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_serial_subscriptions_vendor ON public.serial_subscriptions (vendor_id);

CREATE TABLE IF NOT EXISTS public.serial_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.serial_subscriptions(id) ON DELETE CASCADE,
  volume INTEGER NOT NULL,
  issue_number INTEGER NOT NULL,
  expected_date DATE NOT NULL,
  received_date DATE,
  status TEXT NOT NULL DEFAULT 'Expected' CHECK (status IN ('Expected', 'Received', 'ClaimedMissing')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_serial_issues_subscription ON public.serial_issues (subscription_id, expected_date);

CREATE OR REPLACE FUNCTION public.receive_serial_issue(p_issue_id UUID)
RETURNS public.serial_issues
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_issue public.serial_issues;
  v_sub public.serial_subscriptions;
  v_next_date DATE;
BEGIN
  IF NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can receive periodical issues.';
  END IF;

  SELECT * INTO v_issue FROM public.serial_issues WHERE id = p_issue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Serial issue not found.';
  END IF;

  UPDATE public.serial_issues
  SET status = 'Received', received_date = CURRENT_DATE
  WHERE id = p_issue_id
  RETURNING * INTO v_issue;

  SELECT * INTO v_sub FROM public.serial_subscriptions WHERE id = v_issue.subscription_id FOR UPDATE;
  IF FOUND AND v_sub.status = 'Active' THEN
    v_next_date := CASE v_sub.frequency
      WHEN 'Weekly' THEN v_issue.expected_date + 7
      WHEN 'Monthly' THEN (v_issue.expected_date + interval '1 month')::date
      WHEN 'Quarterly' THEN (v_issue.expected_date + interval '3 months')::date
      ELSE (v_issue.expected_date + interval '1 year')::date
    END;

    UPDATE public.serial_subscriptions
    SET issue_number = v_issue.issue_number + 1,
        next_expected_date = v_next_date
    WHERE id = v_sub.id;

    INSERT INTO public.serial_issues (subscription_id, volume, issue_number, expected_date, status)
    VALUES (v_sub.id, v_issue.volume, v_issue.issue_number + 1, v_next_date, 'Expected');
  END IF;

  RETURN v_issue;
END;
$$;

-- 7. Institutional Repository (Theses / Preprints / Exam Papers + ORCID/DOI)
CREATE TABLE IF NOT EXISTS public.repository_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 300),
  authors TEXT[] NOT NULL DEFAULT '{}',
  orcid_ids TEXT[] NOT NULL DEFAULT '{}',
  item_type TEXT NOT NULL DEFAULT 'Thesis' CHECK (item_type IN ('Thesis', 'Preprint', 'Dataset', 'ExamPaper', 'Report')),
  department TEXT NOT NULL DEFAULT 'Computer Science',
  publication_year INTEGER NOT NULL DEFAULT 2026,
  abstract TEXT NOT NULL DEFAULT '',
  doi TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT 'CC-BY-4.0',
  file_url TEXT NOT NULL DEFAULT '',
  embargo_until DATE,
  status TEXT NOT NULL DEFAULT 'Published' CHECK (status IN ('PendingReview', 'Published', 'Rejected')),
  submitted_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_repository_items_submitted_by ON public.repository_items (submitted_by);

-- 8. Interlibrary Loan (ILL) & Intra-Branch Transfer Requests
CREATE TABLE IF NOT EXISTS public.ill_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  book_title TEXT NOT NULL CHECK (char_length(trim(book_title)) BETWEEN 2 AND 300),
  author TEXT NOT NULL DEFAULT '',
  isbn_issn TEXT NOT NULL DEFAULT '',
  source_branch_or_library TEXT NOT NULL DEFAULT 'Main Granthalaya',
  direction TEXT NOT NULL DEFAULT 'IntraBranchTransit' CHECK (direction IN ('IntraBranchTransit', 'ExternalILL')),
  status TEXT NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested', 'InTransit', 'ReadyForPickup', 'Returned', 'Cancelled')),
  staff_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ill_requests_member ON public.ill_requests (member_id, created_at DESC);

-- 9. Collection Intelligence RPC: CREW / MUSTIE Weeding & Turnover Forecasting
CREATE OR REPLACE FUNCTION public.get_crew_weeding_candidates()
RETURNS TABLE (
  book_id UUID,
  title TEXT,
  genre TEXT,
  pub_year INTEGER,
  total_copies BIGINT,
  total_borrows BIGINT,
  last_checkout_date DATE,
  damaged_copies BIGINT,
  mustie_flags TEXT[],
  turnover_ratio NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT
    b.id AS book_id,
    b.title,
    COALESCE(b.genres[1], 'General') AS genre,
    b.pub_year,
    COUNT(DISTINCT c.id) AS total_copies,
    COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('Active', 'Returned', 'Overdue')) AS total_borrows,
    MAX(l.checkout_date) AS last_checkout_date,
    COUNT(DISTINCT c.id) FILTER (WHERE c.condition = 'Damaged') AS damaged_copies,
    ARRAY_REMOVE(ARRAY[
      CASE WHEN EXTRACT(YEAR FROM CURRENT_DATE) - b.pub_year >= 12 AND COUNT(DISTINCT l.id) = 0 THEN 'Superseded/LowUse (CREW Age)' END,
      CASE WHEN COUNT(DISTINCT c.id) FILTER (WHERE c.condition = 'Damaged') > 0 THEN 'Ugly/Worn (MUSTIE-U)' END,
      CASE WHEN b.digital_url <> '' AND COUNT(DISTINCT c.id) > 2 THEN 'Elsewhere Digital Copy (MUSTIE-E)' END,
      CASE WHEN MAX(l.checkout_date) IS NULL OR MAX(l.checkout_date) < CURRENT_DATE - interval '3 years' THEN 'Idle Shelf Stock (Stale >3y)' END
    ], NULL) AS mustie_flags,
    ROUND(
      COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('Active', 'Returned', 'Overdue'))::numeric /
      GREATEST(1, COUNT(DISTINCT c.id))::numeric,
      2
    ) AS turnover_ratio
  FROM public.books b
  LEFT JOIN public.copies c ON c.book_id = b.id
  LEFT JOIN public.loans l ON l.book_id = b.id
  WHERE b.is_archived = FALSE
  GROUP BY b.id
  ORDER BY turnover_ratio ASC, b.pub_year ASC;
$$;

-- 10. RLS, Grants & Realtime
DO $rls_012$
DECLARE
  tname TEXT;
BEGIN
  FOREACH tname IN ARRAY ARRAY[
    'anonymous_circulation_stats',
    'equipment_items',
    'equipment_loans',
    'courses',
    'course_reserve_items',
    'vendors',
    'fiscal_budgets',
    'purchase_orders',
    'serial_subscriptions',
    'serial_issues',
    'repository_items',
    'ill_requests'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tname);
  END LOOP;
END
$rls_012$;

GRANT SELECT ON public.equipment_items, public.courses, public.course_reserve_items, public.repository_items, public.anonymous_circulation_stats TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment_items, public.equipment_loans, public.courses, public.course_reserve_items, public.vendors, public.fiscal_budgets, public.purchase_orders, public.serial_subscriptions, public.serial_issues, public.repository_items, public.ill_requests TO authenticated;

DO $policies_012$
BEGIN
  -- Public read / Staff write tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'anonymous_circulation_stats' AND policyname = 'anon_circ_select') THEN
    EXECUTE $sql$CREATE POLICY anon_circ_select ON public.anonymous_circulation_stats FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY anon_circ_staff_insert ON public.anonymous_circulation_stats FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY anon_circ_staff_update ON public.anonymous_circulation_stats FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'equipment_items' AND policyname = 'equipment_items_select') THEN
    EXECUTE $sql$CREATE POLICY equipment_items_select ON public.equipment_items FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY equipment_items_staff_insert ON public.equipment_items FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equipment_items_staff_update ON public.equipment_items FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equipment_items_staff_delete ON public.equipment_items FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'equipment_loans' AND policyname = 'equipment_loans_select') THEN
    EXECUTE $sql$CREATE POLICY equipment_loans_select ON public.equipment_loans FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equipment_loans_staff_insert ON public.equipment_loans FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equipment_loans_staff_update ON public.equipment_loans FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'courses' AND policyname = 'courses_select') THEN
    EXECUTE $sql$CREATE POLICY courses_select ON public.courses FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY courses_staff_insert ON public.courses FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY courses_staff_update ON public.courses FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY courses_staff_delete ON public.courses FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'course_reserve_items' AND policyname = 'course_reserves_select') THEN
    EXECUTE $sql$CREATE POLICY course_reserves_select ON public.course_reserve_items FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY course_reserves_staff_insert ON public.course_reserve_items FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY course_reserves_staff_update ON public.course_reserve_items FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY course_reserves_staff_delete ON public.course_reserve_items FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- Staff-only financial & serial operations tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'vendors' AND policyname = 'vendors_staff_select') THEN
    EXECUTE $sql$CREATE POLICY vendors_staff_select ON public.vendors FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY vendors_staff_insert ON public.vendors FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY vendors_staff_update ON public.vendors FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY vendors_staff_delete ON public.vendors FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fiscal_budgets' AND policyname = 'fiscal_budgets_staff_select') THEN
    EXECUTE $sql$CREATE POLICY fiscal_budgets_staff_select ON public.fiscal_budgets FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY fiscal_budgets_staff_insert ON public.fiscal_budgets FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY fiscal_budgets_staff_update ON public.fiscal_budgets FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY fiscal_budgets_staff_delete ON public.fiscal_budgets FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'purchase_orders' AND policyname = 'purchase_orders_staff_select') THEN
    EXECUTE $sql$CREATE POLICY purchase_orders_staff_select ON public.purchase_orders FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY purchase_orders_staff_insert ON public.purchase_orders FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY purchase_orders_staff_update ON public.purchase_orders FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY purchase_orders_staff_delete ON public.purchase_orders FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'serial_subscriptions' AND policyname = 'serial_subs_staff_select') THEN
    EXECUTE $sql$CREATE POLICY serial_subs_staff_select ON public.serial_subscriptions FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_subs_staff_insert ON public.serial_subscriptions FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_subs_staff_update ON public.serial_subscriptions FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_subs_staff_delete ON public.serial_subscriptions FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'serial_issues' AND policyname = 'serial_issues_staff_select') THEN
    EXECUTE $sql$CREATE POLICY serial_issues_staff_select ON public.serial_issues FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_issues_staff_insert ON public.serial_issues FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_issues_staff_update ON public.serial_issues FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY serial_issues_staff_delete ON public.serial_issues FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- Institutional repository (embargo & approval respected in SELECT; anon separated from private.is_staff())
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_items' AND policyname = 'repository_items_anon_select') THEN
    EXECUTE $sql$CREATE POLICY repository_items_anon_select ON public.repository_items FOR SELECT TO anon USING (status = 'Published' AND (embargo_until IS NULL OR embargo_until <= CURRENT_DATE))$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_items' AND policyname = 'repository_items_auth_select') THEN
    EXECUTE $sql$CREATE POLICY repository_items_auth_select ON public.repository_items FOR SELECT TO authenticated USING ((status = 'Published' AND (embargo_until IS NULL OR embargo_until <= CURRENT_DATE)) OR submitted_by = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_items' AND policyname = 'repository_items_insert') THEN
    EXECUTE $sql$CREATE POLICY repository_items_insert ON public.repository_items FOR INSERT TO authenticated WITH CHECK (submitted_by = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY repository_items_staff_update ON public.repository_items FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY repository_items_staff_delete ON public.repository_items FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- Owner + Staff Interlibrary Loan
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ill_requests' AND policyname = 'ill_requests_select') THEN
    EXECUTE $sql$CREATE POLICY ill_requests_select ON public.ill_requests FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY ill_requests_insert ON public.ill_requests FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY ill_requests_update ON public.ill_requests FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;
END
$policies_012$;

REVOKE ALL ON FUNCTION public.release_stale_space_bookings() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.checkout_equipment(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.return_equipment(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.kiosk_checkout_by_codes(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.receive_purchase_order(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.receive_serial_issue(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_crew_weeding_candidates() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.release_stale_space_bookings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.checkout_equipment(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_equipment(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_checkout_by_codes(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.receive_serial_issue(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_crew_weeding_candidates() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_k_anonymous_subject_stats(INTEGER) TO anon, authenticated;

-- 11. Starter Seeds for Phase 2 & 3 (Idempotent)
INSERT INTO public.courses (id, course_code, course_title, instructor_name, department, term)
VALUES
  ('88888888-8888-4888-8888-888888888801', 'CS-402', 'Distributed Systems & Consensus', 'Prof. Arvind Subramanian', 'Computer Science', '2026-27 Monsoon'),
  ('88888888-8888-4888-8888-888888888802', 'HIST-305', 'Foundations of Indian Governance & Economics', 'Dr. Meenakshi Sharma', 'Humanities & Polity', '2026-27 Monsoon')
ON CONFLICT (course_code) DO NOTHING;

INSERT INTO public.course_reserve_items (course_id, book_id, priority, loan_window_hours, notes)
VALUES
  ('88888888-8888-4888-8888-888888888801', '11111111-1111-4111-8111-111111111102', 'Required', 48, 'Chapters 5–9 (Replication, Linearizability & Raft)'),
  ('88888888-8888-4888-8888-888888888801', '11111111-1111-4111-8111-111111111109', 'Recommended', 72, 'Graph algorithms & dynamic programming refresher'),
  ('88888888-8888-4888-8888-888888888802', '11111111-1111-4111-8111-111111111107', 'Required', 48, 'Book I–III Treasury, espionage & taxation'),
  ('88888888-8888-4888-8888-888888888802', '11111111-1111-4111-8111-111111111106', 'Recommended', 72, 'Chapters 4–6 historical perspective')
ON CONFLICT DO NOTHING;

INSERT INTO public.vendors (id, name, contact_email, currency, discount_percent)
VALUES
  ('99999999-9999-4999-8999-999999999901', 'Motilal Banarsidass Academic Publishers', 'orders@mlbd.example.in', 'INR', 15.0),
  ('99999999-9999-4999-8999-999999999902', 'Shroff Publishers & Distributors (O’Reilly India)', 'institutional@spd.example.in', 'INR', 20.0)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.fiscal_budgets (id, fiscal_year, department, branch, allocated_amount, encumbered_amount, spent_amount)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'FY 2026-27', 'STEM & Computing', 'STEM Annex', 250000, 12500, 48200),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', 'FY 2026-27', 'Indic & Humanities', 'Main Granthalaya', 180000, 6400, 31900)
ON CONFLICT DO NOTHING;

INSERT INTO public.serial_subscriptions (id, title, issn, vendor_id, branch, frequency, volume, issue_number, next_expected_date)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', 'Current Science (Indian Academy of Sciences)', '0011-3891', '99999999-9999-4999-8999-999999999902', 'STEM Annex', 'Monthly', 131, 6, CURRENT_DATE + 10),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 'Economic & Political Weekly (EPW)', '0012-9976', '99999999-9999-4999-8999-999999999901', 'Main Granthalaya', 'Weekly', 61, 48, CURRENT_DATE + 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.serial_issues (subscription_id, volume, issue_number, expected_date, status)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', 131, 6, CURRENT_DATE + 10, 'Expected'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 61, 48, CURRENT_DATE + 3, 'Expected')
ON CONFLICT DO NOTHING;

INSERT INTO public.equipment_items (id, asset_code, name, category, branch, max_loan_hours, notes)
VALUES
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'EQ-KINDLE-01', 'Kindle Paperwhite (Dyslexia Font Preloaded)', 'E-Reader', 'Digital Commons', 168, 'Includes USB-C cable and protective sleeve'),
  ('cccccccc-cccc-4ccc-8ccc-dddddddddd02', 'EQ-CALC-02', 'Casio fx-991CW Scientific Calculator', 'STEM Kit', 'STEM Annex', 48, 'For exam prep & lab rooms')
ON CONFLICT (asset_code) DO NOTHING;

INSERT INTO public.repository_items (id, title, authors, orcid_ids, item_type, department, publication_year, abstract, doi, license, status)
VALUES
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
    'Privacy-Preserving Hybrid Retrieval in Community Library PostgreSQL Deployments',
    ARRAY['Arundhati Deshmukh', 'Vikramaditya Rao'],
    ARRAY['0000-0002-1825-0097', '0000-0001-5109-3700'],
    'Preprint',
    'Computer Science & Information Science',
    2026,
    'Evaluates dense 384-dim pgvector embeddings fused with PostgreSQL ts_rank_cd via Reciprocal Rank Fusion alongside zero-history auto-purge triggers.',
    '10.5281/zenodo.1492026',
    'CC-BY-4.0',
    'Published'
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
    'GATE 2026 CS — Distributed Systems & DBMS Solved Question Archive',
    ARRAY['Nalanda Academic Commons'],
    ARRAY[]::text[],
    'ExamPaper',
    'Computer Science',
    2026,
    'Annotated past-paper compilation mapped to standard textbooks in the STEM Annex.',
    '',
    'CC-BY-SA-4.0',
    'Published'
  )
ON CONFLICT (id) DO NOTHING;

DO $realtime_012$
DECLARE
  tname TEXT;
BEGIN
  FOREACH tname IN ARRAY ARRAY[
    'equipment_items',
    'equipment_loans',
    'courses',
    'course_reserve_items',
    'purchase_orders',
    'serial_subscriptions',
    'serial_issues',
    'repository_items',
    'ill_requests'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tname);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END
$realtime_012$;
