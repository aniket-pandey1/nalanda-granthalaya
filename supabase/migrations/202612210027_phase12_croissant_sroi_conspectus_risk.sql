-- Migration 027: Phase 12 Croissant 1.1, STM Z39.106, PRISMA 2020, SROI, Conspectus, Risk & Differential Privacy

-- 1. Extend Books, Reservations, Repository Items & Library Settings
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS in_library_use_only BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS in_house_use_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS membership_expires_at DATE;

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS patron_expires_at DATE;

ALTER TABLE public.repository_items
  ADD COLUMN IF NOT EXISTS stm_peer_review_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS un_sdg_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS overlay_endorsements JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.library_settings
  ADD COLUMN IF NOT EXISTS dp_epsilon_budget_total NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
  ADD COLUMN IF NOT EXISTS dp_epsilon_consumed NUMERIC(6, 2) NOT NULL DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS cloned_policies JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. PRISMA 2020 Living Systematic Review Screening Queue
CREATE TABLE IF NOT EXISTS public.prisma_screening_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  candidate_title TEXT NOT NULL,
  source_db TEXT NOT NULL DEFAULT 'OpenAlex',
  abstract_snippet TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'Identification'
    CHECK (stage IN ('Identification', 'Screening', 'Eligibility', 'Included', 'Excluded')),
  exclusion_reason TEXT NOT NULL DEFAULT '',
  screened_by TEXT NOT NULL DEFAULT 'Nalanda Researcher',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prisma_screening_created ON public.prisma_screening_records(created_at DESC);

-- 3. RLG / OCLC Conspectus Collection Strength Matrix (Acquisitions Unit Scoped)
CREATE TABLE IF NOT EXISTS public.collection_conspectus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_division TEXT NOT NULL,
  call_range TEXT NOT NULL DEFAULT '',
  existing_strength INTEGER NOT NULL DEFAULT 3 CHECK (existing_strength BETWEEN 1 AND 5),
  current_intensity INTEGER NOT NULL DEFAULT 3 CHECK (current_intensity BETWEEN 1 AND 5),
  desired_level INTEGER NOT NULL DEFAULT 4 CHECK (desired_level BETWEEN 1 AND 5),
  acq_unit TEXT NOT NULL DEFAULT 'main',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. IFLA Collections Safeguarding Plan (CSP) & Risk Register
CREATE TABLE IF NOT EXISTS public.risk_register_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_or_zone TEXT NOT NULL,
  hazard_type TEXT NOT NULL DEFAULT 'Mold'
    CHECK (hazard_type IN ('Flood', 'Fire', 'Mold', 'Cyber', 'Pests')),
  priority_tier TEXT NOT NULL DEFAULT 'Tier2_High'
    CHECK (priority_tier IN ('Tier1_Immediate', 'Tier2_High', 'Tier3_Monitor')),
  salvage_playbook TEXT NOT NULL DEFAULT '',
  ashrae_threshold_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Mitigated')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Circulation Transaction Email Receipts (Checkout / Renew / Check-In)
CREATE TABLE IF NOT EXISTS public.circulation_email_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL DEFAULT 'Checkout' CHECK (action_type IN ('Checkout', 'Renew', 'CheckIn')),
  book_title TEXT NOT NULL,
  due_date DATE,
  receipt_body TEXT NOT NULL DEFAULT '',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_circ_receipts_member ON public.circulation_email_receipts(member_id, sent_at DESC);

-- 6. Hardened Security-Definer Phase 12 RPCs
CREATE OR REPLACE FUNCTION public.self_renew_ecard()
RETURNS public.members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_member public.members;
  v_unpaid NUMERIC(10, 2) := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required for self-service eCard renewal.';
  END IF;
  SELECT * INTO v_member FROM public.members WHERE id = (SELECT auth.uid()) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member record not found.';
  END IF;
  IF v_member.status IN ('Blocked', 'Suspended') THEN
    RAISE EXCEPTION 'Account status (%) does not permit self-renewal.', v_member.status;
  END IF;
  SELECT COALESCE(SUM(amount - paid_amount), 0) INTO v_unpaid
  FROM public.fines WHERE member_id = v_member.id AND status = 'Unpaid';
  IF v_unpaid > 250 THEN
    RAISE EXCEPTION 'Unpaid fines exceed self-renewal limit.';
  END IF;

  UPDATE public.members
  SET
    membership_expires_at = GREATEST(COALESCE(membership_expires_at, CURRENT_DATE), CURRENT_DATE) + 365,
    virtual_card_code = COALESCE(virtual_card_code, 'NL-VC-' || upper(substr(replace(v_member.id::text, '-', ''), 1, 6))),
    virtual_card_expires_at = CURRENT_DATE + 365,
    updated_at = now()
  WHERE id = v_member.id
  RETURNING * INTO v_member;
  RETURN v_member;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_in_house_book_use(p_book_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_next INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required to record in-house reading room count.';
  END IF;
  UPDATE public.books
  SET in_house_use_count = COALESCE(in_house_use_count, 0) + 1
  WHERE id = p_book_id
  RETURNING in_house_use_count INTO v_next;
  RETURN COALESCE(v_next, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_analytics_dp_budget(p_epsilon NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_settings public.library_settings;
  v_eps NUMERIC(6, 2) := GREATEST(0.10, LEAST(2.00, COALESCE(p_epsilon, 0.50)));
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Staff permission required for differential privacy budget queries.';
  END IF;
  SELECT * INTO v_settings FROM public.library_settings WHERE id = 1 FOR UPDATE;
  IF (v_settings.dp_epsilon_consumed + v_eps) > v_settings.dp_epsilon_budget_total THEN
    RAISE EXCEPTION 'Differential privacy epsilon budget exhausted.';
  END IF;
  UPDATE public.library_settings
  SET dp_epsilon_consumed = ROUND(dp_epsilon_consumed + v_eps, 2), updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_settings;
  RETURN jsonb_build_object(
    'dp_epsilon_consumed', v_settings.dp_epsilon_consumed,
    'dp_epsilon_budget_total', v_settings.dp_epsilon_budget_total
  );
END;
$$;

-- 7. Advisor-Clean RLS Policies
ALTER TABLE public.prisma_screening_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_conspectus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_register_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circulation_email_receipts ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.prisma_screening_records, public.collection_conspectus TO anon;
GRANT SELECT, INSERT, UPDATE ON
  public.prisma_screening_records,
  public.collection_conspectus,
  public.risk_register_entries,
  public.circulation_email_receipts
TO authenticated;

DO $policies_027$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'prisma_screening_records' AND policyname = 'prisma_anon_select') THEN
    EXECUTE $sql$CREATE POLICY prisma_anon_select ON public.prisma_screening_records FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY prisma_auth_select ON public.prisma_screening_records FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY prisma_auth_insert ON public.prisma_screening_records FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL)$sql$;
    EXECUTE $sql$CREATE POLICY prisma_staff_upd ON public.prisma_screening_records FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'collection_conspectus' AND policyname = 'conspectus_anon_select') THEN
    EXECUTE $sql$CREATE POLICY conspectus_anon_select ON public.collection_conspectus FOR SELECT TO anon USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY conspectus_auth_select ON public.collection_conspectus FOR SELECT TO authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY conspectus_staff_ins ON public.collection_conspectus FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY conspectus_staff_upd ON public.collection_conspectus FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'risk_register_entries' AND policyname = 'risk_staff_select') THEN
    EXECUTE $sql$CREATE POLICY risk_staff_select ON public.risk_register_entries FOR SELECT TO authenticated USING (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY risk_staff_ins ON public.risk_register_entries FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY risk_staff_upd ON public.risk_register_entries FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'circulation_email_receipts' AND policyname = 'receipts_owner_or_staff_select') THEN
    EXECUTE $sql$CREATE POLICY receipts_owner_or_staff_select ON public.circulation_email_receipts FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY receipts_staff_insert ON public.circulation_email_receipts FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;
END
$policies_027$;

REVOKE ALL ON FUNCTION public.self_renew_ecard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.self_renew_ecard() TO authenticated;

REVOKE ALL ON FUNCTION public.record_in_house_book_use(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_in_house_book_use(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.consume_analytics_dp_budget(NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_analytics_dp_budget(NUMERIC) TO authenticated;

NOTIFY pgrst, 'reload schema';