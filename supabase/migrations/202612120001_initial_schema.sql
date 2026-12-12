-- Migration 001: Core Relational Schema, Extensions, Enums, Indexes & Search Triggers
-- Full-Stack Library Management System (GitHub + Supabase Free-Tier PostgreSQL)

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS private;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Custom Enumerated Types
DO $$ BEGIN
  CREATE TYPE public.book_format AS ENUM ('Hardcover', 'Paperback', 'Ebook', 'Audiobook', 'Reference');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.copy_condition AS ENUM ('New', 'Good', 'Fair', 'Damaged');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.copy_status AS ENUM ('Available', 'CheckedOut', 'Reserved', 'Lost', 'Maintenance');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.member_role AS ENUM ('patron', 'librarian', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.member_status AS ENUM ('Active', 'Suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.loan_status AS ENUM ('Pending', 'Active', 'Returned', 'Overdue', 'Rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reservation_status AS ENUM ('Queued', 'ReadyForPickup', 'Fulfilled', 'Expired', 'Cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.fine_status AS ENUM ('Unpaid', 'Paid', 'Waived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Books Catalog Table
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  isbn_13 TEXT UNIQUE,
  isbn_10 TEXT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 300),
  authors TEXT[] NOT NULL CHECK (cardinality(authors) >= 1),
  publisher TEXT NOT NULL DEFAULT '',
  pub_year INTEGER NOT NULL CHECK (pub_year BETWEEN 1000 AND 2100),
  edition TEXT NOT NULL DEFAULT '',
  genres TEXT[] NOT NULL CHECK (cardinality(genres) >= 1),
  tags TEXT[] NOT NULL DEFAULT '{}',
  language TEXT NOT NULL DEFAULT 'English',
  format public.book_format NOT NULL DEFAULT 'Paperback',
  synopsis TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  call_number TEXT NOT NULL CHECK (char_length(trim(call_number)) >= 1),
  replacement_cost NUMERIC(10, 2) CHECK (replacement_cost IS NULL OR replacement_cost >= 0),
  search_tsv TSVECTOR,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Maintain search_tsv weighted full-text index automatically
CREATE OR REPLACE FUNCTION public.books_update_search_tsv()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.isbn_13 := NULLIF(trim(COALESCE(NEW.isbn_13, '')), '');
  NEW.isbn_10 := NULLIF(trim(COALESCE(NEW.isbn_10, '')), '');
  NEW.updated_at := now();
  NEW.search_tsv :=
    setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(NEW.isbn_13, '') || ' ' || COALESCE(NEW.isbn_10, '') || ' ' || COALESCE(NEW.call_number, '')), 'A') ||
    setweight(to_tsvector('english', array_to_string(COALESCE(NEW.authors, '{}'), ' ')), 'B') ||
    setweight(to_tsvector('english', array_to_string(COALESCE(NEW.genres, '{}'), ' ') || ' ' || array_to_string(COALESCE(NEW.tags, '{}'), ' ')), 'C') ||
    setweight(to_tsvector('english', COALESCE(NEW.synopsis, '')), 'D');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_books_search_tsv ON public.books;
CREATE TRIGGER trg_books_search_tsv
  BEFORE INSERT OR UPDATE ON public.books
  FOR EACH ROW
  EXECUTE FUNCTION public.books_update_search_tsv();

-- 2. Physical / Digital Copies Inventory Table
CREATE TABLE IF NOT EXISTS public.copies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_code TEXT UNIQUE NOT NULL CHECK (char_length(trim(copy_code)) >= 1),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  barcode TEXT UNIQUE NOT NULL CHECK (char_length(trim(barcode)) >= 1),
  shelf_location TEXT NOT NULL CHECK (char_length(trim(shelf_location)) >= 1),
  condition public.copy_condition NOT NULL DEFAULT 'Good',
  status public.copy_status NOT NULL DEFAULT 'Available',
  acquired_at DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Members Table (linked 1:1 with Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.members (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  member_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 1 AND 160),
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  github_username TEXT,
  role public.member_role NOT NULL DEFAULT 'patron',
  status public.member_status NOT NULL DEFAULT 'Active',
  max_loans_override INTEGER CHECK (max_loans_override IS NULL OR max_loans_override > 0),
  notify_email BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Circulation Loans Table (supports Pending patron borrow requests + Active/Returned/Overdue/Rejected)
CREATE TABLE IF NOT EXISTS public.loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id UUID REFERENCES public.copies(id) ON DELETE RESTRICT,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  issued_by UUID REFERENCES public.members(id) ON DELETE RESTRICT,
  checkout_date DATE,
  due_date DATE,
  returned_date DATE,
  renewal_count INTEGER NOT NULL DEFAULT 0 CHECK (renewal_count >= 0),
  status public.loan_status NOT NULL DEFAULT 'Pending',
  request_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_loan_copy_required_when_issued CHECK (
    status IN ('Pending', 'Rejected') OR copy_id IS NOT NULL
  )
);

-- 5. FIFO Waitlist Reservations Table
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  assigned_copy_id UUID REFERENCES public.copies(id) ON DELETE RESTRICT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  status public.reservation_status NOT NULL DEFAULT 'Queued'
);

-- 6. Fines Ledger Table
CREATE TABLE IF NOT EXISTS public.fines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL UNIQUE REFERENCES public.loans(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  paid_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  status public.fine_status NOT NULL DEFAULT 'Unpaid',
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at TIMESTAMPTZ,
  settled_by UUID REFERENCES public.members(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT ''
);

-- 7. Personal Bookmarks / Reading Lists (synced across devices)
CREATE TABLE IF NOT EXISTS public.reading_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_member_reading_list UNIQUE (member_id, book_id)
);

-- 8. In-App Patron Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('upcoming_due', 'overdue', 'hold_ready', 'request_update')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Singleton Library Settings Policy Row
CREATE TABLE IF NOT EXISTS public.library_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  library_name TEXT NOT NULL DEFAULT 'Nalanda Granthalaya',
  library_tagline TEXT NOT NULL DEFAULT 'Sarva-Janata Gyan Sangrah · GitHub + Supabase PostgreSQL',
  loan_period_days INTEGER NOT NULL DEFAULT 14 CHECK (loan_period_days BETWEEN 1 AND 180),
  max_active_loans INTEGER NOT NULL DEFAULT 5 CHECK (max_active_loans BETWEEN 1 AND 50),
  max_renewals INTEGER NOT NULL DEFAULT 2 CHECK (max_renewals BETWEEN 0 AND 20),
  grace_period_days INTEGER NOT NULL DEFAULT 1 CHECK (grace_period_days BETWEEN 0 AND 30),
  daily_fine_rate NUMERIC(10, 2) NOT NULL DEFAULT 5.00 CHECK (daily_fine_rate >= 0),
  max_fine_cap NUMERIC(10, 2) NOT NULL DEFAULT 250.00 CHECK (max_fine_cap >= 0),
  max_unpaid_fine_threshold NUMERIC(10, 2) NOT NULL DEFAULT 100.00 CHECK (max_unpaid_fine_threshold >= 0),
  hold_expiry_hours INTEGER NOT NULL DEFAULT 48 CHECK (hold_expiry_hours BETWEEN 1 AND 336),
  reminder_days_before_due INTEGER NOT NULL DEFAULT 2 CHECK (reminder_days_before_due BETWEEN 0 AND 14),
  currency TEXT NOT NULL DEFAULT 'INR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Append-Only Audit Logs Table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES public.members(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Referential Integrity & Performance Indexes (Section 5.3)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_copy_loan
  ON public.loans (copy_id)
  WHERE status IN ('Active', 'Overdue');

CREATE UNIQUE INDEX IF NOT EXISTS uniq_ready_hold_copy
  ON public.reservations (assigned_copy_id)
  WHERE status = 'ReadyForPickup' AND assigned_copy_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_member_book_loan
  ON public.loans (member_id, book_id)
  WHERE status IN ('Pending', 'Active', 'Overdue');

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_member_book_hold
  ON public.reservations (member_id, book_id)
  WHERE status IN ('Queued', 'ReadyForPickup');

CREATE INDEX IF NOT EXISTS idx_books_search_tsv ON public.books USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_books_title_trgm ON public.books USING GIN (title extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_books_genres ON public.books USING GIN (genres);
CREATE INDEX IF NOT EXISTS idx_copies_barcode_trgm ON public.copies USING GIN (barcode extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_copies_book_id ON public.copies (book_id);
CREATE INDEX IF NOT EXISTS idx_loans_member_status ON public.loans (member_id, status);
CREATE INDEX IF NOT EXISTS idx_loans_due_date ON public.loans (due_date) WHERE status IN ('Active', 'Overdue');
CREATE INDEX IF NOT EXISTS idx_reservations_book_queue ON public.reservations (book_id, status, requested_at);
CREATE INDEX IF NOT EXISTS idx_fines_member_status ON public.fines (member_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_member_unread ON public.notifications (member_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
