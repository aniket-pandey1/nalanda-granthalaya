-- Migration 011: Phase 1 Discovery, FRBR Grouping, Authority Control, Knowledge Graph,
-- StoryGraph Mood/Pace/CW Metadata, Curated Exhibits, Reading Challenges, CDL Locks & Hybrid RRF

-- 1. Rich Discovery, Accessibility, Academic & FRBR Columns on public.books
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS work_group_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mood_tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pace TEXT NOT NULL DEFAULT 'Medium' CHECK (pace IN ('Slow', 'Medium', 'Fast')),
  ADD COLUMN IF NOT EXISTS content_warnings TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS accessibility_features TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS iiif_manifest_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS doi TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS open_alex_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS exam_tracks TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reading_level TEXT NOT NULL DEFAULT 'General' CHECK (reading_level IN ('School', 'UG', 'PG', 'Research', 'General')),
  ADD COLUMN IF NOT EXISTS is_cdl_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS translit_search TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_books_work_group_id
  ON public.books (work_group_id)
  WHERE work_group_id <> '';

CREATE INDEX IF NOT EXISTS idx_books_mood_tags_gin ON public.books USING gin (mood_tags);
CREATE INDEX IF NOT EXISTS idx_books_exam_tracks_gin ON public.books USING gin (exam_tracks);

-- 2. Extend book_reviews with StoryGraph-style review signals
ALTER TABLE public.book_reviews
  ADD COLUMN IF NOT EXISTS mood_tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pace TEXT NOT NULL DEFAULT 'Medium' CHECK (pace IN ('Slow', 'Medium', 'Fast')),
  ADD COLUMN IF NOT EXISTS content_warning TEXT NOT NULL DEFAULT '';

-- 3. Authority Control & Synonym Redirections
CREATE TABLE IF NOT EXISTS public.authority_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  term_type TEXT NOT NULL DEFAULT 'Subject' CHECK (term_type IN ('Author', 'Subject', 'Title')),
  variant_term TEXT NOT NULL CHECK (char_length(trim(variant_term)) BETWEEN 1 AND 200),
  authorized_term TEXT NOT NULL CHECK (char_length(trim(authorized_term)) BETWEEN 1 AND 200),
  see_also TEXT[] NOT NULL DEFAULT '{}',
  wikidata_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_authority_variant_type
  ON public.authority_terms (lower(variant_term), term_type);

-- 4. Catalog Knowledge Graph Relations (KG-RAG & Topic Exploration)
CREATE TABLE IF NOT EXISTS public.book_relations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  target_book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('prerequisite', 'sequel', 'cites', 'thematic_companion', 'translation_of')),
  weight NUMERIC(4, 2) NOT NULL DEFAULT 1.0 CHECK (weight > 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_distinct_book_relation CHECK (source_book_id <> target_book_id),
  CONSTRAINT uniq_book_relation UNIQUE (source_book_id, target_book_id, relation_type)
);

CREATE INDEX IF NOT EXISTS idx_book_relations_source ON public.book_relations (source_book_id);
CREATE INDEX IF NOT EXISTS idx_book_relations_target ON public.book_relations (target_book_id);

-- 5. Curated Thematic Exhibits & Staff Collections (Spotlight / BiblioCommons style)
CREATE TABLE IF NOT EXISTS public.library_exhibits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  subtitle TEXT NOT NULL DEFAULT '',
  curator_name TEXT NOT NULL DEFAULT 'Nalanda Editorial Desk',
  description TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#0d3b2b',
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_library_exhibits_created_by ON public.library_exhibits (created_by);

CREATE TABLE IF NOT EXISTS public.exhibit_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exhibit_id UUID NOT NULL REFERENCES public.library_exhibits(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  curator_note TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_exhibit_book UNIQUE (exhibit_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_exhibit_items_exhibit_id ON public.exhibit_items (exhibit_id, display_order);
CREATE INDEX IF NOT EXISTS idx_exhibit_items_book_id ON public.exhibit_items (book_id);

-- 6. Community Reading Challenges & Prompt Bingo
CREATE TABLE IF NOT EXISTS public.reading_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  year INTEGER NOT NULL DEFAULT 2026,
  prompts JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reading_challenges_created_by ON public.reading_challenges (created_by);

CREATE TABLE IF NOT EXISTS public.challenge_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.reading_challenges(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  prompt_id TEXT NOT NULL,
  book_id UUID REFERENCES public.books(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_member_challenge_prompt UNIQUE (challenge_id, member_id, prompt_id)
);

ALTER TABLE public.challenge_entries
  ALTER COLUMN book_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_challenge_entries_challenge ON public.challenge_entries (challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_entries_member ON public.challenge_entries (member_id);
CREATE INDEX IF NOT EXISTS idx_challenge_entries_book ON public.challenge_entries (book_id);

-- 7. Strict Controlled Digital Lending (CDL) Seat Locks
CREATE TABLE IF NOT EXISTS public.cdl_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Returned', 'Expired')),
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  returned_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_cdl_loans_book_active ON public.cdl_loans (book_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_cdl_loans_member ON public.cdl_loans (member_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_cdl_member_book
  ON public.cdl_loans (book_id, member_id)
  WHERE status = 'Active';

CREATE OR REPLACE FUNCTION public.acquire_cdl_seat(p_book_id UUID)
RETURNS public.cdl_loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_member public.members;
  v_book public.books;
  v_existing public.cdl_loans;
  v_total_owned INTEGER;
  v_physical_out INTEGER;
  v_cdl_out INTEGER;
  v_seats_available INTEGER;
  v_loan public.cdl_loans;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required for Controlled Digital Lending checkouts.';
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = v_uid;
  IF NOT FOUND OR v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Active membership required to borrow digital seats.';
  END IF;

  SELECT * INTO v_book FROM public.books WHERE id = p_book_id FOR UPDATE;
  IF NOT FOUND OR v_book.is_archived THEN
    RAISE EXCEPTION 'Book not found or archived.';
  END IF;

  -- Auto-expire stale CDL holds before seat counting
  UPDATE public.cdl_loans
  SET status = 'Expired', returned_at = COALESCE(returned_at, now())
  WHERE book_id = p_book_id
    AND status = 'Active'
    AND expires_at <= now();

  SELECT * INTO v_existing
  FROM public.cdl_loans
  WHERE book_id = p_book_id AND member_id = v_uid AND status = 'Active'
  LIMIT 1;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT COUNT(*) INTO v_total_owned
  FROM public.copies
  WHERE book_id = p_book_id AND status NOT IN ('Lost', 'Maintenance');

  SELECT COUNT(*) INTO v_physical_out
  FROM public.loans
  WHERE book_id = p_book_id AND status IN ('Active', 'Overdue');

  SELECT COUNT(*) INTO v_cdl_out
  FROM public.cdl_loans
  WHERE book_id = p_book_id AND status = 'Active' AND expires_at > now();

  v_seats_available := GREATEST(1, v_total_owned) - v_physical_out - v_cdl_out;
  IF v_seats_available <= 0 THEN
    RAISE EXCEPTION 'All owned-to-loaned digital seats are currently checked out for this title.';
  END IF;

  INSERT INTO public.cdl_loans (book_id, member_id, status, expires_at)
  VALUES (p_book_id, v_uid, 'Active', now() + interval '24 hours')
  RETURNING * INTO v_loan;

  RETURN v_loan;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_cdl_seat(p_book_id UUID)
RETURNS public.cdl_loans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_loan public.cdl_loans;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.cdl_loans
  SET status = 'Returned', returned_at = now()
  WHERE book_id = p_book_id AND member_id = v_uid AND status = 'Active'
  RETURNING * INTO v_loan;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active digital lending seat found.';
  END IF;

  RETURN v_loan;
END;
$$;

-- 8. Hybrid BM25 (ts_rank_cd + pg_trgm + translit) + 384-dim Dense Vector Reciprocal Rank Fusion (RRF)
CREATE OR REPLACE FUNCTION public.match_books_hybrid_rrf(
  p_query TEXT DEFAULT '',
  p_query_embedding TEXT DEFAULT NULL,
  p_branch TEXT DEFAULT 'all',
  p_limit INTEGER DEFAULT 24
)
RETURNS TABLE (
  book_id UUID,
  rrf_score REAL,
  lexical_rank INTEGER,
  semantic_rank INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_query, ''));
  v_tsq TSQUERY;
  v_vec extensions.vector(384);
BEGIN
  IF v_clean <> '' THEN
    v_tsq := websearch_to_tsquery('english', v_clean);
  END IF;

  IF p_query_embedding IS NOT NULL AND trim(p_query_embedding) <> '' THEN
    v_vec := trim(p_query_embedding)::extensions.vector(384);
  END IF;

  RETURN QUERY
  WITH eligible AS (
    SELECT DISTINCT b.id, b.title, b.search_tsv, b.translit_search, b.embedding_384
    FROM public.books b
    LEFT JOIN public.copies c ON c.book_id = b.id
    WHERE b.is_archived = FALSE
      AND (p_branch = 'all' OR COALESCE(c.branch, 'Main Granthalaya') = p_branch)
  ),
  lexical AS (
    SELECT
      e.id,
      ROW_NUMBER() OVER (
        ORDER BY (
          COALESCE(ts_rank_cd(e.search_tsv, v_tsq), 0.0) * 2.5 +
          GREATEST(extensions.similarity(e.title, v_clean), 0.0) +
          CASE WHEN e.translit_search ILIKE '%' || v_clean || '%' THEN 1.2 ELSE 0.0 END
        ) DESC
      )::INTEGER AS l_rank
    FROM eligible e
    WHERE v_clean <> ''
      AND (
        e.search_tsv @@ v_tsq
        OR e.title % v_clean
        OR e.translit_search ILIKE '%' || v_clean || '%'
      )
    LIMIT 60
  ),
  semantic AS (
    SELECT
      e.id,
      ROW_NUMBER() OVER (ORDER BY e.embedding_384 <=> v_vec ASC)::INTEGER AS s_rank
    FROM eligible e
    WHERE v_vec IS NOT NULL AND e.embedding_384 IS NOT NULL
    ORDER BY e.embedding_384 <=> v_vec ASC
    LIMIT 60
  ),
  fused AS (
    SELECT
      COALESCE(l.id, s.id) AS bid,
      (
        COALESCE(1.0 / (60.0 + l.l_rank), 0.0) +
        COALESCE(1.0 / (60.0 + s.s_rank), 0.0)
      )::REAL AS score,
      l.l_rank,
      s.s_rank
    FROM lexical l
    FULL OUTER JOIN semantic s ON l.id = s.id
  )
  SELECT f.bid, f.score, f.l_rank, f.s_rank
  FROM fused f
  ORDER BY f.score DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 60);
END;
$$;

-- 9. Update search_books to support p_branch parameter cleanly without ambiguous overloading
DROP FUNCTION IF EXISTS public.search_books(
  TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, TEXT, INTEGER, INTEGER
);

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
  p_offset INTEGER DEFAULT 0,
  p_branch TEXT DEFAULT 'all'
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
          GREATEST(extensions.similarity(b.title, v_clean_query), 0) +
          CASE WHEN COALESCE(b.translit_search, '') ILIKE '%' || v_clean_query || '%' THEN 1.0 ELSE 0.0 END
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
      AND (p_branch = 'all' OR COALESCE(c.branch, 'Main Granthalaya') = p_branch)
      AND (p_year_min IS NULL OR b.pub_year >= p_year_min)
      AND (p_year_max IS NULL OR b.pub_year <= p_year_max)
      AND (
        v_clean_query = ''
        OR b.search_tsv @@ v_tsquery
        OR b.title % v_clean_query
        OR COALESCE(b.translit_search, '') ILIKE '%' || v_clean_query || '%'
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

-- 10. RLS, Grants & Realtime (Single permissive SELECT policy + explicit staff write policies)
DO $rls_011$
DECLARE
  tname TEXT;
BEGIN
  FOREACH tname IN ARRAY ARRAY[
    'authority_terms',
    'book_relations',
    'library_exhibits',
    'exhibit_items',
    'reading_challenges',
    'challenge_entries',
    'cdl_loans'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tname);
  END LOOP;
END
$rls_011$;

GRANT SELECT ON public.authority_terms, public.book_relations, public.library_exhibits, public.exhibit_items, public.reading_challenges TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.authority_terms, public.book_relations, public.library_exhibits, public.exhibit_items, public.reading_challenges TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenge_entries, public.cdl_loans TO authenticated;

DO $policies_011$
BEGIN
  -- Public catalog read + staff write tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'authority_terms' AND policyname = 'authority_terms_select') THEN
    EXECUTE $sql$CREATE POLICY authority_terms_select ON public.authority_terms FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY authority_terms_staff_insert ON public.authority_terms FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY authority_terms_staff_update ON public.authority_terms FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY authority_terms_staff_delete ON public.authority_terms FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_relations' AND policyname = 'book_relations_select') THEN
    EXECUTE $sql$CREATE POLICY book_relations_select ON public.book_relations FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY book_relations_staff_insert ON public.book_relations FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY book_relations_staff_update ON public.book_relations FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY book_relations_staff_delete ON public.book_relations FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_exhibits' AND policyname = 'library_exhibits_anon_select') THEN
    EXECUTE $sql$CREATE POLICY library_exhibits_anon_select ON public.library_exhibits FOR SELECT TO anon USING (is_published)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_exhibits' AND policyname = 'library_exhibits_auth_select') THEN
    EXECUTE $sql$CREATE POLICY library_exhibits_auth_select ON public.library_exhibits FOR SELECT TO authenticated USING (is_published OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_exhibits' AND policyname = 'library_exhibits_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY library_exhibits_staff_insert ON public.library_exhibits FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY library_exhibits_staff_update ON public.library_exhibits FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY library_exhibits_staff_delete ON public.library_exhibits FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'exhibit_items' AND policyname = 'exhibit_items_select') THEN
    EXECUTE $sql$CREATE POLICY exhibit_items_select ON public.exhibit_items FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY exhibit_items_staff_insert ON public.exhibit_items FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY exhibit_items_staff_update ON public.exhibit_items FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY exhibit_items_staff_delete ON public.exhibit_items FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_challenges' AND policyname = 'reading_challenges_anon_select') THEN
    EXECUTE $sql$CREATE POLICY reading_challenges_anon_select ON public.reading_challenges FOR SELECT TO anon USING (is_active)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_challenges' AND policyname = 'reading_challenges_auth_select') THEN
    EXECUTE $sql$CREATE POLICY reading_challenges_auth_select ON public.reading_challenges FOR SELECT TO authenticated USING (is_active OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reading_challenges' AND policyname = 'reading_challenges_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY reading_challenges_staff_insert ON public.reading_challenges FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY reading_challenges_staff_update ON public.reading_challenges FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY reading_challenges_staff_delete ON public.reading_challenges FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- Owner-scoped member participation tables
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_entries' AND policyname = 'challenge_entries_select') THEN
    EXECUTE $sql$CREATE POLICY challenge_entries_select ON public.challenge_entries FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY challenge_entries_insert ON public.challenge_entries FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()))$sql$;
    EXECUTE $sql$CREATE POLICY challenge_entries_delete ON public.challenge_entries FOR DELETE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cdl_loans' AND policyname = 'cdl_loans_select') THEN
    EXECUTE $sql$CREATE POLICY cdl_loans_select ON public.cdl_loans FOR SELECT TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY cdl_loans_insert ON public.cdl_loans FOR INSERT TO authenticated WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
    EXECUTE $sql$CREATE POLICY cdl_loans_update ON public.cdl_loans FOR UPDATE TO authenticated USING (member_id = (SELECT auth.uid()) OR private.is_staff()) WITH CHECK (member_id = (SELECT auth.uid()) OR private.is_staff())$sql$;
  END IF;
END
$policies_011$;

REVOKE ALL ON FUNCTION public.acquire_cdl_seat(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.release_cdl_seat(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acquire_cdl_seat(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_cdl_seat(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_books_hybrid_rrf(TEXT, TEXT, TEXT, INTEGER) TO anon, authenticated;

-- 11. Seed Phase 1 Enrichment on Starter Catalog (Idempotent)
UPDATE public.books
SET
  mood_tags = CASE
    WHEN id = '11111111-1111-4111-8111-111111111101' THEN ARRAY['Technical', 'Crisp', 'Reference']
    WHEN id = '11111111-1111-4111-8111-111111111102' THEN ARRAY['Deep', 'Analytical', 'Architectural']
    WHEN id = '11111111-1111-4111-8111-111111111103' THEN ARRAY['Inspiring', 'Hopeful', 'Reflective']
    WHEN id = '11111111-1111-4111-8111-111111111104' THEN ARRAY['Lighthearted', 'Nostalgic', 'Witty']
    WHEN id = '11111111-1111-4111-8111-111111111105' THEN ARRAY['Poignant', 'Reflective', 'Emotional']
    WHEN id = '11111111-1111-4111-8111-111111111106' THEN ARRAY['Reflective', 'Panoramic', 'Scholarly']
    WHEN id = '11111111-1111-4111-8111-111111111107' THEN ARRAY['Pragmatic', 'Fast-Paced', 'Strategic']
    WHEN id = '11111111-1111-4111-8111-111111111108' THEN ARRAY['Lyrical', 'Meditative', 'Spiritual']
    ELSE ARRAY['Informative', 'Curated']
  END,
  pace = CASE
    WHEN id IN ('11111111-1111-4111-8111-111111111102', '11111111-1111-4111-8111-111111111106', '11111111-1111-4111-8111-111111111105') THEN 'Slow'
    WHEN id IN ('11111111-1111-4111-8111-111111111103', '11111111-1111-4111-8111-111111111104') THEN 'Fast'
    ELSE 'Medium'
  END,
  content_warnings = CASE
    WHEN id = '11111111-1111-4111-8111-111111111105' THEN ARRAY['Rural poverty & systemic debt', 'Class & caste hardship']
    ELSE '{}'
  END,
  accessibility_features = ARRAY['ScreenReaderReady', 'DyslexiaFriendly', 'TextToSpeech'],
  exam_tracks = CASE
    WHEN id IN ('11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102', '11111111-1111-4111-8111-111111111109', '11111111-1111-4111-8111-111111111110') THEN ARRAY['GATE', 'UG-CS']
    WHEN id IN ('11111111-1111-4111-8111-111111111106', '11111111-1111-4111-8111-111111111107') THEN ARRAY['UPSC', 'PG']
    ELSE ARRAY['General']
  END,
  reading_level = CASE
    WHEN id IN ('11111111-1111-4111-8111-111111111102', '11111111-1111-4111-8111-111111111107') THEN 'PG'
    WHEN id IN ('11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111109') THEN 'UG'
    ELSE 'General'
  END,
  translit_search = CASE
    WHEN id = '11111111-1111-4111-8111-111111111105' THEN 'godan godaan munshi premchand hindi realism'
    WHEN id = '11111111-1111-4111-8111-111111111107' THEN 'arthashastra arthshastra kautilya chanakya statecraft'
    WHEN id = '11111111-1111-4111-8111-111111111108' THEN 'gitanjali geetanjali rabindranath thakur tagore'
    WHEN id = '11111111-1111-4111-8111-111111111103' THEN 'agnipankh apj abdul kalam missile man isro'
    ELSE ''
  END
WHERE array_length(mood_tags, 1) IS NULL OR array_length(mood_tags, 1) = 0;

INSERT INTO public.authority_terms (term_type, variant_term, authorized_term, see_also, wikidata_id)
VALUES
  ('Author', 'Kautilya', 'Chanakya', ARRAY['Vishnugupta', 'Arthashastra'], 'Q9458'),
  ('Author', 'Dhanpat Rai Srivastava', 'Munshi Premchand', ARRAY['Godaan', 'Hindi Realism'], 'Q209311'),
  ('Subject', 'DDIA', 'Distributed Systems', ARRAY['Consensus', 'Replication', 'Databases'], ''),
  ('Subject', 'ISRO & Missile Science', 'Aerospace Engineering', ARRAY['A.P.J. Abdul Kalam', 'Wings of Fire'], ''),
  ('Title', 'Agnipankh', 'Wings of Fire: An Autobiography', ARRAY['A.P.J. Abdul Kalam'], '')
ON CONFLICT DO NOTHING;

INSERT INTO public.book_relations (source_book_id, target_book_id, relation_type, notes)
VALUES
  ('11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102', 'thematic_companion', 'Core engineering systems craft to distributed storage internals'),
  ('11111111-1111-4111-8111-111111111109', '11111111-1111-4111-8111-111111111102', 'prerequisite', 'Algorithmic complexity & trees before distributed storage engines'),
  ('11111111-1111-4111-8111-111111111106', '11111111-1111-4111-8111-111111111107', 'thematic_companion', 'Historical synthesis of Mauryan governance & Arthashastra statecraft'),
  ('11111111-1111-4111-8111-111111111104', '11111111-1111-4111-8111-111111111105', 'thematic_companion', '20th-century Indian social realism & small-town chronicles')
ON CONFLICT DO NOTHING;

INSERT INTO public.library_exhibits (id, slug, title, subtitle, curator_name, description, accent_color)
VALUES
  (
    '66666666-6666-4666-8666-666666666601',
    'indian-space-and-statecraft',
    'India’s Makers: Science, Statecraft & Civic Imagination',
    'Curated by Nalanda Fellows',
    'Arundhati Deshmukh',
    'Explore foundational biographies, classical economic treatises, and modern historical syntheses from the permanent reading room collection.',
    '#0d3b2b'
  ),
  (
    '66666666-6666-4666-8666-666666666602',
    'systems-engineering-canon',
    'Systems Architecture & Distributed Computing Canon',
    'Recommended for GATE, Research & Backend Engineers',
    'Raghavendra Kulkarni',
    'Hand-picked manuals connecting clean API design, data-intensive internals, algorithms, and JavaScript craft.',
    '#1e3a5f'
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.exhibit_items (exhibit_id, book_id, curator_note, display_order)
VALUES
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111103', 'Inspiring narrative of indigenous rocket propulsion in India.', 1),
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111106', 'Sweep across philosophy, science, and cultural continuity.', 2),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111102', 'Gold-standard reference for consensus and replication.', 1),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111101', 'Essential pragmatic patterns for API maintainability.', 2)
ON CONFLICT DO NOTHING;

INSERT INTO public.reading_challenges (id, title, description, year, prompts)
VALUES (
  '77777777-7777-4777-8777-777777777701',
  'Nalanda 2026 Civic Reader Bingo',
  'Complete four curated reading dimensions across Indian heritage, STEM depth, and community translation.',
  2026,
  '[
    {"id": "p1", "label": "Read 1 classic translated or written in an Indian language"},
    {"id": "p2", "label": "Finish 1 STEM / Computer Science architecture monograph"},
    {"id": "p3", "label": "Explore 1 historical or civic statecraft text"},
    {"id": "p4", "label": "Listen to an Audiobook or read 1 annotated digital edition"}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

DO $realtime_011$
DECLARE
  tname TEXT;
BEGIN
  FOREACH tname IN ARRAY ARRAY[
    'library_exhibits',
    'exhibit_items',
    'reading_challenges',
    'challenge_entries',
    'cdl_loans',
    'book_relations'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tname);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END
$realtime_011$;
