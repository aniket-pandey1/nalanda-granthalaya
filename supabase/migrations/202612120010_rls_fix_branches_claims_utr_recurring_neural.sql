-- Migration 010: RLS & Storage Advisor Hardening, Multi-Branch Inventory,
-- Recurring Study Pod Bookings & Maintenance Blocks, Copy Condition Photo Logs & Damage Claims,
-- Patron UPI Reference (UTR) Capture, and 384-dim Dense Neural pgvector Search

-- 1. Fix 3 Multiple Permissive Policies warnings on loans, reservations, fines (E1)
DO $rls_split$
BEGIN
  DROP POLICY IF EXISTS loans_staff_write ON public.loans;
  DROP POLICY IF EXISTS reservations_staff_write ON public.reservations;
  DROP POLICY IF EXISTS fines_staff_write ON public.fines;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'loans' AND policyname = 'loans_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY loans_staff_insert ON public.loans FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'loans' AND policyname = 'loans_staff_update') THEN
    EXECUTE $sql$CREATE POLICY loans_staff_update ON public.loans FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'loans' AND policyname = 'loans_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY loans_staff_delete ON public.loans FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reservations' AND policyname = 'reservations_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY reservations_staff_insert ON public.reservations FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reservations' AND policyname = 'reservations_staff_update') THEN
    EXECUTE $sql$CREATE POLICY reservations_staff_update ON public.reservations FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reservations' AND policyname = 'reservations_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY reservations_staff_delete ON public.reservations FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fines' AND policyname = 'fines_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY fines_staff_insert ON public.fines FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fines' AND policyname = 'fines_staff_update') THEN
    EXECUTE $sql$CREATE POLICY fines_staff_update ON public.fines FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'fines' AND policyname = 'fines_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY fines_staff_delete ON public.fines FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;
END
$rls_split$;

-- 2. Tighten Storage SELECT listing policies while keeping public CDN object URLs active (E1)
-- Also create copy-condition-photos Storage bucket (<= 1 MiB) for inspection & damage logs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'copy-condition-photos',
  'copy-condition-photos',
  TRUE,
  1048576,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $storage_harden$
BEGIN
  DROP POLICY IF EXISTS book_covers_public_read ON storage.objects;
  DROP POLICY IF EXISTS book_files_public_read ON storage.objects;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_covers_staff_select') THEN
    EXECUTE $sql$CREATE POLICY book_covers_staff_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'book-covers' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'book_files_staff_select') THEN
    EXECUTE $sql$CREATE POLICY book_files_staff_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'book-files' AND private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'copy_photos_staff_select') THEN
    EXECUTE $sql$CREATE POLICY copy_photos_staff_select ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'copy-condition-photos' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'copy_photos_staff_upload') THEN
    EXECUTE $sql$CREATE POLICY copy_photos_staff_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'copy-condition-photos' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'copy_photos_staff_update') THEN
    EXECUTE $sql$CREATE POLICY copy_photos_staff_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'copy-condition-photos' AND private.is_staff()) WITH CHECK (bucket_id = 'copy-condition-photos' AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'copy_photos_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY copy_photos_staff_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'copy-condition-photos' AND private.is_staff())$sql$;
  END IF;
END
$storage_harden$;

-- 3. Multi-Branch Support on Copies & Study Spaces (F9)
ALTER TABLE public.copies
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT 'Main Granthalaya';

ALTER TABLE public.study_spaces
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT 'Main Granthalaya';

UPDATE public.copies
SET branch = CASE
  WHEN shelf_location ILIKE '%Digital Collection%' THEN 'Digital Commons'
  WHEN shelf_location ILIKE '%Floor 2%' THEN 'STEM Annex'
  ELSE 'Main Granthalaya'
END
WHERE branch = 'Main Granthalaya';

UPDATE public.study_spaces
SET branch = CASE
  WHEN space_code = 'CARREL-2C' THEN 'Digital Commons'
  WHEN floor = 2 THEN 'STEM Annex'
  ELSE 'Main Granthalaya'
END
WHERE branch = 'Main Granthalaya';

CREATE INDEX IF NOT EXISTS idx_copies_branch ON public.copies (branch);

-- 4. Recurring Study Room Bookings & Staff Maintenance Blackouts (F7)
ALTER TABLE public.space_bookings
  ADD COLUMN IF NOT EXISTS series_id UUID,
  ADD COLUMN IF NOT EXISTS is_maintenance BOOLEAN NOT NULL DEFAULT FALSE;

DO $space_status_check$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT con.conname INTO v_conname
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'space_bookings'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%status%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.space_bookings DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.space_bookings
    ADD CONSTRAINT space_bookings_status_check
    CHECK (status IN ('Confirmed', 'CheckedIn', 'Cancelled', 'Completed', 'Maintenance'));
END
$space_status_check$;

DROP INDEX IF EXISTS public.uniq_active_space_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_space_slot
  ON public.space_bookings (space_id, booking_date, slot)
  WHERE status IN ('Confirmed', 'CheckedIn', 'Maintenance');

CREATE INDEX IF NOT EXISTS idx_space_bookings_series_id
  ON public.space_bookings (series_id)
  WHERE series_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.get_space_slot_availability(
  p_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  space_id UUID,
  slot TEXT,
  status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sb.space_id, sb.slot, sb.status
  FROM public.space_bookings sb
  WHERE sb.booking_date = COALESCE(p_date, CURRENT_DATE)
    AND sb.status IN ('Confirmed', 'CheckedIn', 'Maintenance');
$$;

CREATE OR REPLACE FUNCTION public.book_study_space_series(
  p_space_id UUID,
  p_start_date DATE,
  p_weeks INTEGER DEFAULT 2,
  p_slot TEXT DEFAULT 'Morning',
  p_purpose TEXT DEFAULT ''
)
RETURNS SETOF public.space_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_member public.members;
  v_space public.study_spaces;
  v_series UUID := gen_random_uuid();
  v_w INTEGER;
  v_target_date DATE;
  v_day_count INTEGER;
  v_booking public.space_bookings;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to book recurring study spaces.';
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = v_uid;
  IF NOT FOUND OR v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Your library membership must be Active to book study spaces.';
  END IF;

  SELECT * INTO v_space FROM public.study_spaces WHERE id = p_space_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected study space is unavailable.';
  END IF;

  IF p_weeks < 1 OR p_weeks > 4 THEN
    RAISE EXCEPTION 'Recurring series can span between 1 and 4 weeks.';
  END IF;

  IF p_start_date < CURRENT_DATE OR (p_start_date + ((p_weeks - 1) * 7)) > CURRENT_DATE + 45 THEN
    RAISE EXCEPTION 'Recurring dates must stay within the next 45 days.';
  END IF;

  IF p_slot NOT IN ('Morning', 'Afternoon', 'Evening') THEN
    RAISE EXCEPTION 'Slot must be Morning, Afternoon, or Evening.';
  END IF;

  FOR v_w IN 0..(p_weeks - 1) LOOP
    v_target_date := p_start_date + (v_w * 7);

    SELECT COUNT(*) INTO v_day_count
    FROM public.space_bookings
    WHERE member_id = v_uid
      AND booking_date = v_target_date
      AND status IN ('Confirmed', 'CheckedIn');

    IF v_day_count >= 2 THEN
      RAISE EXCEPTION 'Daily booking limit (2 active slots) reached for %.', v_target_date;
    END IF;

    BEGIN
      INSERT INTO public.space_bookings (space_id, member_id, booking_date, slot, status, purpose, series_id)
      VALUES (
        p_space_id,
        v_uid,
        v_target_date,
        p_slot,
        'Confirmed',
        left(trim(COALESCE(p_purpose, '')), 200),
        CASE WHEN p_weeks > 1 THEN v_series ELSE NULL END
      )
      RETURNING * INTO v_booking;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'Slot conflict on % (%) — no recurring slots were booked.', v_target_date, p_slot;
    END;

    RETURN NEXT v_booking;
  END LOOP;
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.block_study_space_maintenance(
  p_space_id UUID,
  p_booking_date DATE,
  p_slot TEXT,
  p_reason TEXT DEFAULT 'Scheduled maintenance window'
)
RETURNS public.space_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_booking public.space_bookings;
BEGIN
  IF NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only library staff can block study spaces for maintenance.';
  END IF;

  IF p_slot NOT IN ('Morning', 'Afternoon', 'Evening') THEN
    RAISE EXCEPTION 'Slot must be Morning, Afternoon, or Evening.';
  END IF;

  BEGIN
    INSERT INTO public.space_bookings (
      space_id,
      member_id,
      booking_date,
      slot,
      status,
      purpose,
      is_maintenance
    )
    VALUES (
      p_space_id,
      v_uid,
      p_booking_date,
      p_slot,
      'Maintenance',
      left(trim(COALESCE(p_reason, 'Maintenance window')), 200),
      TRUE
    )
    RETURNING * INTO v_booking;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'That slot is already reserved or blocked for maintenance.';
  END;

  RETURN v_booking;
END;
$$;

-- 5. Copy Condition Photo Logs & Damage Claims (F5)
CREATE TABLE IF NOT EXISTS public.copy_condition_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id UUID NOT NULL REFERENCES public.copies(id) ON DELETE CASCADE,
  loan_id UUID REFERENCES public.loans(id) ON DELETE SET NULL,
  recorded_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  recorder_name TEXT NOT NULL DEFAULT 'Staff',
  event_type TEXT NOT NULL DEFAULT 'DamageClaim' CHECK (event_type IN ('Checkout', 'Return', 'Audit', 'DamageClaim')),
  condition public.copy_condition NOT NULL DEFAULT 'Good',
  severity TEXT NOT NULL DEFAULT 'Moderate' CHECK (severity IN ('None', 'Minor', 'Moderate', 'Severe')),
  photo_url TEXT NOT NULL DEFAULT '',
  damage_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (damage_fee >= 0),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_copy_condition_logs_copy_id ON public.copy_condition_logs (copy_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_copy_condition_logs_loan_id ON public.copy_condition_logs (loan_id);
CREATE INDEX IF NOT EXISTS idx_copy_condition_logs_recorded_by ON public.copy_condition_logs (recorded_by);

CREATE OR REPLACE FUNCTION private.sync_condition_log_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.recorded_by IS NOT NULL THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), 'Staff')
    INTO NEW.recorder_name
    FROM public.members
    WHERE id = NEW.recorded_by;
  END IF;
  NEW.recorder_name := COALESCE(NEW.recorder_name, 'Staff');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_copy_condition_logs_sync_meta
  BEFORE INSERT ON public.copy_condition_logs
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_condition_log_metadata();

CREATE OR REPLACE TRIGGER trg_audit_copy_condition_logs
  AFTER INSERT OR UPDATE OR DELETE ON public.copy_condition_logs
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

CREATE OR REPLACE FUNCTION public.record_copy_damage_claim(
  p_copy_id UUID,
  p_loan_id UUID DEFAULT NULL,
  p_event_type TEXT DEFAULT 'DamageClaim',
  p_condition public.copy_condition DEFAULT 'Damaged',
  p_severity TEXT DEFAULT 'Moderate',
  p_damage_fee NUMERIC DEFAULT 0,
  p_photo_url TEXT DEFAULT '',
  p_notes TEXT DEFAULT ''
)
RETURNS public.copy_condition_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_copy public.copies;
  v_loan public.loans;
  v_settings public.library_settings;
  v_log public.copy_condition_logs;
BEGIN
  IF NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only library staff can log copy condition inspections or damage claims.';
  END IF;

  SELECT * INTO v_copy FROM public.copies WHERE id = p_copy_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Copy not found.';
  END IF;

  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1;

  IF p_loan_id IS NOT NULL THEN
    SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id;
  ELSE
    SELECT * INTO v_loan
    FROM public.loans
    WHERE copy_id = p_copy_id
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  UPDATE public.copies
  SET condition = p_condition,
      status = CASE
        WHEN p_condition = 'Damaged' AND status = 'Available' THEN 'Maintenance'
        ELSE status
      END
  WHERE id = p_copy_id;

  INSERT INTO public.copy_condition_logs (
    copy_id,
    loan_id,
    recorded_by,
    event_type,
    condition,
    severity,
    photo_url,
    damage_fee,
    notes
  )
  VALUES (
    p_copy_id,
    v_loan.id,
    v_uid,
    p_event_type,
    p_condition,
    p_severity,
    trim(COALESCE(p_photo_url, '')),
    GREATEST(0, COALESCE(p_damage_fee, 0)),
    left(trim(COALESCE(p_notes, '')), 1000)
  )
  RETURNING * INTO v_log;

  IF COALESCE(p_damage_fee, 0) > 0 AND v_loan.id IS NOT NULL THEN
    INSERT INTO public.fines (loan_id, member_id, amount, currency, status, notes)
    VALUES (
      v_loan.id,
      v_loan.member_id,
      p_damage_fee,
      COALESCE(v_settings.currency, 'INR'),
      'Unpaid',
      concat('Copy damage assessment (', v_copy.copy_code, ', ', p_severity, '): ', trim(COALESCE(p_notes, '')))
    )
    ON CONFLICT (loan_id) DO UPDATE
      SET amount = public.fines.amount + p_damage_fee,
          status = 'Unpaid',
          notes = concat(public.fines.notes, ' | Damage (+', p_damage_fee, '): ', trim(COALESCE(p_notes, '')));

    INSERT INTO public.notifications (member_id, type, title, message)
    VALUES (
      v_loan.member_id,
      'request_update',
      'Copy Condition / Damage Assessment',
      format('A damage fee of %s %s was assessed for copy %s (%s).', COALESCE(v_settings.currency, 'INR'), p_damage_fee, v_copy.copy_code, p_severity)
    );
  END IF;

  RETURN v_log;
END;
$$;

-- 6. Patron UPI Transaction Reference (UTR) Submission (F8)
ALTER TABLE public.fines
  ADD COLUMN IF NOT EXISTS upi_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS upi_submitted_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.submit_fine_upi_reference(
  p_fine_id UUID,
  p_upi_reference TEXT
)
RETURNS public.fines
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean TEXT := upper(trim(COALESCE(p_upi_reference, '')));
  v_fine public.fines;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a UPI payment reference.';
  END IF;

  IF char_length(v_clean) < 6 OR char_length(v_clean) > 40 THEN
    RAISE EXCEPTION 'Enter a valid UPI UTR / transaction reference (6-40 characters).';
  END IF;

  SELECT * INTO v_fine FROM public.fines WHERE id = p_fine_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fine record not found.';
  END IF;

  IF v_fine.member_id <> v_uid AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Access denied: you can only submit references for your own fines.';
  END IF;

  IF v_fine.status <> 'Unpaid' THEN
    RAISE EXCEPTION 'Only Unpaid fines accept UPI reference verification.';
  END IF;

  UPDATE public.fines
  SET upi_reference = v_clean,
      upi_submitted_at = now()
  WHERE id = p_fine_id
  RETURNING * INTO v_fine;

  RETURN v_fine;
END;
$$;

-- 7. Dense 384-dim pgvector Neural Embeddings (`gte-small` via Edge Function) (E3)
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS embedding_384 extensions.vector(384);

CREATE INDEX IF NOT EXISTS idx_books_embedding_384_hnsw
  ON public.books USING hnsw (embedding_384 extensions.vector_cosine_ops);

-- Strip both embedding columns from compact search_books payload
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
      (to_jsonb(b) - 'search_tsv' - 'embedding' - 'embedding_384') AS book_json,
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
        OR array_to_string(b.concept_tags, ' ') ILIKE '%' || v_clean_query || '%'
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

CREATE OR REPLACE FUNCTION public.match_books_neural(
  p_query_embedding TEXT,
  p_limit INTEGER DEFAULT 12
)
RETURNS TABLE (
  book_id UUID,
  semantic_score REAL
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_vec extensions.vector(384);
BEGIN
  v_vec := trim(COALESCE(p_query_embedding, ''))::extensions.vector(384);
  RETURN QUERY
  SELECT
    b.id AS book_id,
    GREATEST(0.0, 1.0 - (b.embedding_384 <=> v_vec))::real AS semantic_score
  FROM public.books b
  WHERE b.is_archived = FALSE
    AND b.embedding_384 IS NOT NULL
  ORDER BY b.embedding_384 <=> v_vec ASC
  LIMIT LEAST(GREATEST(p_limit, 1), 50);
END;
$$;

-- 8. Grants, RLS & Realtime on copy_condition_logs
GRANT SELECT, INSERT, UPDATE, DELETE ON public.copy_condition_logs TO authenticated;

ALTER TABLE public.copy_condition_logs ENABLE ROW LEVEL SECURITY;

DO $policies_010$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copy_condition_logs' AND policyname = 'copy_condition_logs_select') THEN
    EXECUTE $sql$CREATE POLICY copy_condition_logs_select ON public.copy_condition_logs FOR SELECT TO authenticated USING (private.is_staff() OR EXISTS (SELECT 1 FROM public.loans l WHERE l.id = copy_condition_logs.loan_id AND l.member_id = (SELECT auth.uid())))$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copy_condition_logs' AND policyname = 'copy_condition_logs_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY copy_condition_logs_staff_insert ON public.copy_condition_logs FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copy_condition_logs' AND policyname = 'copy_condition_logs_staff_update') THEN
    EXECUTE $sql$CREATE POLICY copy_condition_logs_staff_update ON public.copy_condition_logs FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'copy_condition_logs' AND policyname = 'copy_condition_logs_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY copy_condition_logs_staff_delete ON public.copy_condition_logs FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;
END
$policies_010$;

REVOKE ALL ON FUNCTION public.book_study_space_series(UUID, DATE, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.block_study_space_maintenance(UUID, DATE, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_copy_damage_claim(UUID, UUID, TEXT, public.copy_condition, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_fine_upi_reference(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.book_study_space_series(UUID, DATE, INTEGER, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.block_study_space_maintenance(UUID, DATE, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_copy_damage_claim(UUID, UUID, TEXT, public.copy_condition, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_fine_upi_reference(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_books_neural(TEXT, INTEGER) TO anon, authenticated;

DO $realtime_010$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.copy_condition_logs;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END
$realtime_010$;
