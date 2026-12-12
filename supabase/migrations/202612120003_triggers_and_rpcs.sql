-- Migration 003: Security Triggers, Audit Trails & Transactional PostgreSQL RPC Functions

-- 1. Automatic Member Profile Creation on Auth Signup
CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT;
  v_name TEXT;
  v_gh TEXT;
BEGIN
  v_code := 'SADASYA-' || upper(substr(replace(NEW.id::text, '-', ''), 1, 6));
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'user_name'), ''),
    split_part(COALESCE(NEW.email, 'pathak@nalanda.local'), '@', 1)
  );
  v_gh := NULLIF(trim(NEW.raw_user_meta_data ->> 'user_name'), '');

  INSERT INTO public.members (id, member_code, full_name, email, github_username, role, status)
  VALUES (
    NEW.id,
    v_code,
    v_name,
    COALESCE(NEW.email, v_code || '@users.noreply.library.local'),
    v_gh,
    'patron',
    'Active'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_auth_user();

-- 2. Column-Level Privilege Guard on Members Updates
CREATE OR REPLACE FUNCTION private.protect_member_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT private.is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Only administrators may change member roles.';
  END IF;

  IF NOT private.is_staff() THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.max_loans_override IS DISTINCT FROM OLD.max_loans_override
       OR NEW.member_code IS DISTINCT FROM OLD.member_code
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Patrons may only update their own contact preferences, full name, and phone.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_member_columns ON public.members;
CREATE TRIGGER trg_protect_member_columns
  BEFORE UPDATE ON public.members
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_member_privileged_columns();

-- 3. Tamper-Evident Append-Only Audit Trigger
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
    v_payload := jsonb_build_object('old', to_jsonb(OLD), 'new', to_jsonb(NEW));
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  VALUES (v_actor, TG_OP, TG_TABLE_NAME, v_entity_id, v_payload);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_books ON public.books;
CREATE TRIGGER trg_audit_books AFTER INSERT OR UPDATE OR DELETE ON public.books
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_copies ON public.copies;
CREATE TRIGGER trg_audit_copies AFTER INSERT OR UPDATE OR DELETE ON public.copies
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_members ON public.members;
CREATE TRIGGER trg_audit_members AFTER INSERT OR UPDATE OR DELETE ON public.members
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_loans ON public.loans;
CREATE TRIGGER trg_audit_loans AFTER INSERT OR UPDATE OR DELETE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_reservations ON public.reservations;
CREATE TRIGGER trg_audit_reservations AFTER INSERT OR UPDATE OR DELETE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_fines ON public.fines;
CREATE TRIGGER trg_audit_fines AFTER INSERT OR UPDATE OR DELETE ON public.fines
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_settings ON public.library_settings;
CREATE TRIGGER trg_audit_settings AFTER UPDATE ON public.library_settings
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

-- 4. Full-Text + Trigram Search RPC (anonymized copy counts & next available date safe for anon)
CREATE OR REPLACE FUNCTION public.search_books(
  p_query TEXT DEFAULT '',
  p_genre TEXT DEFAULT 'all',
  p_availability TEXT DEFAULT 'all',
  p_language TEXT DEFAULT 'all',
  p_format TEXT DEFAULT 'all',
  p_year_min INTEGER DEFAULT NULL,
  p_year_max INTEGER DEFAULT NULL,
  p_include_archived BOOLEAN DEFAULT FALSE,
  p_sort_by TEXT DEFAULT 'relevance',
  p_limit INTEGER DEFAULT 24,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  book JSONB,
  total_copies BIGINT,
  available_copies BIGINT,
  checked_out_copies BIGINT,
  reserved_copies BIGINT,
  maintenance_or_lost_copies BIGINT,
  next_available_date DATE,
  waitlist_count BIGINT,
  total_borrow_count BIGINT,
  relevance_rank REAL,
  total_matches BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_clean_query TEXT := trim(COALESCE(p_query, ''));
  v_tsquery TSQUERY;
BEGIN
  IF v_clean_query <> '' THEN
    v_tsquery := websearch_to_tsquery('english', v_clean_query);
  ELSE
    v_tsquery := NULL;
  END IF;

  RETURN QUERY
  WITH aggregated AS (
    SELECT
      b.id,
      (to_jsonb(b) - 'search_tsv') AS book_json,
      b.title,
      b.created_at,
      COUNT(DISTINCT c.id) AS total_copies,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'Available') AS available_copies,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'CheckedOut') AS checked_out_copies,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'Reserved') AS reserved_copies,
      COUNT(DISTINCT c.id) FILTER (WHERE c.status IN ('Lost', 'Maintenance')) AS maintenance_or_lost_copies,
      MIN(l.due_date) FILTER (WHERE l.status IN ('Active', 'Overdue')) AS next_available_date,
      COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('Queued', 'ReadyForPickup')) AS waitlist_count,
      COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('Active', 'Returned', 'Overdue')) AS total_borrow_count,
      CASE
        WHEN v_clean_query = '' THEN 0::real
        ELSE (
          COALESCE(ts_rank(b.search_tsv, v_tsquery), 0) * 2.0 +
          GREATEST(extensions.similarity(b.title, v_clean_query), 0)
        )::real
      END AS rel_rank
    FROM public.books b
    LEFT JOIN public.copies c ON c.book_id = b.id
    LEFT JOIN public.loans l ON l.book_id = b.id
    LEFT JOIN public.reservations r ON r.book_id = b.id
    WHERE (p_include_archived OR b.is_archived = FALSE)
      AND (p_genre = 'all' OR p_genre = ANY(b.genres))
      AND (p_language = 'all' OR b.language = p_language)
      AND (p_format = 'all' OR b.format::text = p_format)
      AND (p_year_min IS NULL OR b.pub_year >= p_year_min)
      AND (p_year_max IS NULL OR b.pub_year <= p_year_max)
      AND (
        v_clean_query = ''
        OR b.search_tsv @@ v_tsquery
        OR b.title % v_clean_query
        OR COALESCE(b.isbn_13, '') ILIKE '%' || v_clean_query || '%'
        OR COALESCE(b.isbn_10, '') ILIKE '%' || v_clean_query || '%'
        OR array_to_string(b.authors, ' ') ILIKE '%' || v_clean_query || '%'
      )
    GROUP BY b.id
  ),
  filtered AS (
    SELECT *
    FROM aggregated a
    WHERE (
      p_availability = 'all'
      OR (p_availability = 'available' AND a.available_copies > 0)
      OR (p_availability = 'waitlist' AND a.available_copies = 0)
    )
  )
  SELECT
    f.book_json,
    f.total_copies,
    f.available_copies,
    f.checked_out_copies,
    f.reserved_copies,
    f.maintenance_or_lost_copies,
    f.next_available_date,
    f.waitlist_count,
    f.total_borrow_count,
    f.rel_rank,
    COUNT(*) OVER() AS total_matches
  FROM filtered f
  ORDER BY
    CASE WHEN p_sort_by = 'title' THEN f.title END ASC,
    CASE WHEN p_sort_by = 'newest' THEN f.created_at END DESC,
    CASE WHEN p_sort_by = 'popular' THEN f.total_borrow_count END DESC,
    CASE WHEN p_sort_by = 'relevance' THEN f.rel_rank END DESC,
    f.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 100)
  OFFSET GREATEST(p_offset, 0);
END;
$$;

-- 5. Internal Eligibility Checker (non-exposed private schema)
CREATE OR REPLACE FUNCTION private.assert_member_eligible(
  p_member_id UUID,
  p_book_id UUID,
  p_exclude_loan_id UUID DEFAULT NULL
)
RETURNS public.library_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member public.members;
  v_book public.books;
  v_settings public.library_settings;
  v_active_count INTEGER;
  v_overdue_count INTEGER;
  v_unpaid_fines NUMERIC(10, 2);
  v_max_allowed INTEGER;
BEGIN
  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;
  SELECT * INTO v_member FROM public.members WHERE id = p_member_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member % does not exist.', p_member_id;
  END IF;

  IF v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Member account is % and cannot borrow.', v_member.status;
  END IF;

  SELECT * INTO v_book FROM public.books WHERE id = p_book_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book % does not exist.', p_book_id;
  END IF;
  IF v_book.is_archived THEN
    RAISE EXCEPTION 'Book "%" is archived.', v_book.title;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE status IN ('Active', 'Overdue', 'Pending') AND (p_exclude_loan_id IS NULL OR id <> p_exclude_loan_id)),
    COUNT(*) FILTER (WHERE status = 'Overdue')
  INTO v_active_count, v_overdue_count
  FROM public.loans
  WHERE member_id = p_member_id;

  v_max_allowed := COALESCE(v_member.max_loans_override, v_settings.max_active_loans);
  IF v_active_count >= v_max_allowed THEN
    RAISE EXCEPTION 'Borrowing limit reached (%/ % active or pending loans).', v_active_count, v_max_allowed;
  END IF;

  IF v_overdue_count > 0 THEN
    RAISE EXCEPTION 'Member has % overdue loan(s) that must be returned first.', v_overdue_count;
  END IF;

  SELECT COALESCE(SUM(GREATEST(0, amount - paid_amount)), 0)
  INTO v_unpaid_fines
  FROM public.fines
  WHERE member_id = p_member_id AND status = 'Unpaid';

  IF v_unpaid_fines > v_settings.max_unpaid_fine_threshold THEN
    RAISE EXCEPTION 'Unpaid fine balance (% %) exceeds threshold (% %).', v_settings.currency, v_unpaid_fines, v_settings.currency, v_settings.max_unpaid_fine_threshold;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.loans
    WHERE member_id = p_member_id AND book_id = p_book_id AND status IN ('Active', 'Overdue')
  ) THEN
    RAISE EXCEPTION 'Member already has an active loan for this title.';
  END IF;

  RETURN v_settings;
END;
$$;

-- 6. Atomic Librarian Checkout RPC (SELECT ... FOR UPDATE)
CREATE OR REPLACE FUNCTION public.checkout_copy(
  p_copy_id UUID,
  p_member_id UUID,
  p_book_id UUID DEFAULT NULL
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_copy public.copies;
  v_settings public.library_settings;
  v_hold public.reservations;
  v_loan public.loans;
  v_target_book_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can perform direct desk checkouts.';
  END IF;

  IF p_copy_id IS NOT NULL THEN
    SELECT * INTO v_copy FROM public.copies WHERE id = p_copy_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Copy % not found.', p_copy_id;
    END IF;
    v_target_book_id := COALESCE(p_book_id, v_copy.book_id);
  ELSIF p_book_id IS NOT NULL THEN
    v_target_book_id := p_book_id;
    SELECT c.* INTO v_copy
    FROM public.copies c
    JOIN public.reservations r ON r.assigned_copy_id = c.id
    WHERE c.book_id = p_book_id
      AND c.status = 'Reserved'
      AND r.member_id = p_member_id
      AND r.status = 'ReadyForPickup'
    FOR UPDATE OF c
    LIMIT 1;

    IF NOT FOUND THEN
      SELECT * INTO v_copy
      FROM public.copies
      WHERE book_id = p_book_id AND status = 'Available'
      ORDER BY copy_code ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No available copy found for book %.', p_book_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Either p_copy_id or p_book_id must be provided.';
  END IF;

  IF v_copy.book_id <> v_target_book_id THEN
    RAISE EXCEPTION 'Copy % does not belong to book %.', v_copy.copy_code, v_target_book_id;
  END IF;

  v_settings := private.assert_member_eligible(p_member_id, v_target_book_id);

  IF v_copy.status = 'Reserved' THEN
    SELECT * INTO v_hold
    FROM public.reservations
    WHERE assigned_copy_id = v_copy.id
      AND member_id = p_member_id
      AND status = 'ReadyForPickup'
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Copy % is currently reserved for another patron.', v_copy.copy_code;
    END IF;
  ELSIF v_copy.status <> 'Available' THEN
    RAISE EXCEPTION 'Copy % is currently %.', v_copy.copy_code, v_copy.status;
  END IF;

  UPDATE public.copies SET status = 'CheckedOut' WHERE id = v_copy.id;

  UPDATE public.reservations
  SET status = 'Fulfilled', assigned_copy_id = v_copy.id
  WHERE book_id = v_target_book_id
    AND member_id = p_member_id
    AND status IN ('ReadyForPickup', 'Queued');

  INSERT INTO public.loans (
    copy_id, book_id, member_id, issued_by, checkout_date, due_date, status
  )
  VALUES (
    v_copy.id,
    v_target_book_id,
    p_member_id,
    auth.uid(),
    CURRENT_DATE,
    CURRENT_DATE + v_settings.loan_period_days,
    'Active'
  )
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

-- 7. Atomic Return Copy RPC
CREATE OR REPLACE FUNCTION public.return_copy(p_copy_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_copy public.copies;
  v_loan public.loans;
  v_next_hold public.reservations;
  v_settings public.library_settings;
  v_book_title TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can process copy returns.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;
  SELECT * INTO v_copy FROM public.copies WHERE id = p_copy_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Copy % not found.', p_copy_id;
  END IF;

  SELECT * INTO v_loan
  FROM public.loans
  WHERE copy_id = p_copy_id AND status IN ('Active', 'Overdue')
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active or overdue loan found for copy %.', v_copy.copy_code;
  END IF;

  UPDATE public.loans
  SET status = 'Returned', returned_date = CURRENT_DATE
  WHERE id = v_loan.id
  RETURNING * INTO v_loan;

  SELECT title INTO v_book_title FROM public.books WHERE id = v_loan.book_id;

  SELECT * INTO v_next_hold
  FROM public.reservations
  WHERE book_id = v_loan.book_id AND status = 'Queued'
  ORDER BY requested_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.reservations
    SET
      status = 'ReadyForPickup',
      assigned_copy_id = v_copy.id,
      expires_at = now() + make_interval(hours => v_settings.hold_expiry_hours)
    WHERE id = v_next_hold.id
    RETURNING * INTO v_next_hold;

    UPDATE public.copies SET status = 'Reserved' WHERE id = v_copy.id;

    INSERT INTO public.notifications (member_id, type, title, message)
    VALUES (
      v_next_hold.member_id,
      'hold_ready',
      'Aarakshit Pustak Taiyar Hai',
      format('Prati %s ("%s") %s tak sangrah ke liye surakshit hai.', v_copy.copy_code, v_book_title, to_char(v_next_hold.expires_at, 'YYYY-MM-DD HH24:MI TZ'))
    );
  ELSE
    UPDATE public.copies SET status = 'Available' WHERE id = v_copy.id;
  END IF;

  RETURN jsonb_build_object(
    'loan', to_jsonb(v_loan),
    'assigned_hold', CASE WHEN v_next_hold.id IS NOT NULL THEN to_jsonb(v_next_hold) ELSE NULL END
  );
END;
$$;

-- 8. Atomic Loan Renewal RPC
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

-- 9. Patron Borrow Request Workflow RPCs
CREATE OR REPLACE FUNCTION public.submit_borrow_request(
  p_book_id UUID,
  p_notes TEXT DEFAULT ''
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_member_id UUID := auth.uid();
  v_loan public.loans;
BEGIN
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a borrow request.';
  END IF;

  PERFORM private.assert_member_eligible(v_member_id, p_book_id);

  IF NOT EXISTS (
    SELECT 1 FROM public.copies
    WHERE book_id = p_book_id AND status = 'Available'
  ) THEN
    RAISE EXCEPTION 'No copies are currently available; please join the waitlist instead.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.loans
    WHERE member_id = v_member_id AND book_id = p_book_id AND status = 'Pending'
  ) THEN
    RAISE EXCEPTION 'You already have a pending borrow request for this title.';
  END IF;

  INSERT INTO public.loans (book_id, member_id, status, request_notes)
  VALUES (p_book_id, v_member_id, 'Pending', COALESCE(p_notes, ''))
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_borrow_request(
  p_loan_id UUID,
  p_copy_id UUID DEFAULT NULL
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_pending public.loans;
  v_copy public.copies;
  v_settings public.library_settings;
  v_book_title TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can approve borrow requests.';
  END IF;

  SELECT * INTO v_pending FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND OR v_pending.status <> 'Pending' THEN
    RAISE EXCEPTION 'Pending borrow request % not found.', p_loan_id;
  END IF;

  IF p_copy_id IS NOT NULL THEN
    SELECT * INTO v_copy FROM public.copies WHERE id = p_copy_id AND book_id = v_pending.book_id AND status = 'Available' FOR UPDATE;
  ELSE
    SELECT * INTO v_copy FROM public.copies WHERE book_id = v_pending.book_id AND status = 'Available' ORDER BY copy_code ASC FOR UPDATE SKIP LOCKED LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No available copy remains to fulfill this borrow request.';
  END IF;

  v_settings := private.assert_member_eligible(v_pending.member_id, v_pending.book_id, v_pending.id);

  UPDATE public.copies SET status = 'CheckedOut' WHERE id = v_copy.id;

  UPDATE public.loans
  SET
    copy_id = v_copy.id,
    issued_by = auth.uid(),
    checkout_date = CURRENT_DATE,
    due_date = CURRENT_DATE + v_settings.loan_period_days,
    status = 'Active'
  WHERE id = v_pending.id
  RETURNING * INTO v_pending;

  SELECT title INTO v_book_title FROM public.books WHERE id = v_pending.book_id;
  INSERT INTO public.notifications (member_id, type, title, message)
  VALUES (
    v_pending.member_id,
    'request_update',
    'Pustak Aavedan Sweekrit',
    format('"%s" (%s) ka aapka aavedan sweekrit ho gaya hai. Wapasi tithi: %s.', v_book_title, v_copy.copy_code, v_pending.due_date)
  );

  RETURN v_pending;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_borrow_request(
  p_loan_id UUID,
  p_reason TEXT DEFAULT ''
)
RETURNS public.loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_loan public.loans;
  v_book_title TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can reject borrow requests.';
  END IF;

  UPDATE public.loans
  SET status = 'Rejected', request_notes = COALESCE(NULLIF(trim(p_reason), ''), request_notes)
  WHERE id = p_loan_id AND status = 'Pending'
  RETURNING * INTO v_loan;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending borrow request % not found.', p_loan_id;
  END IF;

  SELECT title INTO v_book_title FROM public.books WHERE id = v_loan.book_id;
  INSERT INTO public.notifications (member_id, type, title, message)
  VALUES (
    v_loan.member_id,
    'request_update',
    'Pustak Aavedan Asweekrit',
    format('"%s" ka aavedan asweekrit hua. %s', v_book_title, COALESCE(p_reason, ''))
  );

  RETURN v_loan;
END;
$$;

-- 10. FIFO Waitlist Holds RPCs
CREATE OR REPLACE FUNCTION public.place_hold(
  p_book_id UUID,
  p_member_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_target_member UUID := COALESCE(p_member_id, auth.uid());
  v_member public.members;
  v_settings public.library_settings;
  v_unpaid NUMERIC(10, 2);
  v_res public.reservations;
  v_pos INTEGER;
BEGIN
  IF auth.uid() IS NULL OR v_target_member IS NULL THEN
    RAISE EXCEPTION 'Authentication required to join waitlist.';
  END IF;

  IF v_target_member <> auth.uid() AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;
  SELECT * INTO v_member FROM public.members WHERE id = v_target_member FOR UPDATE;
  IF NOT FOUND OR v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Active member account required to place a hold.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.copies WHERE book_id = p_book_id AND status = 'Available') THEN
    RAISE EXCEPTION 'At least one copy is available now; borrow directly instead of joining waitlist.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.copies WHERE book_id = p_book_id AND status IN ('CheckedOut', 'Reserved')) THEN
    RAISE EXCEPTION 'No circulating copies exist for this title.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.loans WHERE member_id = v_target_member AND book_id = p_book_id AND status IN ('Active', 'Overdue')) THEN
    RAISE EXCEPTION 'Member already holds an active loan for this title.';
  END IF;

  SELECT COALESCE(SUM(GREATEST(0, amount - paid_amount)), 0)
  INTO v_unpaid FROM public.fines WHERE member_id = v_target_member AND status = 'Unpaid';
  IF v_unpaid > v_settings.max_unpaid_fine_threshold THEN
    RAISE EXCEPTION 'Unpaid fines exceed threshold.';
  END IF;

  INSERT INTO public.reservations (book_id, member_id, status)
  VALUES (p_book_id, v_target_member, 'Queued')
  RETURNING * INTO v_res;

  SELECT COUNT(*) INTO v_pos
  FROM public.reservations
  WHERE book_id = p_book_id AND status = 'Queued' AND requested_at <= v_res.requested_at;

  RETURN jsonb_build_object('reservation', to_jsonb(v_res), 'queue_position', v_pos);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_hold(p_reservation_id UUID)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_res public.reservations;
  v_next public.reservations;
  v_settings public.library_settings;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;
  SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation % not found.', p_reservation_id;
  END IF;

  IF v_res.member_id <> auth.uid() AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;

  IF v_res.status NOT IN ('Queued', 'ReadyForPickup') THEN
    RAISE EXCEPTION 'Reservation is already %.', v_res.status;
  END IF;

  UPDATE public.reservations
  SET status = 'Cancelled', expires_at = NULL
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  IF v_res.assigned_copy_id IS NOT NULL THEN
    SELECT * INTO v_next
    FROM public.reservations
    WHERE book_id = v_res.book_id AND status = 'Queued'
    ORDER BY requested_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.reservations
      SET
        status = 'ReadyForPickup',
        assigned_copy_id = v_res.assigned_copy_id,
        expires_at = now() + make_interval(hours => v_settings.hold_expiry_hours)
      WHERE id = v_next.id;
    ELSE
      UPDATE public.copies SET status = 'Available' WHERE id = v_res.assigned_copy_id;
    END IF;
  END IF;

  RETURN v_res;
END;
$$;

-- 11. Fine Payment & Waiver RPCs
CREATE OR REPLACE FUNCTION public.record_fine_payment(
  p_fine_id UUID,
  p_payment_amount NUMERIC,
  p_notes TEXT
)
RETURNS public.fines
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_fine public.fines;
  v_remaining NUMERIC(10, 2);
  v_next_paid NUMERIC(10, 2);
  v_fully_paid BOOLEAN;
  v_entry TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can record fine payments.';
  END IF;
  IF trim(COALESCE(p_notes, '')) = '' THEN
    RAISE EXCEPTION 'A reason or receipt note is required.';
  END IF;
  IF p_payment_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  SELECT * INTO v_fine FROM public.fines WHERE id = p_fine_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fine % not found.', p_fine_id;
  END IF;
  IF v_fine.status <> 'Unpaid' THEN
    RAISE EXCEPTION 'Fine is already %.', v_fine.status;
  END IF;

  v_remaining := v_fine.amount - v_fine.paid_amount;
  IF p_payment_amount > v_remaining + 0.001 THEN
    RAISE EXCEPTION 'Payment exceeds remaining balance (%).', v_remaining;
  END IF;

  v_next_paid := LEAST(v_fine.amount, round(v_fine.paid_amount + p_payment_amount, 2));
  v_fully_paid := v_next_paid >= (v_fine.amount - 0.001);
  v_entry := format('[%s] Bhugtan %s %s: %s', CURRENT_DATE, v_fine.currency, round(p_payment_amount, 2), trim(p_notes));

  UPDATE public.fines
  SET
    paid_amount = v_next_paid,
    status = CASE WHEN v_fully_paid THEN 'Paid'::public.fine_status ELSE 'Unpaid'::public.fine_status END,
    settled_at = CASE WHEN v_fully_paid THEN now() ELSE NULL END,
    settled_by = CASE WHEN v_fully_paid THEN auth.uid() ELSE NULL END,
    notes = CASE WHEN notes = '' THEN v_entry ELSE notes || E'\n' || v_entry END
  WHERE id = p_fine_id
  RETURNING * INTO v_fine;

  RETURN v_fine;
END;
$$;

CREATE OR REPLACE FUNCTION public.waive_fine(
  p_fine_id UUID,
  p_notes TEXT
)
RETURNS public.fines
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_fine public.fines;
  v_entry TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can waive fines.';
  END IF;
  IF trim(COALESCE(p_notes, '')) = '' THEN
    RAISE EXCEPTION 'A mandatory reason note is required to waive a fine.';
  END IF;

  SELECT * INTO v_fine FROM public.fines WHERE id = p_fine_id FOR UPDATE;
  IF NOT FOUND OR v_fine.status <> 'Unpaid' THEN
    RAISE EXCEPTION 'Unpaid fine % not found.', p_fine_id;
  END IF;

  v_entry := format('[%s] Maaf: %s', CURRENT_DATE, trim(p_notes));
  UPDATE public.fines
  SET
    status = 'Waived',
    settled_at = now(),
    settled_by = auth.uid(),
    notes = CASE WHEN notes = '' THEN v_entry ELSE notes || E'\n' || v_entry END
  WHERE id = p_fine_id
  RETURNING * INTO v_fine;

  RETURN v_fine;
END;
$$;

-- 12. Daily Overdue Scan, Fine Accrual & Hold Expiry Cron RPC
CREATE OR REPLACE FUNCTION public.process_overdue_loans(
  p_scan_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_settings public.library_settings;
  v_loan RECORD;
  v_res RECORD;
  v_next_hold public.reservations;
  v_days_overdue INTEGER;
  v_billable_days INTEGER;
  v_cap NUMERIC(10, 2);
  v_amount NUMERIC(10, 2);
  v_overdue_count INTEGER := 0;
  v_fines_upserted INTEGER := 0;
  v_expired_holds INTEGER := 0;
  v_notifications JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT private.is_admin() THEN
    RAISE EXCEPTION 'Only service role or admins can invoke process_overdue_loans.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;

  FOR v_res IN
    SELECT r.*, b.title AS book_title
    FROM public.reservations r
    JOIN public.books b ON b.id = r.book_id
    WHERE r.status = 'ReadyForPickup' AND r.expires_at IS NOT NULL AND r.expires_at <= now()
    FOR UPDATE OF r
  LOOP
    UPDATE public.reservations SET status = 'Expired' WHERE id = v_res.id;
    v_expired_holds := v_expired_holds + 1;

    IF v_res.assigned_copy_id IS NOT NULL THEN
      SELECT * INTO v_next_hold
      FROM public.reservations
      WHERE book_id = v_res.book_id AND status = 'Queued'
      ORDER BY requested_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1;

      IF FOUND THEN
        UPDATE public.reservations
        SET
          status = 'ReadyForPickup',
          assigned_copy_id = v_res.assigned_copy_id,
          expires_at = now() + make_interval(hours => v_settings.hold_expiry_hours)
        WHERE id = v_next_hold.id;

        INSERT INTO public.notifications (member_id, type, title, message)
        VALUES (
          v_next_hold.member_id,
          'hold_ready',
          'Aarakshit Pustak Taiyar Hai',
          format('"%s" %s ghante ke liye sangrah ke liye taiyar hai.', v_res.book_title, v_settings.hold_expiry_hours)
        );
      ELSE
        UPDATE public.copies SET status = 'Available' WHERE id = v_res.assigned_copy_id AND status = 'Reserved';
      END IF;
    END IF;
  END LOOP;

  FOR v_loan IN
    SELECT
      l.*,
      b.title AS book_title,
      b.replacement_cost,
      c.copy_code,
      m.email AS member_email,
      m.full_name AS member_name,
      m.notify_email
    FROM public.loans l
    JOIN public.books b ON b.id = l.book_id
    JOIN public.copies c ON c.id = l.copy_id
    JOIN public.members m ON m.id = l.member_id
    WHERE l.status IN ('Active', 'Overdue')
    FOR UPDATE OF l
  LOOP
    IF v_loan.due_date < p_scan_date THEN
      IF v_loan.status = 'Active' THEN
        UPDATE public.loans SET status = 'Overdue' WHERE id = v_loan.id;
        v_overdue_count := v_overdue_count + 1;
      END IF;

      v_days_overdue := p_scan_date - v_loan.due_date;
      v_billable_days := GREATEST(0, v_days_overdue - v_settings.grace_period_days);
      v_cap := CASE
        WHEN v_loan.replacement_cost IS NOT NULL THEN LEAST(v_settings.max_fine_cap, v_loan.replacement_cost)
        ELSE v_settings.max_fine_cap
      END;
      v_amount := LEAST(round(v_billable_days * v_settings.daily_fine_rate, 2), v_cap);

      IF v_amount > 0 THEN
        INSERT INTO public.fines (loan_id, member_id, amount, currency, status, notes)
        VALUES (
          v_loan.id,
          v_loan.member_id,
          v_amount,
          v_settings.currency,
          'Unpaid',
          format('Vilambit shulk (%s din vilamb, wapasi tithi %s)', v_days_overdue, v_loan.due_date)
        )
        ON CONFLICT (loan_id) DO UPDATE
        SET
          amount = GREATEST(public.fines.paid_amount, EXCLUDED.amount),
          assessed_at = now()
        WHERE public.fines.status = 'Unpaid' AND public.fines.amount <> EXCLUDED.amount;

        v_fines_upserted := v_fines_upserted + 1;
      END IF;

      INSERT INTO public.notifications (member_id, type, title, message)
      VALUES (
        v_loan.member_id,
        'overdue',
        'Vilambit Pustak Suchna',
        format('"%s" (%s) %s din vilambit hai. Kul shulk: %s %s.', v_loan.book_title, v_loan.copy_code, v_days_overdue, v_settings.currency, v_amount)
      );

      IF v_loan.notify_email THEN
        v_notifications := v_notifications || jsonb_build_object(
          'type', 'overdue',
          'email', v_loan.member_email,
          'name', v_loan.member_name,
          'book_title', v_loan.book_title,
          'due_date', v_loan.due_date,
          'amount', v_amount,
          'currency', v_settings.currency
        );
      END IF;
    ELSIF v_loan.status = 'Active' AND (v_loan.due_date - p_scan_date) BETWEEN 0 AND v_settings.reminder_days_before_due THEN
      INSERT INTO public.notifications (member_id, type, title, message)
      VALUES (
        v_loan.member_id,
        'upcoming_due',
        'Wapasi Tithi Smaran',
        format('"%s" (%s) ki wapasi tithi %s hai.', v_loan.book_title, v_loan.copy_code, v_loan.due_date)
      );

      IF v_loan.notify_email THEN
        v_notifications := v_notifications || jsonb_build_object(
          'type', 'upcoming_due',
          'email', v_loan.member_email,
          'name', v_loan.member_name,
          'book_title', v_loan.book_title,
          'due_date', v_loan.due_date
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'scan_date', p_scan_date,
    'newly_overdue', v_overdue_count,
    'fines_updated', v_fines_upserted,
    'expired_holds', v_expired_holds,
    'notifications', v_notifications
  );
END;
$$;

-- 13. SQL-Aggregated Operational KPIs RPC
CREATE OR REPLACE FUNCTION public.get_library_kpis()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can view operational KPIs.';
  END IF;

  WITH copy_stats AS (
    SELECT
      COUNT(*) AS total_copies,
      COUNT(*) FILTER (WHERE status = 'Available') AS available_copies,
      COUNT(*) FILTER (WHERE status = 'CheckedOut') AS checked_out_copies,
      COUNT(*) FILTER (WHERE status = 'Reserved') AS reserved_copies,
      COUNT(*) FILTER (WHERE status IN ('Lost', 'Maintenance')) AS maintenance_or_lost_copies
    FROM public.copies
  ),
  loan_stats AS (
    SELECT
      COUNT(*) FILTER (WHERE status IN ('Active', 'Overdue')) AS active_loans,
      COUNT(*) FILTER (WHERE status = 'Overdue') AS overdue_loans,
      COUNT(*) FILTER (WHERE status = 'Pending') AS pending_requests
    FROM public.loans
  ),
  genre_stats AS (
    SELECT g AS genre, COUNT(*) AS cnt
    FROM public.loans l
    JOIN public.books b ON b.id = l.book_id
    CROSS JOIN LATERAL unnest(b.genres) AS g
    WHERE l.status IN ('Active', 'Returned', 'Overdue')
    GROUP BY g
    ORDER BY cnt DESC
    LIMIT 6
  ),
  top_book_stats AS (
    SELECT b.id AS book_id, b.title, COUNT(*) AS loans
    FROM public.loans l
    JOIN public.books b ON b.id = l.book_id
    WHERE l.status IN ('Active', 'Returned', 'Overdue')
    GROUP BY b.id, b.title
    ORDER BY loans DESC
    LIMIT 6
  ),
  monthly_stats AS (
    SELECT
      to_char(COALESCE(checkout_date, created_at::date), 'YYYY-MM') AS month,
      COUNT(*) FILTER (WHERE checkout_date IS NOT NULL) AS checkouts,
      COUNT(*) FILTER (WHERE returned_date IS NOT NULL) AS returns
    FROM public.loans
    WHERE status IN ('Active', 'Returned', 'Overdue')
    GROUP BY 1
    ORDER BY 1 DESC
    LIMIT 6
  )
  SELECT jsonb_build_object(
    'total_titles', (SELECT COUNT(*) FROM public.books),
    'active_titles', (SELECT COUNT(*) FROM public.books WHERE is_archived = FALSE),
    'total_copies', (SELECT total_copies FROM copy_stats),
    'available_copies', (SELECT available_copies FROM copy_stats),
    'checked_out_copies', (SELECT checked_out_copies FROM copy_stats),
    'reserved_copies', (SELECT reserved_copies FROM copy_stats),
    'maintenance_or_lost_copies', (SELECT maintenance_or_lost_copies FROM copy_stats),
    'active_loans', (SELECT active_loans FROM loan_stats),
    'overdue_loans', (SELECT overdue_loans FROM loan_stats),
    'pending_requests', (SELECT pending_requests FROM loan_stats),
    'overdue_rate_percent', (
      SELECT CASE WHEN active_loans > 0 THEN round((overdue_loans::numeric / active_loans) * 100, 1) ELSE 0 END
      FROM loan_stats
    ),
    'active_members', (SELECT COUNT(*) FROM public.members WHERE status = 'Active'),
    'suspended_members', (SELECT COUNT(*) FROM public.members WHERE status = 'Suspended'),
    'unpaid_fine_balance', (SELECT COALESCE(SUM(GREATEST(0, amount - paid_amount)), 0) FROM public.fines WHERE status = 'Unpaid'),
    'collected_fine_total', (SELECT COALESCE(SUM(paid_amount), 0) FROM public.fines),
    'pending_holds', (SELECT COUNT(*) FROM public.reservations WHERE status IN ('Queued', 'ReadyForPickup')),
    'top_genres', COALESCE((SELECT jsonb_agg(jsonb_build_object('genre', genre, 'count', cnt)) FROM genre_stats), '[]'::jsonb),
    'top_books', COALESCE((SELECT jsonb_agg(jsonb_build_object('book_id', book_id, 'title', title, 'loans', loans)) FROM top_book_stats), '[]'::jsonb),
    'monthly_circulation', COALESCE((SELECT jsonb_agg(jsonb_build_object('month', month, 'checkouts', checkouts, 'returns', returns) ORDER BY month ASC) FROM monthly_stats), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- 14. Book Detail Anonymized Metrics RPC
CREATE OR REPLACE FUNCTION public.get_book_detail_metrics(p_book_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'total_copies', COUNT(DISTINCT c.id),
    'available_copies', COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'Available'),
    'checked_out_copies', COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'CheckedOut'),
    'reserved_copies', COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'Reserved'),
    'maintenance_or_lost_copies', COUNT(DISTINCT c.id) FILTER (WHERE c.status IN ('Lost', 'Maintenance')),
    'next_available_date', MIN(l.due_date) FILTER (WHERE l.status IN ('Active', 'Overdue')),
    'waitlist_count', COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('Queued', 'ReadyForPickup')),
    'total_borrow_count', COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('Active', 'Returned', 'Overdue'))
  )
  FROM public.books b
  LEFT JOIN public.copies c ON c.book_id = b.id
  LEFT JOIN public.loans l ON l.book_id = b.id
  LEFT JOIN public.reservations r ON r.book_id = b.id
  WHERE b.id = p_book_id;
$$;

-- Explicit RPC Execute Permissions (least-privilege principle)
REVOKE ALL ON FUNCTION public.search_books(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_books(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, TEXT, INTEGER, INTEGER) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_book_detail_metrics(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_book_detail_metrics(UUID) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.checkout_copy(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.checkout_copy(UUID, UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.return_copy(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.return_copy(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.renew_loan(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_loan(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_borrow_request(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_borrow_request(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_borrow_request(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_borrow_request(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reject_borrow_request(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_borrow_request(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.place_hold(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_hold(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_hold(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_hold(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_fine_payment(UUID, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_fine_payment(UUID, NUMERIC, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.waive_fine(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.waive_fine(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.process_overdue_loans(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_overdue_loans(DATE) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_library_kpis() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_library_kpis() TO authenticated, service_role;
