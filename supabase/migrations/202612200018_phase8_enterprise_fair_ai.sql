-- Migration 018: Phase 8 Capabilities — Holiday Closure Calendars, Batch Copy Editing,
-- Equipment Maintenance / Book Club Kits / Museum Passes, 1-on-1 Librarian Appointments,
-- Notice Templates, Acquisitions EDIFACT Claims, Embargo Access Requests,
-- PRONOM Format Risk Assessment, Software Heritage SWHID & NISO TRACE AI Provenance Telemetry.

-- 1. Extend Equipment Items with BookClubKit / MuseumPass kinds, kit contents & maintenance schedules
ALTER TABLE public.equipment_items
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'Hardware'
    CHECK (kind IN ('Hardware', 'BookClubKit', 'MuseumPass', 'Makerspace')),
  ADD COLUMN IF NOT EXISTS kit_contents TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS next_maintenance_due DATE;

-- 2. Extend Repository Items with Software Heritage Persistent Identifier (SWHID)
ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS swhid TEXT NOT NULL DEFAULT '';

-- 3. Extend Preservation Objects with PRONOM Registry PUIDs, Obsolescence Risk & Normalization Targets
ALTER TABLE public.preservation_objects
  ADD COLUMN IF NOT EXISTS pronom_puid TEXT NOT NULL DEFAULT 'fmt/unknown',
  ADD COLUMN IF NOT EXISTS format_risk TEXT NOT NULL DEFAULT 'Low'
    CHECK (format_risk IN ('Low', 'Watch', 'At-Risk')),
  ADD COLUMN IF NOT EXISTS normalization_target TEXT NOT NULL DEFAULT '';

-- 4. Holiday & Service-Point Closure Calendar (FOLIO Calendar / Koha Calendar)
CREATE TABLE IF NOT EXISTS public.library_holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date DATE NOT NULL,
  title TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'All',
  is_recurring_yearly BOOLEAN NOT NULL DEFAULT FALSE,
  closed_weekday INTEGER CHECK (closed_weekday IS NULL OR (closed_weekday >= 0 AND closed_weekday <= 6)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Equipment & Library-of-Things Preventative Maintenance Logs
CREATE TABLE IF NOT EXISTS public.equipment_maintenance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE CASCADE,
  performed_by TEXT NOT NULL DEFAULT 'Lab Technician',
  action_type TEXT NOT NULL DEFAULT 'Calibration'
    CHECK (action_type IN ('Calibration', 'Repair', 'Cleaning', 'SafetyCheck')),
  notes TEXT NOT NULL DEFAULT '',
  next_due_date DATE,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_equip_maint_equipment_id
  ON public.equipment_maintenance_logs(equipment_id, performed_at DESC);

-- 6. 1-on-1 Reference Consultation & Tech-Help Appointments (LibCal / Evergreen Booking)
CREATE TABLE IF NOT EXISTS public.librarian_appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Patron',
  librarian_name TEXT NOT NULL DEFAULT 'Reference Desk Staff',
  topic TEXT NOT NULL,
  appointment_date DATE NOT NULL,
  slot_time TEXT NOT NULL DEFAULT '11:00',
  status TEXT NOT NULL DEFAULT 'Scheduled'
    CHECK (status IN ('Scheduled', 'Completed', 'Cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_librarian_appointments_member_id
  ON public.librarian_appointments(member_id, appointment_date DESC);

-- 7. Patron Notice Templates (FOLIO Mustache Tokens)
CREATE TABLE IF NOT EXISTS public.notice_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT UNIQUE NOT NULL,
  subject_template TEXT NOT NULL,
  body_template TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'Email'
    CHECK (channel IN ('Email', 'SMS', 'InApp')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Acquisitions Overdue PO / Serial Claim & EDIFACT Ledger (FOLIO Orders)
CREATE TABLE IF NOT EXISTS public.acquisition_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('PurchaseOrder', 'SerialIssue')),
  target_id UUID NOT NULL,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  claim_number TEXT NOT NULL,
  edifact_message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Sent' CHECK (status IN ('Sent', 'Acknowledged', 'Resolved')),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_acquisition_claims_vendor_id
  ON public.acquisition_claims(vendor_id, claimed_at DESC);

-- 9. Embargo & Restricted File Access Workflow (InvenioRDM / DSpace Request-a-Copy)
CREATE TABLE IF NOT EXISTS public.repository_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repository_item_id UUID NOT NULL REFERENCES public.repository_items(id) ON DELETE CASCADE,
  requester_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  requester_name TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  justification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Declined')),
  reviewer_notes TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_repo_access_req_item_id
  ON public.repository_access_requests(repository_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_repo_access_req_requester_id
  ON public.repository_access_requests(requester_id);

-- 10. NISO TRACE & Code4Lib Crawler Defense AI Provenance Telemetry
CREATE TABLE IF NOT EXISTS public.ai_provenance_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL
    CHECK (event_type IN ('Retrieved', 'Grounded', 'Cited', 'Engaged', 'CrawlerBlocked')),
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  repository_item_id UUID REFERENCES public.repository_items(id) ON DELETE SET NULL,
  query_topic TEXT NOT NULL DEFAULT '',
  verification_grade TEXT NOT NULL DEFAULT 'Verified',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_telemetry_book_id
  ON public.ai_provenance_telemetry(book_id);
CREATE INDEX IF NOT EXISTS idx_ai_telemetry_repo_id
  ON public.ai_provenance_telemetry(repository_item_id);

-- 11. Koha / Evergreen Style Atomic Batch Copy Modification RPC
CREATE OR REPLACE FUNCTION public.batch_update_copies(
  p_copy_ids UUID[],
  p_branch TEXT DEFAULT NULL,
  p_shelf_location TEXT DEFAULT NULL,
  p_status public.copy_status DEFAULT NULL,
  p_is_floating BOOLEAN DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_updated INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only librarians or admins can perform batch copy modifications.';
  END IF;

  IF p_copy_ids IS NULL OR array_length(p_copy_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.copies
  SET
    branch = COALESCE(NULLIF(TRIM(p_branch), ''), branch),
    current_branch = COALESCE(NULLIF(TRIM(p_branch), ''), current_branch),
    shelf_location = COALESCE(NULLIF(TRIM(p_shelf_location), ''), shelf_location),
    status = COALESCE(p_status, status),
    is_floating = COALESCE(p_is_floating, is_floating)
  WHERE id = ANY(p_copy_ids);

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

-- 12. Strict Row-Level Security & Advisor-Clean Policies (Split anon vs authenticated)
ALTER TABLE public.library_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_maintenance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.librarian_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acquisition_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repository_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_provenance_telemetry ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.library_holidays, public.ai_provenance_telemetry TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.library_holidays,
  public.equipment_maintenance_logs,
  public.librarian_appointments,
  public.notice_templates,
  public.acquisition_claims,
  public.repository_access_requests,
  public.ai_provenance_telemetry
TO authenticated;

DO $policies_018$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_holidays' AND policyname = 'library_holidays_anon_select') THEN
    EXECUTE $sql$CREATE POLICY library_holidays_anon_select ON public.library_holidays FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY library_holidays_auth_select ON public.library_holidays FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY library_holidays_staff_insert ON public.library_holidays FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY library_holidays_staff_update ON public.library_holidays FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY library_holidays_staff_delete ON public.library_holidays FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'equipment_maintenance_logs' AND policyname = 'equip_maint_auth_select') THEN
    EXECUTE $sql$CREATE POLICY equip_maint_auth_select ON public.equipment_maintenance_logs FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY equip_maint_staff_insert ON public.equipment_maintenance_logs FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equip_maint_staff_update ON public.equipment_maintenance_logs FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'librarian_appointments' AND policyname = 'librarian_appointments_select') THEN
    EXECUTE $sql$CREATE POLICY librarian_appointments_select ON public.librarian_appointments FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY librarian_appointments_insert ON public.librarian_appointments FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY librarian_appointments_update ON public.librarian_appointments FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notice_templates' AND policyname = 'notice_templates_staff_select') THEN
    EXECUTE $sql$CREATE POLICY notice_templates_staff_select ON public.notice_templates FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY notice_templates_staff_insert ON public.notice_templates FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY notice_templates_staff_update ON public.notice_templates FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'acquisition_claims' AND policyname = 'acq_claims_staff_select') THEN
    EXECUTE $sql$CREATE POLICY acq_claims_staff_select ON public.acquisition_claims FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY acq_claims_staff_insert ON public.acquisition_claims FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY acq_claims_staff_update ON public.acquisition_claims FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'repository_access_requests' AND policyname = 'repo_access_req_select') THEN
    EXECUTE $sql$CREATE POLICY repo_access_req_select ON public.repository_access_requests FOR SELECT TO authenticated USING (requester_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY repo_access_req_insert ON public.repository_access_requests FOR INSERT TO authenticated WITH CHECK (requester_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY repo_access_req_update ON public.repository_access_requests FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_provenance_telemetry' AND policyname = 'ai_telemetry_anon_select') THEN
    EXECUTE $sql$CREATE POLICY ai_telemetry_anon_select ON public.ai_provenance_telemetry FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY ai_telemetry_auth_select ON public.ai_provenance_telemetry FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY ai_telemetry_auth_insert ON public.ai_provenance_telemetry FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND event_type IN ('Retrieved', 'Grounded', 'Cited', 'Engaged', 'CrawlerBlocked'))$sql$;
  END IF;
END
$policies_018$;

-- 13. Function Execute Permissions
REVOKE ALL ON FUNCTION public.batch_update_copies(UUID[], TEXT, TEXT, public.copy_status, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.batch_update_copies(UUID[], TEXT, TEXT, public.copy_status, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
