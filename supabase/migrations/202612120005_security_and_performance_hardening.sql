-- Migration 005: Security Hardening (Revoke anon RPC access, Role Guard on Cron RPC) & Covering Indexes for Foreign Keys

-- 1. Defense-in-depth auth.role() guard on process_overdue_loans (blocks anon even if invoked with NULL auth.uid())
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

-- 2. Revoke explicit anon execute grants granted by Supabase default privileges
REVOKE ALL ON FUNCTION public.checkout_copy(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_copy(UUID, UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.return_copy(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_copy(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.renew_loan(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.renew_loan(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_borrow_request(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_borrow_request(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_borrow_request(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_borrow_request(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reject_borrow_request(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_borrow_request(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.place_hold(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_hold(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_hold(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_hold(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_fine_payment(UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_fine_payment(UUID, NUMERIC, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.waive_fine(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.waive_fine(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.process_overdue_loans(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_overdue_loans(DATE) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_library_kpis() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_library_kpis() TO authenticated, service_role;

-- 3. Covering indexes for remaining foreign keys flagged by Supabase advisor
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_fines_settled_by ON public.fines (settled_by);
CREATE INDEX IF NOT EXISTS idx_loans_book_id ON public.loans (book_id);
CREATE INDEX IF NOT EXISTS idx_loans_issued_by ON public.loans (issued_by);
CREATE INDEX IF NOT EXISTS idx_reading_lists_book_id ON public.reading_lists (book_id);