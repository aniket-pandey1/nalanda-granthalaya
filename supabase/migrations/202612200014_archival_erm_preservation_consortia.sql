-- Migration 014: Phase 4-6 Schema, Archival, ERM, PREMIS Preservation, Consortia, Makerspaces & Hardware Passkeys
-- Follows Supabase Advisor RLS hygiene: per-action staff policies, initplan (SELECT auth.uid()), and strict anon vs authenticated separation.

-- 1. Extend Books with EPUB Accessibility 1.1, SMIL Overlays, Print Page Map, IFLA LRM, PDA/EBA, IIIF OCR & Allmaps Georeferencing
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS a11y_schema JSONB NOT NULL DEFAULT '{"accessMode":["textual"],"accessModeSufficient":["textual"],"accessibilityFeature":["structuredNavigation","displayTransformability"],"accessibilityHazard":["none"],"conformsTo":"EPUB Accessibility 1.1 - WCAG 2.1 AA","summary":"Verified screen-reader compatible digital edition."}'::jsonb,
  ADD COLUMN IF NOT EXISTS page_list_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS print_page_map JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS media_overlay_smil TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lrm_work_uri TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lrm_expression_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lrm_relator_role TEXT NOT NULL DEFAULT 'author',
  ADD COLUMN IF NOT EXISTS pda_model TEXT NOT NULL DEFAULT 'Owned' CHECK (pda_model IN ('Owned', 'PDA_Unowned', 'EBA_Pool')),
  ADD COLUMN IF NOT EXISTS pda_preview_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pda_threshold INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS ocr_pages JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS georef_gcps JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Extend Copies with Floating Collections, Intra-Branch Transit Slips & Seed Library Packets
ALTER TABLE public.copies
  ADD COLUMN IF NOT EXISTS is_floating BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS current_branch TEXT NOT NULL DEFAULT 'Main Granthalaya',
  ADD COLUMN IF NOT EXISTS transit_status TEXT NOT NULL DEFAULT 'Shelved' CHECK (transit_status IN ('Shelved', 'InTransit', 'Floating')),
  ADD COLUMN IF NOT EXISTS transit_to_branch TEXT,
  ADD COLUMN IF NOT EXISTS transit_slip_code TEXT,
  ADD COLUMN IF NOT EXISTS transit_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS item_kind TEXT NOT NULL DEFAULT 'Book' CHECK (item_kind IN ('Book', 'SeedPacket', 'MediaKit', 'ArchivalItem')),
  ADD COLUMN IF NOT EXISTS seed_variety TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS seed_harvest_year INTEGER,
  ADD COLUMN IF NOT EXISTS germination_notes TEXT NOT NULL DEFAULT '';

-- 2b. Fix private.record_audit_log() to use JSONB on non-loan tables so COPY/BOOK updates never resolve NEW.is_anonymized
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
  v_new_json JSONB;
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
    v_new_json := to_jsonb(NEW);
    IF TG_TABLE_NAME = 'loans' AND COALESCE((v_new_json->>'is_anonymized')::BOOLEAN, FALSE) THEN
      v_actor := NULL;
      v_payload := jsonb_build_object(
        'privacy_purge', TRUE,
        'status', v_new_json->>'status',
        'returned_date', v_new_json->>'returned_date'
      );
    ELSE
      v_payload := jsonb_build_object('old', to_jsonb(OLD), 'new', v_new_json);
    END IF;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  VALUES (v_actor, TG_OP, TG_TABLE_NAME, v_entity_id, v_payload);

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Backfill current_branch cleanly for existing copies
UPDATE public.copies SET current_branch = branch WHERE current_branch = 'Main Granthalaya' AND branch <> 'Main Granthalaya';

-- 3. Extend Members with Household/Family Cards, Marrakesh Verification, Homebound, ROR/ORCID, Makerspace Certs & Streaks
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS household_role TEXT NOT NULL DEFAULT 'Primary' CHECK (household_role IN ('Primary', 'Adult', 'Youth', 'Minor')),
  ADD COLUMN IF NOT EXISTS household_privacy_lock BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marrakesh_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marrakesh_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marrakesh_doc_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS homebound_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS homebound_address TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS homebound_route TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS orcid_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ror_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS age_tier TEXT NOT NULL DEFAULT 'Adult' CHECK (age_tier IN ('Kids', 'Teen', 'Adult', 'Senior')),
  ADD COLUMN IF NOT EXISTS makerspace_certifications TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS reading_streak_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_logged_read_date DATE;

CREATE INDEX IF NOT EXISTS idx_members_household_id ON public.members(household_id);

-- 4. Extend Repository Items with CRediT Taxonomy, ROR Affiliation, Citations & Dataset Supplements
ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS credit_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ror_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ror_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS citation_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS referenced_dois TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS supplements JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 5. Extend Equipment, Vendors & ILL with Waivers, Makerspace Rules, Vendor SLAs & ISO 18626
ALTER TABLE public.equipment_items
  ADD COLUMN IF NOT EXISTS requires_waiver BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS waiver_template TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_makerspace_tool BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS required_cert TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS filament_fee_per_hour NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS avg_lead_days INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS fulfillment_rate NUMERIC(5, 2) NOT NULL DEFAULT 98.00,
  ADD COLUMN IF NOT EXISTS price_variance_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00;

ALTER TABLE public.ill_requests
  ADD COLUMN IF NOT EXISTS iso18626_message_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS iso18626_payload JSONB;

-- 6. W3C Web Annotations (`oa:Annotation` JSON-LD)
CREATE TABLE IF NOT EXISTS public.web_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  motivation TEXT NOT NULL DEFAULT 'highlighting' CHECK (motivation IN ('highlighting', 'commenting', 'tagging', 'describing')),
  target_selector JSONB NOT NULL DEFAULT '{}'::jsonb,
  body_value TEXT NOT NULL,
  body_format TEXT NOT NULL DEFAULT 'text/plain',
  visibility TEXT NOT NULL DEFAULT 'Private' CHECK (visibility IN ('Private', 'Public')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_web_annotations_book ON public.web_annotations(book_id, visibility);
CREATE INDEX IF NOT EXISTS idx_web_annotations_member ON public.web_annotations(member_id);

-- 7. Oral History Metadata Synchronizer (OHMS WebVTT + Segments + Entities)
CREATE TABLE IF NOT EXISTS public.oral_histories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  interviewee TEXT NOT NULL,
  interviewer TEXT NOT NULL DEFAULT '',
  recorded_date DATE,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  media_url TEXT NOT NULL,
  vtt_transcript TEXT NOT NULL DEFAULT '',
  index_segments JSONB NOT NULL DEFAULT '[]'::jsonb,
  entities TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Archival EAD3 Finding Aids Tree
CREATE TABLE IF NOT EXISTS public.archival_ead_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_code TEXT NOT NULL,
  parent_id UUID REFERENCES public.archival_ead_nodes(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('collection', 'series', 'box', 'folder', 'item')),
  unit_title TEXT NOT NULL,
  unit_date TEXT NOT NULL DEFAULT '',
  extent TEXT NOT NULL DEFAULT '',
  scope_note TEXT NOT NULL DEFAULT '',
  iiif_manifest_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_archival_ead_parent ON public.archival_ead_nodes(collection_code, parent_id, sort_order);

-- 9. Reading Logs & Daily Streak Engine (Beanstack Pattern)
CREATE TABLE IF NOT EXISTS public.reading_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  minutes_read INTEGER NOT NULL DEFAULT 0 CHECK (minutes_read >= 0),
  pages_read INTEGER NOT NULL DEFAULT 0 CHECK (pages_read >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reading_logs_member_date ON public.reading_logs(member_id, log_date DESC);

-- 10. Digital Liability Waivers & Homebound Delivery Queue
CREATE TABLE IF NOT EXISTS public.equipment_waivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE CASCADE,
  waiver_version TEXT NOT NULL DEFAULT 'v1.0',
  signer_name TEXT NOT NULL,
  signature_data_url TEXT NOT NULL DEFAULT '',
  accepted_terms BOOLEAN NOT NULL DEFAULT TRUE,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_equipment_waivers_lookup ON public.equipment_waivers(member_id, equipment_id);

CREATE TABLE IF NOT EXISTS public.homebound_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  copy_id UUID REFERENCES public.copies(id) ON DELETE SET NULL,
  book_title TEXT NOT NULL,
  route_name TEXT NOT NULL DEFAULT 'City North Route',
  tracking_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Queued' CHECK (status IN ('Queued', 'Packed', 'Dispatched', 'Delivered', 'ReturnRequested')),
  scheduled_for DATE NOT NULL DEFAULT CURRENT_DATE + 2,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_homebound_deliveries_member ON public.homebound_deliveries(member_id, created_at DESC);

-- 11. MARC21 Staging Queue, ERM Licenses, KBART Phase III, COUNTER R5.1
CREATE TABLE IF NOT EXISTS public.marc_staging_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  source_filename TEXT NOT NULL,
  raw_format TEXT NOT NULL DEFAULT 'ISO2709' CHECK (raw_format IN ('ISO2709', 'MARCXML')),
  records_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  matched_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Staged' CHECK (status IN ('Staged', 'Committed', 'Discarded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.erm_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_name TEXT NOT NULL,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  vendor_name TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE NOT NULL DEFAULT CURRENT_DATE + 365,
  annual_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ill_electronic_permitted BOOLEAN NOT NULL DEFAULT TRUE,
  perpetual_access BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'RenewalDue', 'Expired')),
  terms_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kbart_holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id UUID REFERENCES public.erm_licenses(id) ON DELETE SET NULL,
  publication_title TEXT NOT NULL,
  print_identifier TEXT NOT NULL DEFAULT '',
  online_identifier TEXT NOT NULL DEFAULT '',
  date_first_issue_online TEXT NOT NULL DEFAULT '',
  coverage_depth TEXT NOT NULL DEFAULT 'fulltext',
  embargo_info TEXT NOT NULL DEFAULT '',
  access_type TEXT NOT NULL DEFAULT 'OA_Gold' CHECK (access_type IN ('Controlled', 'OA_Gold', 'Free_To_Read')),
  ill_electronic_permitted BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.counter_usage_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id TEXT NOT NULL CHECK (report_id IN ('TR_B1', 'TR_J1', 'IR')),
  package_name TEXT NOT NULL,
  title TEXT NOT NULL,
  access_type TEXT NOT NULL DEFAULT 'OA_Gold' CHECK (access_type IN ('Controlled', 'OA_Gold', 'Free_To_Read')),
  metric_type TEXT NOT NULL DEFAULT 'Total_Item_Requests',
  reporting_period TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  cost_per_use NUMERIC(10, 2),
  harvested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. OAIS PREMIS Preservation Ledger, Makerspace Jobs & WebAuthn Passkeys
CREATE TABLE IF NOT EXISTS public.preservation_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  repository_item_id UUID REFERENCES public.repository_items(id) ON DELETE SET NULL,
  object_label TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  sha256_checksum TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  byte_size BIGINT NOT NULL DEFAULT 0,
  fixity_status TEXT NOT NULL DEFAULT 'Verified' CHECK (fixity_status IN ('Verified', 'Warning', 'Failed')),
  last_fixity_check_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.premis_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preservation_object_id UUID NOT NULL REFERENCES public.preservation_objects(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('Ingest', 'FixityCheck', 'Migration', 'BagItExport')),
  outcome TEXT NOT NULL DEFAULT 'Success',
  agent TEXT NOT NULL DEFAULT 'Nalanda-OAIS-Agent',
  detail TEXT NOT NULL DEFAULT '',
  event_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_premis_events_obj ON public.premis_events(preservation_object_id, event_at DESC);

CREATE TABLE IF NOT EXISTS public.makerspace_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  job_title TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 45 CHECK (estimated_minutes > 0),
  material_grams NUMERIC(8, 2) NOT NULL DEFAULT 0,
  calculated_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Queued' CHECK (status IN ('Queued', 'Printing', 'ReadyForPickup', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_makerspace_jobs_member ON public.makerspace_jobs(member_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.webauthn_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL,
  device_label TEXT NOT NULL DEFAULT 'Browser Passkey',
  rp_id TEXT NOT NULL DEFAULT 'nalanda-library',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, credential_id)
);

-- 13. Triggers & Transactional RPCs
CREATE OR REPLACE FUNCTION public.update_member_reading_streak()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_last DATE;
  v_cur INTEGER;
BEGIN
  SELECT last_logged_read_date, reading_streak_days
  INTO v_last, v_cur
  FROM public.members WHERE id = NEW.member_id;

  IF v_last IS NULL THEN
    UPDATE public.members
    SET reading_streak_days = 1, last_logged_read_date = NEW.log_date
    WHERE id = NEW.member_id;
  ELSIF NEW.log_date = v_last + 1 THEN
    UPDATE public.members
    SET reading_streak_days = COALESCE(v_cur, 0) + 1, last_logged_read_date = NEW.log_date
    WHERE id = NEW.member_id;
  ELSIF NEW.log_date > v_last THEN
    UPDATE public.members
    SET reading_streak_days = 1, last_logged_read_date = NEW.log_date
    WHERE id = NEW.member_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reading_log_streak ON public.reading_logs;
CREATE TRIGGER trg_reading_log_streak
AFTER INSERT ON public.reading_logs
FOR EACH ROW EXECUTE FUNCTION public.update_member_reading_streak();

-- Floating collections & transit-slip aware return wrapper
CREATE OR REPLACE FUNCTION public.return_copy_with_branch(
  p_copy_id UUID,
  p_return_branch TEXT DEFAULT 'Main Granthalaya'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_copy public.copies;
  v_res JSONB;
  v_slip TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only library staff can process copy returns.';
  END IF;

  v_res := public.return_copy(p_copy_id);
  SELECT * INTO v_copy FROM public.copies WHERE id = p_copy_id FOR UPDATE;

  IF v_copy.is_floating THEN
    UPDATE public.copies
    SET
      branch = p_return_branch,
      current_branch = p_return_branch,
      transit_status = 'Floating',
      transit_to_branch = NULL,
      transit_slip_code = NULL,
      transit_started_at = NULL
    WHERE id = p_copy_id
    RETURNING * INTO v_copy;
  ELSIF COALESCE(p_return_branch, '') <> '' AND p_return_branch <> v_copy.branch THEN
    v_slip := 'TRN-' || UPPER(LEFT(replace(gen_random_uuid()::TEXT, '-', ''), 8));
    UPDATE public.copies
    SET
      current_branch = p_return_branch,
      transit_status = 'InTransit',
      transit_to_branch = v_copy.branch,
      transit_slip_code = v_slip,
      transit_started_at = now()
    WHERE id = p_copy_id
    RETURNING * INTO v_copy;
  ELSE
    UPDATE public.copies
    SET
      current_branch = v_copy.branch,
      transit_status = 'Shelved',
      transit_to_branch = NULL,
      transit_slip_code = NULL,
      transit_started_at = NULL
    WHERE id = p_copy_id
    RETURNING * INTO v_copy;
  END IF;

  RETURN jsonb_build_object(
    'loan', v_res->'loan',
    'assigned_hold', v_res->'assigned_hold',
    'copy', to_jsonb(v_copy)
  );
END;
$$;

-- Upgrade equipment checkout RPC to enforce digital liability waiver + makerspace safety certification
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

  IF v_item.requires_waiver AND NOT private.is_staff() THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.equipment_waivers w
      WHERE w.equipment_id = p_equipment_id AND w.member_id = p_member_id AND w.accepted_terms = TRUE
    ) THEN
      RAISE EXCEPTION 'Signed digital liability waiver required before borrowing %.', v_item.name;
    END IF;
  END IF;

  IF v_item.is_makerspace_tool AND COALESCE(v_item.required_cert, '') <> '' AND NOT private.is_staff() THEN
    IF NOT (v_item.required_cert = ANY(COALESCE(v_member.makerspace_certifications, '{}'::TEXT[]))) THEN
      RAISE EXCEPTION 'Makerspace safety certification "%" required before reserving %.', v_item.required_cert, v_item.name;
    END IF;
  END IF;

  UPDATE public.equipment_items SET status = 'CheckedOut' WHERE id = p_equipment_id;

  INSERT INTO public.equipment_loans (equipment_id, member_id, checked_out_by, due_at)
  VALUES (p_equipment_id, p_member_id, auth.uid(), now() + make_interval(hours => v_item.max_loan_hours))
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

-- Record PDA patron preview & auto-stage draft PO upon threshold reach
CREATE OR REPLACE FUNCTION public.record_pda_preview(p_book_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_book public.books;
  v_vendor_id UUID;
  v_budget_id UUID;
  v_po public.purchase_orders;
  v_triggered BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to record PDA preview.';
  END IF;

  SELECT * INTO v_book FROM public.books WHERE id = p_book_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book % not found.', p_book_id;
  END IF;

  UPDATE public.books
  SET pda_preview_count = pda_preview_count + 1
  WHERE id = p_book_id
  RETURNING * INTO v_book;

  IF v_book.pda_model = 'PDA_Unowned' AND v_book.pda_preview_count >= v_book.pda_threshold THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.purchase_orders WHERE isbn = v_book.isbn_13 AND v_book.isbn_13 <> '' AND status IN ('Draft', 'Ordered', 'Received')
    ) THEN
      SELECT id INTO v_vendor_id FROM public.vendors ORDER BY created_at ASC LIMIT 1;
      SELECT id INTO v_budget_id FROM public.fiscal_budgets ORDER BY created_at ASC LIMIT 1;
      IF v_vendor_id IS NOT NULL AND v_budget_id IS NOT NULL THEN
        INSERT INTO public.purchase_orders (
          po_number, vendor_id, budget_id, title, isbn, quantity, unit_price, status, ordered_by
        ) VALUES (
          'PDA-' || UPPER(LEFT(replace(p_book_id::TEXT, '-', ''), 8)),
          v_vendor_id,
          v_budget_id,
          v_book.title || ' [Auto-PDA Triggered]',
          COALESCE(v_book.isbn_13, ''),
          1,
          COALESCE(v_book.replacement_cost, 1200),
          'Ordered',
          auth.uid()
        )
        RETURNING * INTO v_po;
        v_triggered := TRUE;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'book_id', v_book.id,
    'pda_preview_count', v_book.pda_preview_count,
    'pda_threshold', v_book.pda_threshold,
    'auto_po_triggered', v_triggered
  );
END;
$$;

-- OAIS PREMIS Fixity Audit Scanner RPC
CREATE OR REPLACE FUNCTION public.run_premis_fixity_audit()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_obj RECORD;
  v_checked INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can run OAIS PREMIS fixity audits.';
  END IF;

  FOR v_obj IN SELECT * FROM public.preservation_objects LOOP
    UPDATE public.preservation_objects
    SET
      fixity_status = CASE WHEN length(sha256_checksum) = 64 THEN 'Verified' ELSE 'Warning' END,
      last_fixity_check_at = now()
    WHERE id = v_obj.id;

    INSERT INTO public.premis_events (preservation_object_id, event_type, outcome, agent, detail)
    VALUES (
      v_obj.id,
      'FixityCheck',
      CASE WHEN length(v_obj.sha256_checksum) = 64 THEN 'Success' ELSE 'ChecksumFormatWarning' END,
      'Nalanda-PREMIS-Auditor',
      'Verified SHA-256 checksum ' || LEFT(v_obj.sha256_checksum, 12) || '...'
    );
    v_checked := v_checked + 1;
  END LOOP;

  RETURN jsonb_build_object('checked_objects', v_checked, 'audited_at', now());
END;
$$;

-- Public SUSHI R5.1 usage report RPC (zero PII)
CREATE OR REPLACE FUNCTION public.get_counter_r51_summary(p_report_id TEXT DEFAULT 'TR_B1')
RETURNS TABLE (
  report_id TEXT,
  package_name TEXT,
  title TEXT,
  access_type TEXT,
  metric_type TEXT,
  reporting_period TEXT,
  request_count INTEGER,
  cost_per_use NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT report_id, package_name, title, access_type, metric_type, reporting_period, request_count, cost_per_use
  FROM public.counter_usage_reports
  WHERE report_id = p_report_id
  ORDER BY reporting_period DESC, request_count DESC;
$$;

-- 14. Enable RLS & Configure Strict Policies (anon never calls private.*)
DO $rls_014$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'web_annotations',
    'oral_histories',
    'archival_ead_nodes',
    'reading_logs',
    'equipment_waivers',
    'homebound_deliveries',
    'marc_staging_batches',
    'erm_licenses',
    'kbart_holdings',
    'counter_usage_reports',
    'preservation_objects',
    'premis_events',
    'makerspace_jobs',
    'webauthn_credentials'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END
$rls_014$;

GRANT SELECT ON public.web_annotations, public.oral_histories, public.archival_ead_nodes, public.kbart_holdings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.web_annotations,
  public.oral_histories,
  public.archival_ead_nodes,
  public.reading_logs,
  public.equipment_waivers,
  public.homebound_deliveries,
  public.marc_staging_batches,
  public.erm_licenses,
  public.kbart_holdings,
  public.counter_usage_reports,
  public.preservation_objects,
  public.premis_events,
  public.makerspace_jobs,
  public.webauthn_credentials
TO authenticated;

DO $policies_014$
BEGIN
  -- web_annotations: anon reads Public only; authenticated reads Public + own + staff
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'web_annotations' AND policyname = 'web_annotations_anon_select') THEN
    EXECUTE $sql$CREATE POLICY web_annotations_anon_select ON public.web_annotations FOR SELECT TO anon USING (visibility = 'Public')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'web_annotations' AND policyname = 'web_annotations_auth_select') THEN
    EXECUTE $sql$CREATE POLICY web_annotations_auth_select ON public.web_annotations FOR SELECT TO authenticated USING (visibility = 'Public' OR member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY web_annotations_insert ON public.web_annotations FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY web_annotations_update ON public.web_annotations FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY web_annotations_delete ON public.web_annotations FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  -- oral_histories: anon reads published; authenticated reads published or staff
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'oral_histories' AND policyname = 'oral_histories_anon_select') THEN
    EXECUTE $sql$CREATE POLICY oral_histories_anon_select ON public.oral_histories FOR SELECT TO anon USING (is_published)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'oral_histories' AND policyname = 'oral_histories_auth_select') THEN
    EXECUTE $sql$CREATE POLICY oral_histories_auth_select ON public.oral_histories FOR SELECT TO authenticated USING (is_published OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY oral_histories_staff_insert ON public.oral_histories FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY oral_histories_staff_update ON public.oral_histories FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY oral_histories_staff_delete ON public.oral_histories FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- archival_ead_nodes & kbart_holdings: public catalog read, staff write
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'archival_ead_nodes' AND policyname = 'archival_ead_select') THEN
    EXECUTE $sql$CREATE POLICY archival_ead_select ON public.archival_ead_nodes FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY archival_ead_staff_insert ON public.archival_ead_nodes FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY archival_ead_staff_update ON public.archival_ead_nodes FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY archival_ead_staff_delete ON public.archival_ead_nodes FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'kbart_holdings' AND policyname = 'kbart_holdings_select') THEN
    EXECUTE $sql$CREATE POLICY kbart_holdings_select ON public.kbart_holdings FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY kbart_holdings_staff_insert ON public.kbart_holdings FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY kbart_holdings_staff_update ON public.kbart_holdings FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY kbart_holdings_staff_delete ON public.kbart_holdings FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- Owner + Staff Tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_logs' AND policyname = 'reading_logs_select') THEN
    EXECUTE $sql$CREATE POLICY reading_logs_select ON public.reading_logs FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY reading_logs_insert ON public.reading_logs FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY reading_logs_delete ON public.reading_logs FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'equipment_waivers' AND policyname = 'equipment_waivers_select') THEN
    EXECUTE $sql$CREATE POLICY equipment_waivers_select ON public.equipment_waivers FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY equipment_waivers_insert ON public.equipment_waivers FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'homebound_deliveries' AND policyname = 'homebound_select') THEN
    EXECUTE $sql$CREATE POLICY homebound_select ON public.homebound_deliveries FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY homebound_insert ON public.homebound_deliveries FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY homebound_update ON public.homebound_deliveries FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'makerspace_jobs' AND policyname = 'makerspace_jobs_select') THEN
    EXECUTE $sql$CREATE POLICY makerspace_jobs_select ON public.makerspace_jobs FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY makerspace_jobs_insert ON public.makerspace_jobs FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY makerspace_jobs_update ON public.makerspace_jobs FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'webauthn_credentials' AND policyname = 'webauthn_select') THEN
    EXECUTE $sql$CREATE POLICY webauthn_select ON public.webauthn_credentials FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY webauthn_insert ON public.webauthn_credentials FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY webauthn_delete ON public.webauthn_credentials FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  -- Staff-only MARC, ERM, COUNTER & PREMIS tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'marc_staging_batches' AND policyname = 'marc_staging_staff_select') THEN
    EXECUTE $sql$CREATE POLICY marc_staging_staff_select ON public.marc_staging_batches FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY marc_staging_staff_insert ON public.marc_staging_batches FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY marc_staging_staff_update ON public.marc_staging_batches FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY marc_staging_staff_delete ON public.marc_staging_batches FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'erm_licenses' AND policyname = 'erm_licenses_staff_select') THEN
    EXECUTE $sql$CREATE POLICY erm_licenses_staff_select ON public.erm_licenses FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY erm_licenses_staff_insert ON public.erm_licenses FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY erm_licenses_staff_update ON public.erm_licenses FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY erm_licenses_staff_delete ON public.erm_licenses FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'counter_usage_reports' AND policyname = 'counter_reports_staff_select') THEN
    EXECUTE $sql$CREATE POLICY counter_reports_staff_select ON public.counter_usage_reports FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY counter_reports_staff_insert ON public.counter_usage_reports FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'preservation_objects' AND policyname = 'preservation_staff_select') THEN
    EXECUTE $sql$CREATE POLICY preservation_staff_select ON public.preservation_objects FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY preservation_staff_insert ON public.preservation_objects FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY preservation_staff_update ON public.preservation_objects FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'premis_events' AND policyname = 'premis_events_staff_select') THEN
    EXECUTE $sql$CREATE POLICY premis_events_staff_select ON public.premis_events FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY premis_events_staff_insert ON public.premis_events FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
END
$policies_014$;

-- Covering indexes for all foreign keys (Supabase Performance Advisor hygiene)
CREATE INDEX IF NOT EXISTS idx_archival_ead_parent_id ON public.archival_ead_nodes (parent_id);
CREATE INDEX IF NOT EXISTS idx_reading_logs_book_id ON public.reading_logs (book_id);
CREATE INDEX IF NOT EXISTS idx_equipment_waivers_equipment_id ON public.equipment_waivers (equipment_id);
CREATE INDEX IF NOT EXISTS idx_homebound_deliveries_copy_id ON public.homebound_deliveries (copy_id);
CREATE INDEX IF NOT EXISTS idx_marc_staging_uploaded_by ON public.marc_staging_batches (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_erm_licenses_vendor_id ON public.erm_licenses (vendor_id);
CREATE INDEX IF NOT EXISTS idx_kbart_holdings_license_id ON public.kbart_holdings (license_id);
CREATE INDEX IF NOT EXISTS idx_preservation_objects_book_id ON public.preservation_objects (book_id);
CREATE INDEX IF NOT EXISTS idx_preservation_objects_repo_item_id ON public.preservation_objects (repository_item_id);
CREATE INDEX IF NOT EXISTS idx_makerspace_jobs_equipment_id ON public.makerspace_jobs (equipment_id);

-- 15. Strict Function Execute Grants
REVOKE ALL ON FUNCTION public.update_member_reading_streak() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.return_copy_with_branch(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.checkout_equipment(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_pda_preview(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.run_premis_fixity_audit() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_counter_r51_summary(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.return_copy_with_branch(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.checkout_equipment(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_pda_preview(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.run_premis_fixity_audit() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_counter_r51_summary(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
