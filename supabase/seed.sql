-- Seed Data for Local Supabase Development (`supabase db reset`)
-- Default Library Settings Singleton
INSERT INTO public.library_settings (
  id, library_name, library_tagline, loan_period_days, max_active_loans,
  max_renewals, grace_period_days, daily_fine_rate, max_fine_cap,
  max_unpaid_fine_threshold, hold_expiry_hours, reminder_days_before_due, currency
)
VALUES (
  1,
  'Alexandria Cloud Library',
  'Open Community Catalog — GitHub Pages + Supabase PostgreSQL',
  14, 5, 2, 1, 0.50, 25.00, 10.00, 48, 2, 'USD'
)
ON CONFLICT (id) DO NOTHING;

-- Sample Catalog (12 Books)
INSERT INTO public.books (
  id, isbn_13, isbn_10, title, authors, publisher, pub_year, edition,
  genres, tags, language, format, synopsis, cover_url, call_number, replacement_cost, is_archived
)
VALUES
  (
    '11111111-1111-4111-8111-111111111101', '9780134685991', '0134685997',
    'Effective Java', ARRAY['Joshua Bloch'], 'Addison-Wesley Professional', 2018, '3rd Edition',
    ARRAY['Computer Science', 'Software Engineering'], ARRAY['java', 'design-patterns', 'best-practices'],
    'English', 'Paperback',
    'A comprehensive guide to writing clear, correct, maintainable, and reusable Java code covering generics, lambdas, concurrency, and API design.',
    '', '005.133 BLO', 54.99, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111102', '9781449373320', '1449373321',
    'Designing Data-Intensive Applications', ARRAY['Martin Kleppmann'], 'O''Reilly Media', 2017, '1st Edition',
    ARRAY['Computer Science', 'Distributed Systems'], ARRAY['databases', 'consensus', 'streaming', 'architecture'],
    'English', 'Paperback',
    'Deep architectural principles behind modern scalable databases, replication, partitioning, batch processing, and stream systems.',
    '', '005.74 KLE', 59.99, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111103', '9780441172719', '0441172717',
    'Dune', ARRAY['Frank Herbert'], 'Ace Books', 1965, 'Collector''s Edition',
    ARRAY['Science Fiction', 'Classics'], ARRAY['arrakis', 'ecology', 'space-opera', 'hugo-award'],
    'English', 'Hardcover',
    'Set on the desert planet Arrakis, young Paul Atreides navigates interstellar politics, ecology, and destiny over the galaxy''s most vital resource.',
    '', '813.54 HER', 32.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111104', '9780465050659', '0465050654',
    'The Design of Everyday Things', ARRAY['Don Norman'], 'Basic Books', 2013, 'Revised Edition',
    ARRAY['Design', 'Psychology'], ARRAY['ux', 'affordances', 'usability'],
    'English', 'Paperback',
    'A foundational study of cognitive psychology and industrial design, explaining affordances, signifiers, conceptual models, and error prevention.',
    '', '745.2 NOR', 21.99, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111105', '9780143127550', '0143127551',
    'Everything I Never Told You', ARRAY['Celeste Ng'], 'Penguin Books', 2014, 'Reprint',
    ARRAY['Literary Fiction', 'Mystery'], ARRAY['family', '1970s', 'contemporary'],
    'English', 'Paperback',
    'A poignant portrait of an American family unraveling unspoken expectations and buried secrets in 1970s small-town Ohio.',
    '', '813.6 NG', 18.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111106', '9780062316110', '0062316117',
    'Sapiens: A Brief History of Humankind', ARRAY['Yuval Noah Harari'], 'Harper', 2015, '1st US Edition',
    ARRAY['History', 'Anthropology'], ARRAY['evolution', 'civilization', 'cognitive-revolution'],
    'English', 'Hardcover',
    'An expansive exploration of how Homo sapiens moved from nomadic bands to interconnected global societies through shared myths and science.',
    '', '909 HAR', 35.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111107', '9780385490818', '038549081X',
    'The Handmaid''s Tale', ARRAY['Margaret Atwood'], 'Anchor Books', 1998, 'Anchor Edition',
    ARRAY['Science Fiction', 'Dystopian'], ARRAY['speculative-fiction', 'classics'],
    'English', 'Paperback',
    'A stark cautionary novel exploring power, memory, and resistance inside the totalitarian Republic of Gilead.',
    '', '813.54 ATW', 17.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111108', '9780140449334', '0140449337',
    'Meditations', ARRAY['Marcus Aurelius', 'Gregory Hays'], 'Penguin Classics', 2006, 'Modern Classics',
    ARRAY['Philosophy', 'Classics'], ARRAY['stoicism', 'ethics', 'ancient-rome'],
    'English', 'Paperback',
    'Private philosophical notebooks written by Roman Emperor Marcus Aurelius on resilience, duty, humility, and clarity of mind.',
    '', '188 MAR', 16.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111109', '9780262033848', '0262033844',
    'Introduction to Algorithms', ARRAY['Thomas H. Cormen', 'Charles E. Leiserson', 'Ronald L. Rivest', 'Clifford Stein'], 'MIT Press', 2009, '3rd Edition',
    ARRAY['Computer Science', 'Mathematics'], ARRAY['algorithms', 'data-structures', 'graph-theory'],
    'English', 'Reference',
    'Rigorous reference text covering sorting, dynamic programming, graph algorithms, NP-completeness, and amortized analysis.',
    '', '005.1 COR', 98.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111110', '9780143130727', '0143130722',
    'Ikigai: The Japanese Secret to a Long and Happy Life', ARRAY['Héctor García', 'Francesc Miralles'], 'Penguin Life', 2017, '1st Edition',
    ARRAY['Philosophy', 'Wellness'], ARRAY['okinawa', 'purpose', 'longevity'],
    'English', 'Audiobook',
    'Field research from Okinawa examining purpose, flow, community bonds, and everyday habits associated with longevity.',
    '', '158.1 GAR', 22.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111111', '9788420471839', '8420471836',
    'Cien años de soledad', ARRAY['Gabriel García Márquez'], 'Alfaguara', 2007, 'Edición Conmemorativa',
    ARRAY['Literary Fiction', 'Magical Realism'], ARRAY['macondo', 'nobel-prize', 'spanish'],
    'Spanish', 'Hardcover',
    'La saga multigeneracional de la familia Buendía en el mítico pueblo de Macondo, obra cumbre del realismo mágico.',
    '', '863.64 GAR', 28.50, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111112', '9781593279509', '1593279507',
    'Eloquent JavaScript', ARRAY['Marijn Haverbeke'], 'No Starch Press', 2018, '3rd Edition',
    ARRAY['Computer Science', 'Web Development'], ARRAY['javascript', 'typescript', 'browser'],
    'English', 'Ebook',
    'A modern introduction to programming in JavaScript covering higher-order functions, asynchronous workflows, and browser APIs.',
    '', '005.2762 HAV', 39.95, FALSE
  )
ON CONFLICT (id) DO NOTHING;

-- Multi-Copy Inventory (16 Copies)
INSERT INTO public.copies (id, copy_code, book_id, barcode, shelf_location, condition, status, acquired_at, notes)
VALUES
  ('c1111111-1111-4111-8111-111111111001', 'COPY-1001', '11111111-1111-4111-8111-111111111101', '9780134685991-01', 'Floor 2 · Tech Wing · A3', 'Good', 'Available', '2026-01-12', ''),
  ('c1111111-1111-4111-8111-111111111002', 'COPY-1002', '11111111-1111-4111-8111-111111111101', '9780134685991-02', 'Floor 2 · Tech Wing · A3', 'New', 'CheckedOut', '2026-02-05', ''),
  ('c1111111-1111-4111-8111-111111111003', 'COPY-1003', '11111111-1111-4111-8111-111111111102', '9781449373320-01', 'Floor 2 · Tech Wing · B1', 'Good', 'CheckedOut', '2026-01-15', 'High demand title'),
  ('c1111111-1111-4111-8111-111111111004', 'COPY-1004', '11111111-1111-4111-8111-111111111102', '9781449373320-02', 'Floor 2 · Tech Wing · B1', 'Fair', 'Reserved', '2026-01-15', 'Holding on desk shelf'),
  ('c1111111-1111-4111-8111-111111111005', 'COPY-1005', '11111111-1111-4111-8111-111111111103', '9780441172719-01', 'Floor 1 · Fiction · C4', 'Good', 'CheckedOut', '2026-02-02', ''),
  ('c1111111-1111-4111-8111-111111111006', 'COPY-1006', '11111111-1111-4111-8111-111111111103', '9780441172719-02', 'Floor 1 · Fiction · C4', 'New', 'Available', '2026-03-01', ''),
  ('c1111111-1111-4111-8111-111111111007', 'COPY-1007', '11111111-1111-4111-8111-111111111104', '9780465050659-01', 'Floor 2 · Design Studio · D2', 'Good', 'Available', '2026-02-12', ''),
  ('c1111111-1111-4111-8111-111111111008', 'COPY-1008', '11111111-1111-4111-8111-111111111105', '9780143127550-01', 'Floor 1 · Fiction · A8', 'Good', 'Available', '2026-03-05', ''),
  ('c1111111-1111-4111-8111-111111111009', 'COPY-1009', '11111111-1111-4111-8111-111111111106', '9780062316110-01', 'Floor 3 · Humanities · H2', 'New', 'CheckedOut', '2026-03-21', ''),
  ('c1111111-1111-4111-8111-111111111010', 'COPY-1010', '11111111-1111-4111-8111-111111111106', '9780062316110-02', 'Floor 3 · Humanities · H2', 'Damaged', 'Maintenance', '2026-03-21', 'Spine rebinding in progress'),
  ('c1111111-1111-4111-8111-111111111011', 'COPY-1011', '11111111-1111-4111-8111-111111111107', '9780385490818-01', 'Floor 1 · Fiction · C6', 'Good', 'Available', '2026-04-03', ''),
  ('c1111111-1111-4111-8111-111111111012', 'COPY-1012', '11111111-1111-4111-8111-111111111108', '9780140449334-01', 'Floor 3 · Philosophy · P1', 'Good', 'Available', '2026-04-19', ''),
  ('c1111111-1111-4111-8111-111111111013', 'COPY-1013', '11111111-1111-4111-8111-111111111109', '9780262033848-01', 'Floor 2 · Reference Desk · R1', 'New', 'Available', '2026-05-06', 'Desk copy'),
  ('c1111111-1111-4111-8111-111111111014', 'COPY-1014', '11111111-1111-4111-8111-111111111110', '9780143130727-01', 'Digital Vault · Audio-04', 'New', 'Available', '2026-06-14', ''),
  ('c1111111-1111-4111-8111-111111111015', 'COPY-1015', '11111111-1111-4111-8111-111111111111', '9788420471839-01', 'Floor 1 · World Literature · W3', 'New', 'Available', '2026-07-02', ''),
  ('c1111111-1111-4111-8111-111111111016', 'COPY-1016', '11111111-1111-4111-8111-111111111112', '9781593279509-01', 'Digital Vault · Ebook-12', 'New', 'Available', '2026-08-20', '')
ON CONFLICT (id) DO NOTHING;

-- Local Auth + Member Circulation Seed (safe when executed with supabase db reset / postgres role)
DO $$
DECLARE
  v_admin UUID := 'a0000000-0000-4000-8000-000000000001';
  v_lib   UUID := 'a0000000-0000-4000-8000-000000000002';
  v_maya  UUID := 'a0000000-0000-4000-8000-000000000003';
  v_soren UUID := 'a0000000-0000-4000-8000-000000000004';
  v_elena UUID := 'a0000000-0000-4000-8000-000000000005';
  v_marc  UUID := 'a0000000-0000-4000-8000-000000000006';
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    ('00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated', 'admin@library.local', extensions.crypt('AdminPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Clara Vance"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_lib,   'authenticated', 'authenticated', 'librarian@library.local', extensions.crypt('Librarian123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Julian Mercer"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_maya,  'authenticated', 'authenticated', 'maya@library.local', extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Maya Lin"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_soren, 'authenticated', 'authenticated', 'soren@library.local', extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Soren Patel"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_elena, 'authenticated', 'authenticated', 'elena@library.local', extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Elena Torres"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_marc,  'authenticated', 'authenticated', 'marcus@library.local', extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Marcus Bell"}', now(), now(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.members SET member_code = 'MEM-001', full_name = 'Clara Vance', role = 'admin', status = 'Active', max_loans_override = 10, github_username = 'alexandria-admin' WHERE id = v_admin;
  UPDATE public.members SET member_code = 'MEM-002', full_name = 'Julian Mercer', role = 'librarian', status = 'Active', max_loans_override = 8, github_username = 'lead-librarian' WHERE id = v_lib;
  UPDATE public.members SET member_code = 'MEM-003', full_name = 'Maya Lin', role = 'patron', status = 'Active', github_username = 'maya-reader' WHERE id = v_maya;
  UPDATE public.members SET member_code = 'MEM-004', full_name = 'Soren Patel', role = 'patron', status = 'Active', github_username = 'dev-patron' WHERE id = v_soren;
  UPDATE public.members SET member_code = 'MEM-005', full_name = 'Elena Torres', role = 'patron', status = 'Active', github_username = 'elena-writes' WHERE id = v_elena;
  UPDATE public.members SET member_code = 'MEM-006', full_name = 'Marcus Bell', role = 'patron', status = 'Suspended', github_username = 'dormant-acct' WHERE id = v_marc;

  INSERT INTO public.loans (id, copy_id, book_id, member_id, issued_by, checkout_date, due_date, returned_date, renewal_count, status)
  VALUES
    ('22222222-2222-4222-8222-222222222201', 'c1111111-1111-4111-8111-111111111002', '11111111-1111-4111-8111-111111111101', v_maya, v_lib, CURRENT_DATE - 10, CURRENT_DATE + 4, NULL, 0, 'Active'),
    ('22222222-2222-4222-8222-222222222202', 'c1111111-1111-4111-8111-111111111003', '11111111-1111-4111-8111-111111111102', v_soren, v_lib, CURRENT_DATE - 11, CURRENT_DATE + 3, NULL, 1, 'Active'),
    ('22222222-2222-4222-8222-222222222203', 'c1111111-1111-4111-8111-111111111005', '11111111-1111-4111-8111-111111111103', v_elena, v_lib, CURRENT_DATE - 24, CURRENT_DATE - 10, NULL, 0, 'Overdue'),
    ('22222222-2222-4222-8222-222222222204', 'c1111111-1111-4111-8111-111111111009', '11111111-1111-4111-8111-111111111106', v_maya, v_admin, CURRENT_DATE - 7, CURRENT_DATE + 7, NULL, 0, 'Active'),
    ('22222222-2222-4222-8222-222222222205', 'c1111111-1111-4111-8111-111111111001', '11111111-1111-4111-8111-111111111101', v_soren, v_lib, CURRENT_DATE - 60, CURRENT_DATE - 46, CURRENT_DATE - 48, 0, 'Returned'),
    ('22222222-2222-4222-8222-222222222206', 'c1111111-1111-4111-8111-111111111007', '11111111-1111-4111-8111-111111111104', v_maya, v_lib, CURRENT_DATE - 45, CURRENT_DATE - 31, CURRENT_DATE - 33, 0, 'Returned'),
    ('22222222-2222-4222-8222-222222222207', 'c1111111-1111-4111-8111-111111111012', '11111111-1111-4111-8111-111111111108', v_marc, v_lib, CURRENT_DATE - 90, CURRENT_DATE - 76, CURRENT_DATE - 66, 0, 'Returned')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.reservations (id, book_id, member_id, assigned_copy_id, requested_at, expires_at, status)
  VALUES
    ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111102', v_maya, 'c1111111-1111-4111-8111-111111111004', now() - interval '2 days', now() + interval '2 days', 'ReadyForPickup'),
    ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111102', v_elena, NULL, now() - interval '1 day', NULL, 'Queued')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.fines (id, loan_id, member_id, amount, paid_amount, currency, status, assessed_at, settled_at, settled_by, notes)
  VALUES
    ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222203', v_elena, 4.50, 0.00, 'USD', 'Unpaid', now(), NULL, NULL, 'Auto-assessed overdue fine (10 days past due)'),
    ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222207', v_marc, 4.50, 4.50, 'USD', 'Paid', now() - interval '65 days', now() - interval '64 days', v_lib, 'Paid at desk in full.')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.reading_lists (member_id, book_id)
  VALUES
    (v_maya, '11111111-1111-4111-8111-111111111101'),
    (v_maya, '11111111-1111-4111-8111-111111111103')
  ON CONFLICT (member_id, book_id) DO NOTHING;
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  NULL;
END $$;
