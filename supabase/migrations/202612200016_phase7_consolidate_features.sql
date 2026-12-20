-- Migration 016: Phase 7 Research Features — Hold Freeze, Series, Indoor Wayfinding,
-- Local Contexts TK/BC Labels, FAIR Signposting/RO-Crate, COAR Notify, Make Data Count,
-- Subject Research Guides, Virtual Reference Queue, Saved Search Alerts & Web Archive QA.

-- 1. Extend Books with Series Grouping, Local Contexts TK/BC Labels & Memento Link-Rot Guard
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS series_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS series_position INTEGER,
  ADD COLUMN IF NOT EXISTS tk_labels TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS external_link_health TEXT NOT NULL DEFAULT 'Healthy' CHECK (external_link_health IN ('Healthy', 'Redirected', 'Broken', 'Unchecked')),
  ADD COLUMN IF NOT EXISTS memento_url TEXT NOT NULL DEFAULT '';

-- 2. Extend Reservations with Vacation Hold Freeze (#1 Koha/Libby)
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS is_frozen BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS frozen_until DATE;

-- 3. Extend Courses with Term Rollover Archive Flags (#14 Talis Aspire)
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- 4. Extend Archival & Repository Items with TK/BC Labels & Make Data Count / SCHOLIX (#9, #10)
ALTER TABLE public.oral_histories
  ADD COLUMN IF NOT EXISTS tk_labels TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

ALTER TABLE public.archival_ead_nodes
  ADD COLUMN IF NOT EXISTS tk_labels TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS views_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS downloads_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS scholix_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tk_labels TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

-- 5. Subject Research Guides (SubjectsPlus / LibGuides)
CREATE TABLE IF NOT EXISTS public.subject_guides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subject_area TEXT NOT NULL DEFAULT 'General',
  curator_name TEXT NOT NULL DEFAULT 'Reference Desk',
  summary TEXT NOT NULL DEFAULT '',
  featured_book_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  external_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. COAR Notify Linked Data Notifications Inbox/Outbox (DSpace 8 Spec)
CREATE TABLE IF NOT EXISTS public.coar_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'Inbound' CHECK (direction IN ('Inbound', 'Outbound')),
  pattern TEXT NOT NULL DEFAULT 'Offer / Peer Review Action',
  origin_inbox TEXT NOT NULL DEFAULT '',
  target_inbox TEXT NOT NULL DEFAULT '',
  object_uri TEXT NOT NULL DEFAULT '',
  repository_item_id UUID REFERENCES public.repository_items(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Received' CHECK (status IN ('Received', 'Dispatched', 'Accepted', 'Rejected')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coar_notifications_repo_item ON public.coar_notifications(repository_item_id);

-- 7. Ask a Librarian Virtual Reference Desk Queue
CREATE TABLE IF NOT EXISTS public.reference_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  member_name TEXT NOT NULL DEFAULT 'Reader',
  subject TEXT NOT NULL,
  question TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Research Help' CHECK (category IN ('Research Help', 'Directional', 'Technical Access', 'Acquisitions / ILL')),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Answered', 'Closed')),
  auto_triage_note TEXT NOT NULL DEFAULT '',
  suggested_book_ids UUID[] NOT NULL DEFAULT '{}'::UUID[],
  staff_reply TEXT NOT NULL DEFAULT '',
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reference_tickets_member ON public.reference_tickets(member_id, created_at DESC);

-- 8. Patron Saved Search Alerts (SDI)
CREATE TABLE IF NOT EXISTS public.saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  query_text TEXT NOT NULL DEFAULT '',
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  frequency TEXT NOT NULL DEFAULT 'Weekly' CHECK (frequency IN ('Daily', 'Weekly')),
  last_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_saved_searches_member ON public.saved_searches(member_id, created_at DESC);

-- 9. Web Archive WACZ Collaborative QA & Memento Link-Rot Ledger (Browsertrix)
CREATE TABLE IF NOT EXISTS public.web_archive_qa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  memento_url TEXT NOT NULL DEFAULT '',
  wacz_checksum TEXT NOT NULL DEFAULT '',
  qa_grade TEXT NOT NULL DEFAULT 'Excellent' CHECK (qa_grade IN ('Excellent', 'Fair', 'NeedsFix')),
  link_health TEXT NOT NULL DEFAULT 'Healthy' CHECK (link_health IN ('Healthy', 'Redirected', 'Broken')),
  qa_notes TEXT NOT NULL DEFAULT '',
  reviewer_name TEXT NOT NULL DEFAULT 'Digital Archivist',
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Upgrade return_copy() to cleanly skip Vacation-Frozen holds while preserving queue order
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
  WHERE book_id = v_loan.book_id
    AND status = 'Queued'
    AND (is_frozen = FALSE OR (frozen_until IS NOT NULL AND frozen_until <= CURRENT_DATE))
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

-- 11. Hold Freeze / Thaw RPC
CREATE OR REPLACE FUNCTION public.toggle_hold_freeze(
  p_reservation_id UUID,
  p_freeze BOOLEAN,
  p_frozen_until DATE DEFAULT NULL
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

  IF v_res.member_id <> auth.uid() AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'You may only suspend or resume your own holds.';
  END IF;

  IF v_res.status <> 'Queued' THEN
    RAISE EXCEPTION 'Only queued reservations can be frozen or thawed.';
  END IF;

  UPDATE public.reservations
  SET
    is_frozen = p_freeze,
    frozen_until = CASE WHEN p_freeze THEN p_frozen_until ELSE NULL END
  WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

-- 12. Course Reading List Rollover & Snapshot Archival RPC (Talis Aspire)
CREATE OR REPLACE FUNCTION public.rollover_course_reserve(
  p_course_id UUID,
  p_new_term TEXT,
  p_archive_source BOOLEAN DEFAULT TRUE
)
RETURNS public.courses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_src public.courses;
  v_new public.courses;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can roll over course reading lists.';
  END IF;

  SELECT * INTO v_src FROM public.courses WHERE id = p_course_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source course % not found.', p_course_id;
  END IF;

  INSERT INTO public.courses (course_code, course_title, instructor_name, department, term, is_active, is_archived)
  VALUES (v_src.course_code, v_src.course_title, v_src.instructor_name, v_src.department, COALESCE(NULLIF(TRIM(p_new_term), ''), '2027-28 Spring'), TRUE, FALSE)
  RETURNING * INTO v_new;

  INSERT INTO public.course_reserve_items (course_id, book_id, priority, loan_window_hours, notes)
  SELECT v_new.id, book_id, priority, loan_window_hours, notes
  FROM public.course_reserve_items
  WHERE course_id = p_course_id;

  IF p_archive_source THEN
    UPDATE public.courses
    SET is_active = FALSE, is_archived = TRUE, archived_at = now()
    WHERE id = p_course_id;
  END IF;

  RETURN v_new;
END;
$$;

-- 13. Make Data Count Atomic Usage Counter RPC
CREATE OR REPLACE FUNCTION public.increment_repo_mdc_metric(
  p_item_id UUID,
  p_metric TEXT DEFAULT 'views'
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.repository_items
  SET
    views_count = views_count + CASE WHEN p_metric = 'views' THEN 1 ELSE 0 END,
    downloads_count = downloads_count + CASE WHEN p_metric = 'downloads' THEN 1 ELSE 0 END
  WHERE id = p_item_id;
$$;

-- 14. Strict Row-Level Security & Advisor-Clean Policies
ALTER TABLE public.subject_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coar_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reference_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_archive_qa ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.subject_guides, public.coar_notifications, public.web_archive_qa TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.subject_guides,
  public.coar_notifications,
  public.reference_tickets,
  public.saved_searches,
  public.web_archive_qa
TO authenticated;

DO $policies_016$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'subject_guides' AND policyname = 'subject_guides_anon_select') THEN
    EXECUTE $sql$CREATE POLICY subject_guides_anon_select ON public.subject_guides FOR SELECT TO anon USING (is_published)$sql$;
    EXECUTE $sql$CREATE POLICY subject_guides_auth_select ON public.subject_guides FOR SELECT TO authenticated USING (is_published OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY subject_guides_staff_insert ON public.subject_guides FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY subject_guides_staff_update ON public.subject_guides FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY subject_guides_staff_delete ON public.subject_guides FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'coar_notifications' AND policyname = 'coar_notifications_select') THEN
    EXECUTE $sql$CREATE POLICY coar_notifications_select ON public.coar_notifications FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY coar_notifications_staff_insert ON public.coar_notifications FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY coar_notifications_staff_update ON public.coar_notifications FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reference_tickets' AND policyname = 'reference_tickets_select') THEN
    EXECUTE $sql$CREATE POLICY reference_tickets_select ON public.reference_tickets FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY reference_tickets_insert ON public.reference_tickets FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY reference_tickets_update ON public.reference_tickets FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saved_searches' AND policyname = 'saved_searches_select') THEN
    EXECUTE $sql$CREATE POLICY saved_searches_select ON public.saved_searches FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY saved_searches_insert ON public.saved_searches FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY saved_searches_delete ON public.saved_searches FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'web_archive_qa' AND policyname = 'web_archive_qa_select') THEN
    EXECUTE $sql$CREATE POLICY web_archive_qa_select ON public.web_archive_qa FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY web_archive_qa_staff_insert ON public.web_archive_qa FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY web_archive_qa_staff_update ON public.web_archive_qa FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY web_archive_qa_staff_delete ON public.web_archive_qa FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;
END
$policies_016$;

-- 15. Function Execute Permissions
REVOKE ALL ON FUNCTION public.return_copy(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_hold_freeze(UUID, BOOLEAN, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rollover_course_reserve(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.increment_repo_mdc_metric(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.return_copy(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.toggle_hold_freeze(UUID, BOOLEAN, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rollover_course_reserve(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_repo_mdc_metric(UUID, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
