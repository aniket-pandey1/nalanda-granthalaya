-- Migration 006: Normalize DB-driven UI labels, genres, copy shelf labels, and notification text to English

-- 1. Update singleton library branding text to English UI terms (retaining Nalanda & INR currency)
UPDATE public.library_settings
SET
  library_name = 'Nalanda Library',
  library_tagline = 'Open Community Library · GitHub Pages + Supabase PostgreSQL',
  updated_at = now()
WHERE id = 1 AND library_name = 'Nalanda Granthalaya';

-- 2. Normalize starter book genres & edition/synopsis text for English UI filters
UPDATE public.books SET genres = ARRAY['Biography', 'Science'] WHERE id = '11111111-1111-4111-8111-111111111103';
UPDATE public.books SET genres = ARRAY['Fiction', 'Classics'] WHERE id = '11111111-1111-4111-8111-111111111104';
UPDATE public.books
SET
  edition = 'Collected Edition',
  genres = ARRAY['Fiction', 'Classics'],
  tags = ARRAY['hindi', 'novel', 'hori', 'rural-india'],
  synopsis = 'Munshi Premchand''s classic Hindi novel portraying peasant Hori''s resilience, dignity, and rural social realism.'
WHERE id = '11111111-1111-4111-8111-111111111105';
UPDATE public.books SET genres = ARRAY['History', 'Philosophy'], tags = ARRAY['india', 'civilization', 'heritage'] WHERE id = '11111111-1111-4111-8111-111111111106';
UPDATE public.books SET genres = ARRAY['Poetry', 'Philosophy'] WHERE id = '11111111-1111-4111-8111-111111111107';
UPDATE public.books SET genres = ARRAY['Economics', 'Philosophy'] WHERE id = '11111111-1111-4111-8111-111111111108';
UPDATE public.books SET genres = ARRAY['Computer Science', 'Mathematics'] WHERE id = '11111111-1111-4111-8111-111111111109';
UPDATE public.books SET genres = ARRAY['Fiction', 'History'] WHERE id = '11111111-1111-4111-8111-111111111110';
UPDATE public.books SET genres = ARRAY['Philosophy', 'Ethics'] WHERE id = '11111111-1111-4111-8111-111111111111';

-- 3. Normalize starter copy codes, shelf locations, and copy notes to English UI labels
UPDATE public.copies
SET
  copy_code = replace(copy_code, 'PRATI-', 'COPY-'),
  shelf_location = CASE shelf_location
    WHEN 'Manzil 2 · Tantragyan Kaksh · A3' THEN 'Floor 2 · Technology Wing · A3'
    WHEN 'Manzil 2 · Tantragyan Kaksh · B1' THEN 'Floor 2 · Technology Wing · B1'
    WHEN 'Manzil 1 · Jeevani Khand · C4' THEN 'Floor 1 · Biography Wing · C4'
    WHEN 'Manzil 1 · Bharatiya Sahitya · D2' THEN 'Floor 1 · Indian Literature · D2'
    WHEN 'Manzil 1 · Hindi Sahitya · A8' THEN 'Floor 1 · Hindi Literature · A8'
    WHEN 'Manzil 3 · Itihas Vibhag · H2' THEN 'Floor 3 · History Wing · H2'
    WHEN 'Manzil 1 · Kavya Sangrah · C6' THEN 'Floor 1 · Poetry Collection · C6'
    WHEN 'Manzil 3 · Darshan Khand · P1' THEN 'Floor 3 · Philosophy Wing · P1'
    WHEN 'Manzil 2 · Sandarbh Patal · R1' THEN 'Floor 2 · Reference Desk · R1'
    WHEN 'Digital Sangrah · Shravya-04' THEN 'Digital Collection · Audio-04'
    WHEN 'Manzil 3 · Niti Khand · W3' THEN 'Floor 3 · Ethics Wing · W3'
    WHEN 'Digital Sangrah · E-Pustak-12' THEN 'Digital Collection · Ebook-12'
    ELSE shelf_location
  END,
  notes = CASE notes
    WHEN 'Jild marammat chal rahi hai' THEN 'Binding repair in progress'
    WHEN 'Pathan kaksh prati' THEN 'Reading room copy'
    ELSE notes
  END
WHERE copy_code LIKE 'PRATI-%';

-- 4. Update member signup trigger and RPC notifications/notes to English UI strings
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
  v_code := 'MEM-' || upper(substr(replace(NEW.id::text, '-', ''), 1, 6));
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'user_name'), ''),
    split_part(COALESCE(NEW.email, 'reader@nalanda.local'), '@', 1)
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
      'Hold Ready for Pickup',
      format('Copy %s ("%s") is held for pickup until %s.', v_copy.copy_code, v_book_title, to_char(v_next_hold.expires_at, 'YYYY-MM-DD HH24:MI TZ'))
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
    'Borrow Request Approved',
    format('Your borrow request for "%s" (%s) was approved. Due date: %s.', v_book_title, v_copy.copy_code, v_pending.due_date)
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
    'Borrow Request Declined',
    format('Your borrow request for "%s" was declined. %s', v_book_title, COALESCE(p_reason, ''))
  );

  RETURN v_loan;
END;
$$;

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
  v_entry := format('[%s] Payment %s %s: %s', CURRENT_DATE, v_fine.currency, round(p_payment_amount, 2), trim(p_notes));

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

  v_entry := format('[%s] Waived: %s', CURRENT_DATE, trim(p_notes));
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
  IF current_user NOT IN ('postgres', 'supabase_admin')
     AND COALESCE(auth.role(), '') <> 'service_role'
     AND NOT private.is_admin() THEN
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
          'Hold Ready for Pickup',
          format('"%s" is now ready for pickup for %s hours.', v_res.book_title, v_settings.hold_expiry_hours)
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
          format('Overdue fine (%s days late, due %s)', v_days_overdue, v_loan.due_date)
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
        'Overdue Book Notice',
        format('"%s" (%s) is %s days overdue. Accrued fine: %s %s.', v_loan.book_title, v_loan.copy_code, v_days_overdue, v_settings.currency, v_amount)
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
        'Upcoming Due Reminder',
        format('"%s" (%s) is due on %s.', v_loan.book_title, v_loan.copy_code, v_loan.due_date)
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
