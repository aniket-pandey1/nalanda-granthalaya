-- Migration 009: Study Spaces, Book Clubs & Events, Patron Book Donations,
-- Digital Reader Notes, Stocktake Audits, pgvector Semantic Search & Bilingual/Pagination Polish

-- 1. Install pgvector extension in extensions schema
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- 2. Extend books with semantic search concept tags & 64-dim pgvector embedding
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS concept_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS embedding extensions.vector(64);

-- Deterministic 64-dim semantic + djb2 token projection in Postgres (aligned with frontend/src/domain/semanticSearch.ts)
CREATE OR REPLACE FUNCTION private.compute_book_embedding(p_text TEXT)
RETURNS extensions.vector(64)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_vec DOUBLE PRECISION[] := array_fill(0.0::double precision, ARRAY[64]);
  v_lower TEXT := lower(COALESCE(p_text, ''));
  v_words TEXT[];
  v_word TEXT;
  v_norm DOUBLE PRECISION := 0.0;
  v_hash BIGINT;
  v_bucket INTEGER;
  v_i INTEGER;
  v_ch INTEGER;
  v_clusters CONSTANT TEXT[] := ARRAY[
    'science,scientific,scientist,scientists,research,experiment,laboratory,physics,discovery',
    'space,aerospace,isro,rocket,rocketry,satellite,missile,kalam,drdo,rameswaram,aviation',
    'biography,autobiography,memoir,life,journey,inspiring,inspiration,inspirational,dream,perseverance',
    'india,indian,bharat,hindustan,subcontinent,nation,heritage,civilization,culture',
    'history,historical,independence,freedom,1947,partition,colonial,ancient,empire,past',
    'philosophy,wisdom,ethics,moral,virtue,dharma,neeti,thought,reflection,meditation',
    'politics,governance,statecraft,economics,strategy,administration,policy,kautilya,maurya,king',
    'leadership,management,discipline,success,principles,mentor,character,growth',
    'poetry,poet,verse,poems,lyric,song,devotional,mystic,tagore,nobel,bengali',
    'fiction,novel,novels,tale,tales,narrative,literary,short-stories',
    'classic,classics,timeless,canonical,masterpiece,literature',
    'rural,village,farmer,peasant,poverty,debt,struggle,agrarian,hindi,premchand,hori',
    'small-town,malgudi,nostalgia,humor,humour,everyday,narayan,south-india,comedy',
    'computer,computing,software,programming,code,coding,developer,engineering',
    'java,jvm,object-oriented,patterns,design-patterns,generics,concurrency,bloch',
    'javascript,typescript,web,browser,frontend,dom,async,ecmascript,react',
    'database,databases,data,distributed,systems,consensus,replication,streaming,kleppmann,storage,backend',
    'algorithm,algorithms,data-structures,graph,sorting,dynamic,complexity,math,mathematics,clrs,theory',
    'architecture,scalability,reliability,fault-tolerant,system-design,microservices,cloud',
    'war,conflict,border,punjab,tragedy,humanity,train,division,refugee'
  ];
  v_cluster_terms TEXT[];
BEGIN
  v_words := regexp_split_to_array(regexp_replace(v_lower, '[^[:alnum:]-]+', ' ', 'g'), '\s+');

  FOREACH v_word IN ARRAY v_words LOOP
    IF length(v_word) < 2 THEN
      CONTINUE;
    END IF;

    -- 20 curated conceptual clusters (weighted heavily for strong semantic recall)
    FOR v_i IN 1..20 LOOP
      v_cluster_terms := string_to_array(v_clusters[v_i], ',');
      IF v_word = ANY(v_cluster_terms) THEN
        v_vec[v_i] := v_vec[v_i] + 2.5;
      END IF;
    END LOOP;

    -- 44 deterministic ASCII djb2 lexical hash buckets (indices 21..64)
    v_hash := 5381;
    FOR v_i IN 1..LEAST(length(v_word), 32) LOOP
      v_ch := ascii(substr(v_word, v_i, 1));
      v_hash := ((v_hash * 33) + v_ch) % 2147483647;
    END LOOP;
    v_bucket := 21 + (v_hash % 44)::integer;
    v_vec[v_bucket] := v_vec[v_bucket] + 1.0;
  END LOOP;

  FOR v_i IN 1..64 LOOP
    v_norm := v_norm + (v_vec[v_i] * v_vec[v_i]);
  END LOOP;

  IF v_norm > 0 THEN
    v_norm := sqrt(v_norm);
    FOR v_i IN 1..64 LOOP
      v_vec[v_i] := round((v_vec[v_i] / v_norm)::numeric, 6)::double precision;
    END LOOP;
  END IF;

  RETURN ('[' || array_to_string(v_vec, ',') || ']')::extensions.vector(64);
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_book_embedding()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_corpus TEXT;
BEGIN
  v_corpus := concat_ws(
    ' ',
    NEW.title,
    array_to_string(NEW.authors, ' '),
    array_to_string(NEW.genres, ' '),
    array_to_string(NEW.tags, ' '),
    array_to_string(NEW.concept_tags, ' '),
    NEW.synopsis,
    NEW.language
  );
  NEW.embedding := private.compute_book_embedding(v_corpus);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_books_sync_embedding
  BEFORE INSERT OR UPDATE OF title, authors, genres, tags, concept_tags, synopsis, language
  ON public.books
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_book_embedding();

-- Backfill richer concept_tags & embeddings on seeded catalog
UPDATE public.books
SET concept_tags = CASE id
  WHEN '11111111-1111-4111-8111-111111111103' THEN ARRAY['indian scientist', 'aerospace', 'inspiration', 'youth', 'missile', 'science']
  WHEN '11111111-1111-4111-8111-111111111102' THEN ARRAY['distributed systems', 'scalability', 'consensus', 'database internals', 'architecture']
  WHEN '11111111-1111-4111-8111-111111111101' THEN ARRAY['java best practices', 'software design', 'api design', 'concurrency']
  WHEN '11111111-1111-4111-8111-111111111109' THEN ARRAY['algorithms', 'graph theory', 'dynamic programming', 'computer science']
  WHEN '11111111-1111-4111-8111-111111111112' THEN ARRAY['javascript', 'web development', 'browser', 'functional programming']
  WHEN '11111111-1111-4111-8111-111111111105' THEN ARRAY['hindi literature', 'rural india', 'social realism', 'premchand']
  WHEN '11111111-1111-4111-8111-111111111104' THEN ARRAY['short stories', 'small town india', 'classic fiction', 'gentle humor']
  WHEN '11111111-1111-4111-8111-111111111106' THEN ARRAY['indian history', 'civilization', 'independence', 'philosophy']
  WHEN '11111111-1111-4111-8111-111111111107' THEN ARRAY['poetry', 'nobel laureate', 'spiritual humanism', 'bengali literature']
  WHEN '11111111-1111-4111-8111-111111111108' THEN ARRAY['statecraft', 'ancient economics', 'strategy', 'governance']
  WHEN '11111111-1111-4111-8111-111111111110' THEN ARRAY['partition 1947', 'historical fiction', 'punjab', 'humanity']
  WHEN '11111111-1111-4111-8111-111111111111' THEN ARRAY['practical ethics', 'leadership wisdom', 'ancient philosophy']
  ELSE concept_tags
END;

UPDATE public.books
SET embedding = private.compute_book_embedding(
  concat_ws(
    ' ',
    title,
    array_to_string(authors, ' '),
    array_to_string(genres, ' '),
    array_to_string(tags, ' '),
    array_to_string(concept_tags, ' '),
    synopsis,
    language
  )
);

CREATE INDEX IF NOT EXISTS idx_books_embedding_hnsw
  ON public.books USING hnsw (embedding extensions.vector_cosine_ops);

-- Keep search_books payload compact by stripping embedding vector alongside search_tsv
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
      (to_jsonb(b) - 'search_tsv' - 'embedding') AS book_json,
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

CREATE OR REPLACE FUNCTION public.match_books_semantic(
  p_query TEXT,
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
  v_vec extensions.vector(64);
  v_clean TEXT := trim(COALESCE(p_query, ''));
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  v_vec := private.compute_book_embedding(v_clean);

  RETURN QUERY
  SELECT
    b.id AS book_id,
    (
      GREATEST(0.0, 1.0 - (b.embedding <=> v_vec)) +
      COALESCE(extensions.similarity(b.title || ' ' || array_to_string(b.concept_tags, ' '), v_clean), 0) * 0.4
    )::real AS semantic_score
  FROM public.books b
  WHERE b.is_archived = FALSE
    AND b.embedding IS NOT NULL
  ORDER BY semantic_score DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 50);
END;
$$;

-- 3. Study Spaces & Pod Bookings (#1)
CREATE TABLE IF NOT EXISTS public.study_spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 160),
  space_type TEXT NOT NULL CHECK (space_type IN ('SilentDesk', 'GroupPod', 'MediaCarrel')),
  floor INTEGER NOT NULL CHECK (floor BETWEEN 1 AND 5),
  wing TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 24),
  amenities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.space_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES public.study_spaces(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Reader',
  booking_date DATE NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('Morning', 'Afternoon', 'Evening')),
  status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (status IN ('Confirmed', 'CheckedIn', 'Cancelled', 'Completed')),
  purpose TEXT NOT NULL DEFAULT '' CHECK (char_length(purpose) <= 200),
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_space_slot
  ON public.space_bookings (space_id, booking_date, slot)
  WHERE status IN ('Confirmed', 'CheckedIn');

CREATE INDEX IF NOT EXISTS idx_space_bookings_space_date
  ON public.space_bookings (space_id, booking_date);

CREATE INDEX IF NOT EXISTS idx_space_bookings_member_date
  ON public.space_bookings (member_id, booking_date DESC);

INSERT INTO public.study_spaces (id, space_code, name, space_type, floor, wing, capacity, amenities)
VALUES
  ('55555555-5555-4555-8555-555555555501', 'DESK-1A', 'Nalanda Quiet Reading Carrel 1A', 'SilentDesk', 1, 'Biography Wing', 1, ARRAY['Power Outlet', 'Warm Task Lamp', 'Silent Zone']),
  ('55555555-5555-4555-8555-555555555502', 'DESK-1B', 'Nalanda Quiet Reading Carrel 1B', 'SilentDesk', 1, 'Indian Literature', 1, ARRAY['Power Outlet', 'Warm Task Lamp', 'Window Seat']),
  ('55555555-5555-4555-8555-555555555503', 'POD-2A', 'Vikramshila Group Pod A', 'GroupPod', 2, 'Technology Wing', 4, ARRAY['Whiteboard', 'HDMI Screen', 'USB-C Power']),
  ('55555555-5555-4555-8555-555555555504', 'POD-2B', 'Aryabhata Algorithm Room B', 'GroupPod', 2, 'Technology Wing', 6, ARRAY['Projector', 'Acoustic Glass', 'Conference Mic']),
  ('55555555-5555-4555-8555-555555555505', 'CARREL-2C', 'Saraswati Digital Media Carrel', 'MediaCarrel', 2, 'Reference Desk', 1, ARRAY['27-inch Monitor', 'Studio Headphones', 'Archive Terminal']),
  ('55555555-5555-4555-8555-555555555506', 'DESK-3A', 'Chanakya Research Desk 3A', 'SilentDesk', 3, 'Philosophy Wing', 1, ARRAY['Silent Zone', 'Book Cradle', 'AC Power'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  space_type = EXCLUDED.space_type,
  floor = EXCLUDED.floor,
  wing = EXCLUDED.wing,
  capacity = EXCLUDED.capacity,
  amenities = EXCLUDED.amenities;

CREATE OR REPLACE FUNCTION private.sync_space_booking_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), 'Reader')
    INTO NEW.member_name
    FROM public.members
    WHERE id = NEW.member_id;
    NEW.member_name := COALESCE(NEW.member_name, 'Reader');
  ELSE
    NEW.member_name := OLD.member_name;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_space_bookings_sync_meta
  BEFORE INSERT OR UPDATE ON public.space_bookings
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_space_booking_metadata();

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
    AND sb.status IN ('Confirmed', 'CheckedIn');
$$;

CREATE OR REPLACE FUNCTION public.book_study_space(
  p_space_id UUID,
  p_booking_date DATE,
  p_slot TEXT,
  p_purpose TEXT DEFAULT ''
)
RETURNS public.space_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_member public.members;
  v_space public.study_spaces;
  v_existing_count INTEGER;
  v_booking public.space_bookings;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to book a study space.';
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = v_uid;
  IF NOT FOUND OR v_member.status <> 'Active' THEN
    RAISE EXCEPTION 'Your library membership must be Active to book study spaces.';
  END IF;

  SELECT * INTO v_space FROM public.study_spaces WHERE id = p_space_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected study space is unavailable.';
  END IF;

  IF p_booking_date < CURRENT_DATE OR p_booking_date > CURRENT_DATE + 30 THEN
    RAISE EXCEPTION 'Bookings can be made between today and 30 days ahead.';
  END IF;

  IF p_slot NOT IN ('Morning', 'Afternoon', 'Evening') THEN
    RAISE EXCEPTION 'Slot must be Morning, Afternoon, or Evening.';
  END IF;

  SELECT COUNT(*) INTO v_existing_count
  FROM public.space_bookings
  WHERE member_id = v_uid
    AND booking_date = p_booking_date
    AND status IN ('Confirmed', 'CheckedIn');

  IF v_existing_count >= 2 THEN
    RAISE EXCEPTION 'Patrons may hold at most 2 active study space bookings per day.';
  END IF;

  BEGIN
    INSERT INTO public.space_bookings (space_id, member_id, booking_date, slot, purpose)
    VALUES (p_space_id, v_uid, p_booking_date, p_slot, left(trim(COALESCE(p_purpose, '')), 200))
    RETURNING * INTO v_booking;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'That space and time slot is already booked.';
  END;

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.checkin_study_space(
  p_space_code TEXT,
  p_booking_id UUID DEFAULT NULL
)
RETURNS public.space_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_staff BOOLEAN := private.is_staff();
  v_booking public.space_bookings;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required for study space check-in.';
  END IF;

  SELECT sb.*
  INTO v_booking
  FROM public.space_bookings sb
  JOIN public.study_spaces ss ON ss.id = sb.space_id
  WHERE sb.status = 'Confirmed'
    AND (
      (p_booking_id IS NOT NULL AND sb.id = p_booking_id)
      OR (
        upper(trim(ss.space_code)) = upper(trim(COALESCE(p_space_code, '')))
        AND sb.booking_date = CURRENT_DATE
      )
    )
    AND (v_is_staff OR sb.member_id = v_uid)
  ORDER BY sb.booking_date ASC, sb.created_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No matching Confirmed booking found for today at %.', COALESCE(p_space_code, 'this space');
  END IF;

  UPDATE public.space_bookings
  SET status = 'CheckedIn',
      checked_in_at = now()
  WHERE id = v_booking.id
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

-- 4. Book Clubs, Library Events RSVP & Discussions (#2)
CREATE TABLE IF NOT EXISTS public.library_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 180),
  club_name TEXT NOT NULL DEFAULT 'Nalanda Readers Circle',
  event_type TEXT NOT NULL DEFAULT 'BookClub' CHECK (event_type IN ('BookClub', 'AuthorTalk', 'Workshop', 'ReadingChallenge')),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  location TEXT NOT NULL DEFAULT 'Main Reading Hall',
  starts_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 480),
  capacity INTEGER NOT NULL DEFAULT 25 CHECK (capacity BETWEEN 1 AND 500),
  featured_book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.members(id) ON DELETE SET NULL,
  is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_library_events_starts_at ON public.library_events (starts_at ASC);
CREATE INDEX IF NOT EXISTS idx_library_events_featured_book_id ON public.library_events (featured_book_id);
CREATE INDEX IF NOT EXISTS idx_library_events_created_by ON public.library_events (created_by);

CREATE TABLE IF NOT EXISTS public.event_rsvps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.library_events(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL DEFAULT 'Reader',
  status TEXT NOT NULL DEFAULT 'Going' CHECK (status IN ('Going', 'Waitlist', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_event_member_rsvp UNIQUE (event_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_event_rsvps_event_status ON public.event_rsvps (event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_member_id ON public.event_rsvps (member_id);

CREATE TABLE IF NOT EXISTS public.club_discussions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.library_events(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Reader',
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_club_discussions_event_created ON public.club_discussions (event_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_club_discussions_member_id ON public.club_discussions (member_id);

CREATE OR REPLACE FUNCTION private.sync_event_member_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_TABLE_NAME = 'event_rsvps' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT COALESCE(NULLIF(trim(full_name), ''), 'Reader')
      INTO NEW.member_name
      FROM public.members
      WHERE id = NEW.member_id;
      NEW.member_name := COALESCE(NEW.member_name, 'Reader');
    ELSE
      NEW.member_name := OLD.member_name;
    END IF;
    NEW.updated_at := now();
  ELSIF TG_TABLE_NAME = 'club_discussions' THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), 'Reader')
    INTO NEW.author_name
    FROM public.members
    WHERE id = NEW.member_id;
    NEW.author_name := COALESCE(NEW.author_name, 'Reader');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_event_rsvps_sync_meta
  BEFORE INSERT OR UPDATE ON public.event_rsvps
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_event_member_metadata();

CREATE OR REPLACE TRIGGER trg_club_discussions_sync_meta
  BEFORE INSERT ON public.club_discussions
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_event_member_metadata();

INSERT INTO public.library_events (id, title, club_name, event_type, description, location, starts_at, duration_minutes, capacity, featured_book_id)
VALUES
  (
    '66666666-6666-4666-8666-666666666601',
    'Wings of Fire: Space Vision & Youth Colloquium',
    'Bharat Vignana Reading Circle',
    'BookClub',
    'Chapter-by-chapter discussion exploring Dr. A.P.J. Abdul Kalam’s early ISRO years at Thumba and SLV-3 teamwork lessons.',
    'Floor 1 · Main Reading Hall',
    now() + interval '4 days',
    75,
    30,
    '11111111-1111-4111-8111-111111111103'
  ),
  (
    '66666666-6666-4666-8666-666666666602',
    'Distributed Systems Salon: Replication & Consensus',
    'Systems Engineering Guild',
    'Workshop',
    'Hands-on architectural teardown of Chapter 5–9 of Designing Data-Intensive Applications with whiteboard demos.',
    'Floor 2 · Aryabhata Algorithm Room B',
    now() + interval '7 days',
    90,
    18,
    '11111111-1111-4111-8111-111111111102'
  ),
  (
    '66666666-6666-4666-8666-666666666603',
    'Premchand & Modern Indian Realism Evening',
    'Sahitya Sangam',
    'AuthorTalk',
    'Bilingual Hindi/English literary circle unpacking Hori’s story in Godaan and rural agrarian dialogues.',
    'Floor 1 · Heritage Alcove',
    now() + interval '11 days',
    60,
    40,
    '11111111-1111-4111-8111-111111111105'
  )
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_event_rsvp_counts()
RETURNS TABLE (
  event_id UUID,
  going_count BIGINT,
  waitlist_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    le.id AS event_id,
    COUNT(er.id) FILTER (WHERE er.status = 'Going') AS going_count,
    COUNT(er.id) FILTER (WHERE er.status = 'Waitlist') AS waitlist_count
  FROM public.library_events le
  LEFT JOIN public.event_rsvps er ON er.event_id = le.id
  GROUP BY le.id;
$$;

CREATE OR REPLACE FUNCTION public.rsvp_library_event(
  p_event_id UUID,
  p_cancel BOOLEAN DEFAULT FALSE
)
RETURNS public.event_rsvps
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_event public.library_events;
  v_going_count INTEGER;
  v_target_status TEXT;
  v_rsvp public.event_rsvps;
  v_promoted_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to RSVP for library events.';
  END IF;

  SELECT * INTO v_event
  FROM public.library_events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  IF v_event.is_cancelled AND NOT p_cancel THEN
    RAISE EXCEPTION 'This event has been cancelled.';
  END IF;

  IF p_cancel THEN
    UPDATE public.event_rsvps
    SET status = 'Cancelled'
    WHERE event_id = p_event_id AND member_id = v_uid
    RETURNING * INTO v_rsvp;

    -- Promote earliest waitlisted patron if seat opened
    SELECT COUNT(*) INTO v_going_count
    FROM public.event_rsvps
    WHERE event_id = p_event_id AND status = 'Going';

    IF v_going_count < v_event.capacity THEN
      SELECT id INTO v_promoted_id
      FROM public.event_rsvps
      WHERE event_id = p_event_id AND status = 'Waitlist'
      ORDER BY created_at ASC
      LIMIT 1;

      IF v_promoted_id IS NOT NULL THEN
        UPDATE public.event_rsvps SET status = 'Going' WHERE id = v_promoted_id;
      END IF;
    END IF;

    RETURN v_rsvp;
  END IF;

  SELECT COUNT(*) INTO v_going_count
  FROM public.event_rsvps
  WHERE event_id = p_event_id
    AND status = 'Going'
    AND member_id <> v_uid;

  v_target_status := CASE WHEN v_going_count < v_event.capacity THEN 'Going' ELSE 'Waitlist' END;

  INSERT INTO public.event_rsvps (event_id, member_id, status)
  VALUES (p_event_id, v_uid, v_target_status)
  ON CONFLICT (event_id, member_id) DO UPDATE
    SET status = v_target_status
  RETURNING * INTO v_rsvp;

  RETURN v_rsvp;
END;
$$;

-- 5. Patron "Donate a Book" Intake (#3)
CREATE TABLE IF NOT EXISTS public.book_donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  donor_name TEXT NOT NULL DEFAULT 'Patron',
  isbn TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 300),
  authors TEXT NOT NULL DEFAULT '',
  condition_notes TEXT NOT NULL DEFAULT 'Good condition — clean binding' CHECK (char_length(condition_notes) <= 500),
  copy_condition TEXT NOT NULL DEFAULT 'Good' CHECK (copy_condition IN ('New', 'Good', 'Fair')),
  dropoff_date DATE,
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Accepted', 'AddedToCatalog', 'Declined')),
  staff_notes TEXT NOT NULL DEFAULT '' CHECK (char_length(staff_notes) <= 500),
  cataloged_book_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_book_donations_donor_id ON public.book_donations (donor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_donations_status_created ON public.book_donations (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_donations_cataloged_book_id ON public.book_donations (cataloged_book_id);

CREATE OR REPLACE FUNCTION private.sync_donation_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), 'Patron')
    INTO NEW.donor_name
    FROM public.members
    WHERE id = NEW.donor_id;
    NEW.donor_name := COALESCE(NEW.donor_name, 'Patron');
  ELSE
    NEW.donor_name := OLD.donor_name;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_book_donations_sync_meta
  BEFORE INSERT OR UPDATE ON public.book_donations
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_donation_metadata();

-- 6. In-App Digital Reader, Page Progress & Personal Quotes/Notes (#4)
CREATE TABLE IF NOT EXISTS public.patron_book_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page BETWEEN 0 AND 50000),
  total_pages INTEGER NOT NULL DEFAULT 0 CHECK (total_pages BETWEEN 0 AND 50000),
  quotes_notes TEXT NOT NULL DEFAULT '' CHECK (char_length(quotes_notes) <= 10000),
  bookmarks INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_patron_book_note UNIQUE (member_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_patron_book_notes_member_updated ON public.patron_book_notes (member_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_patron_book_notes_book_id ON public.patron_book_notes (book_id);

-- 7. Mobile Shelf Stocktake Audits (#8)
CREATE TABLE IF NOT EXISTS public.stocktake_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conducted_by UUID NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  conductor_name TEXT NOT NULL DEFAULT 'Staff',
  wing_filter TEXT NOT NULL DEFAULT 'All Floors',
  total_expected INTEGER NOT NULL DEFAULT 0 CHECK (total_expected >= 0),
  scanned_count INTEGER NOT NULL DEFAULT 0 CHECK (scanned_count >= 0),
  missing_count INTEGER NOT NULL DEFAULT 0 CHECK (missing_count >= 0),
  misplaced_count INTEGER NOT NULL DEFAULT 0 CHECK (misplaced_count >= 0),
  scanned_barcodes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  missing_barcodes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  misplaced_barcodes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stocktake_audits_conducted_by ON public.stocktake_audits (conducted_by);
CREATE INDEX IF NOT EXISTS idx_stocktake_audits_created ON public.stocktake_audits (created_at DESC);

CREATE OR REPLACE FUNCTION private.sync_stocktake_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  SELECT COALESCE(NULLIF(trim(full_name), ''), 'Staff')
  INTO NEW.conductor_name
  FROM public.members
  WHERE id = NEW.conducted_by;
  NEW.conductor_name := COALESCE(NEW.conductor_name, 'Staff');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_stocktake_audits_sync_meta
  BEFORE INSERT ON public.stocktake_audits
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_stocktake_metadata();

-- 8. Audit triggers on new core tables
CREATE OR REPLACE TRIGGER trg_audit_space_bookings AFTER INSERT OR UPDATE OR DELETE ON public.space_bookings
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

CREATE OR REPLACE TRIGGER trg_audit_library_events AFTER INSERT OR UPDATE OR DELETE ON public.library_events
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

CREATE OR REPLACE TRIGGER trg_audit_book_donations AFTER INSERT OR UPDATE OR DELETE ON public.book_donations
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

CREATE OR REPLACE TRIGGER trg_audit_stocktake_audits AFTER INSERT OR UPDATE OR DELETE ON public.stocktake_audits
  FOR EACH ROW EXECUTE FUNCTION private.record_audit_log();

-- 9. Grants & Single-Policy-Per-Command Row-Level Security
GRANT SELECT ON public.study_spaces, public.library_events, public.club_discussions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.study_spaces, public.library_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.space_bookings, public.event_rsvps, public.book_donations, public.patron_book_notes, public.stocktake_audits TO authenticated;
GRANT INSERT, DELETE ON public.club_discussions TO authenticated;

GRANT EXECUTE ON FUNCTION public.match_books_semantic(TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_space_slot_availability(DATE) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_event_rsvp_counts() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.book_study_space(UUID, DATE, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.checkin_study_space(TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rsvp_library_event(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_study_space(UUID, DATE, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.checkin_study_space(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rsvp_library_event(UUID, BOOLEAN) TO authenticated;

ALTER TABLE public.study_spaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.space_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_discussions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patron_book_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stocktake_audits ENABLE ROW LEVEL SECURITY;

DO $policies_009$
BEGIN
  -- study_spaces
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_spaces' AND policyname = 'study_spaces_public_select') THEN
    EXECUTE $sql$CREATE POLICY study_spaces_public_select ON public.study_spaces FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_spaces' AND policyname = 'study_spaces_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY study_spaces_staff_insert ON public.study_spaces FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_spaces' AND policyname = 'study_spaces_staff_update') THEN
    EXECUTE $sql$CREATE POLICY study_spaces_staff_update ON public.study_spaces FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'study_spaces' AND policyname = 'study_spaces_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY study_spaces_staff_delete ON public.study_spaces FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- space_bookings (own rows or staff only; slot availability uses get_space_slot_availability)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'space_bookings' AND policyname = 'space_bookings_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY space_bookings_select_own_or_staff ON public.space_bookings FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'space_bookings' AND policyname = 'space_bookings_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY space_bookings_owner_insert ON public.space_bookings FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id AND status = 'Confirmed')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'space_bookings' AND policyname = 'space_bookings_update_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY space_bookings_update_own_or_staff ON public.space_bookings FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff()) WITH CHECK ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'space_bookings' AND policyname = 'space_bookings_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY space_bookings_delete_own_or_staff ON public.space_bookings FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;

  -- library_events
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_events' AND policyname = 'library_events_public_select') THEN
    EXECUTE $sql$CREATE POLICY library_events_public_select ON public.library_events FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_events' AND policyname = 'library_events_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY library_events_staff_insert ON public.library_events FOR INSERT TO authenticated WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_events' AND policyname = 'library_events_staff_update') THEN
    EXECUTE $sql$CREATE POLICY library_events_staff_update ON public.library_events FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'library_events' AND policyname = 'library_events_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY library_events_staff_delete ON public.library_events FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;

  -- event_rsvps
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_rsvps' AND policyname = 'event_rsvps_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY event_rsvps_select_own_or_staff ON public.event_rsvps FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_rsvps' AND policyname = 'event_rsvps_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY event_rsvps_owner_insert ON public.event_rsvps FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_rsvps' AND policyname = 'event_rsvps_update_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY event_rsvps_update_own_or_staff ON public.event_rsvps FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff()) WITH CHECK ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_rsvps' AND policyname = 'event_rsvps_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY event_rsvps_delete_own_or_staff ON public.event_rsvps FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;

  -- club_discussions
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'club_discussions' AND policyname = 'club_discussions_public_select') THEN
    EXECUTE $sql$CREATE POLICY club_discussions_public_select ON public.club_discussions FOR SELECT TO anon, authenticated USING (TRUE)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'club_discussions' AND policyname = 'club_discussions_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY club_discussions_owner_insert ON public.club_discussions FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'club_discussions' AND policyname = 'club_discussions_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY club_discussions_delete_own_or_staff ON public.club_discussions FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id OR private.is_staff())$sql$;
  END IF;

  -- book_donations
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_donations' AND policyname = 'book_donations_select_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY book_donations_select_own_or_staff ON public.book_donations FOR SELECT TO authenticated USING ((SELECT auth.uid()) = donor_id OR private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_donations' AND policyname = 'book_donations_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY book_donations_owner_insert ON public.book_donations FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = donor_id AND status = 'Submitted')$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_donations' AND policyname = 'book_donations_staff_update') THEN
    EXECUTE $sql$CREATE POLICY book_donations_staff_update ON public.book_donations FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_donations' AND policyname = 'book_donations_delete_own_or_staff') THEN
    EXECUTE $sql$CREATE POLICY book_donations_delete_own_or_staff ON public.book_donations FOR DELETE TO authenticated USING (((SELECT auth.uid()) = donor_id AND status = 'Submitted') OR private.is_staff())$sql$;
  END IF;

  -- patron_book_notes (strict private owner-only)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_book_notes' AND policyname = 'patron_book_notes_owner_select') THEN
    EXECUTE $sql$CREATE POLICY patron_book_notes_owner_select ON public.patron_book_notes FOR SELECT TO authenticated USING ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_book_notes' AND policyname = 'patron_book_notes_owner_insert') THEN
    EXECUTE $sql$CREATE POLICY patron_book_notes_owner_insert ON public.patron_book_notes FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_book_notes' AND policyname = 'patron_book_notes_owner_update') THEN
    EXECUTE $sql$CREATE POLICY patron_book_notes_owner_update ON public.patron_book_notes FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = member_id) WITH CHECK ((SELECT auth.uid()) = member_id)$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patron_book_notes' AND policyname = 'patron_book_notes_owner_delete') THEN
    EXECUTE $sql$CREATE POLICY patron_book_notes_owner_delete ON public.patron_book_notes FOR DELETE TO authenticated USING ((SELECT auth.uid()) = member_id)$sql$;
  END IF;

  -- stocktake_audits (staff only)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stocktake_audits' AND policyname = 'stocktake_audits_staff_select') THEN
    EXECUTE $sql$CREATE POLICY stocktake_audits_staff_select ON public.stocktake_audits FOR SELECT TO authenticated USING (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stocktake_audits' AND policyname = 'stocktake_audits_staff_insert') THEN
    EXECUTE $sql$CREATE POLICY stocktake_audits_staff_insert ON public.stocktake_audits FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = conducted_by AND private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stocktake_audits' AND policyname = 'stocktake_audits_staff_update') THEN
    EXECUTE $sql$CREATE POLICY stocktake_audits_staff_update ON public.stocktake_audits FOR UPDATE TO authenticated USING (private.is_staff()) WITH CHECK (private.is_staff())$sql$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stocktake_audits' AND policyname = 'stocktake_audits_staff_delete') THEN
    EXECUTE $sql$CREATE POLICY stocktake_audits_staff_delete ON public.stocktake_audits FOR DELETE TO authenticated USING (private.is_staff())$sql$;
  END IF;
END
$policies_009$;

-- 10. Realtime Publication for Live Community & Inventory Tables
DO $realtime_009$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'study_spaces',
    'space_bookings',
    'library_events',
    'event_rsvps',
    'club_discussions',
    'book_donations',
    'stocktake_audits'
  ] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END
$realtime_009$;
