-- Seed Data for Local Supabase Development (`supabase db reset`)
-- Default Library Settings Singleton
INSERT INTO public.library_settings (
  id, library_name, library_tagline, loan_period_days, max_active_loans,
  max_renewals, grace_period_days, daily_fine_rate, max_fine_cap,
  max_unpaid_fine_threshold, hold_expiry_hours, reminder_days_before_due, currency
)
VALUES (
  1,
  'Nalanda Granthalaya',
  'Sarva-Janata Gyan Sangrah · GitHub Pages + Supabase PostgreSQL',
  14, 5, 2, 1, 5.00, 250.00, 100.00, 48, 2, 'INR'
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
    '', '005.133 BLO', 650.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111102', '9781449373320', '1449373321',
    'Designing Data-Intensive Applications', ARRAY['Martin Kleppmann'], 'O''Reilly Media', 2017, '1st Edition',
    ARRAY['Computer Science', 'Distributed Systems'], ARRAY['databases', 'consensus', 'streaming', 'architecture'],
    'English', 'Paperback',
    'Deep architectural principles behind modern scalable databases, replication, partitioning, batch processing, and stream systems.',
    '', '005.74 KLE', 799.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111103', '9788173711466', '8173711461',
    'Wings of Fire: An Autobiography', ARRAY['A.P.J. Abdul Kalam', 'Arun Tiwari'], 'Universities Press India', 1999, '1st Edition',
    ARRAY['Jeevani (Biography)', 'Vigyan (Science)'], ARRAY['isro', 'aerospace', 'rameswaram', 'inspiration'],
    'English', 'Paperback',
    'Dr. A.P.J. Abdul Kalam chronicles his journey from Rameswaram to leading India''s indigenous space and missile programmes.',
    '', '629.4 KAL', 350.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111104', '9788185986173', '8185986177',
    'Malgudi Days', ARRAY['R.K. Narayan'], 'Indian Thought Publications', 1943, 'Classic Edition',
    ARRAY['Sahitya (Fiction)', 'Classics'], ARRAY['malgudi', 'short-stories', 'indian-literature'],
    'English', 'Paperback',
    'Beloved collection of short stories set in the fictional South Indian town of Malgudi, capturing everyday humor, warmth, and humanity.',
    '', '823.912 NAR', 295.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111105', '9788126711581', '8126711582',
    'Godaan (गोदान)', ARRAY['Munshi Premchand'], 'Rajkamal Prakashan', 1936, 'Samagra Sanskaran',
    ARRAY['Sahitya (Fiction)', 'Classics'], ARRAY['hindi', 'upanyas', 'hori', 'gramin-bharat'],
    'Hindi', 'Hardcover',
    'Munshi Premchand ka kaljayi Hindi upanyas, jo kisan Hori ke sangharsh, maryada aur samajik yatharth ki marmik katha prastut karta hai.',
    '', '891.433 PRE', 320.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111106', '9780143031031', '0143031031',
    'The Discovery of India', ARRAY['Jawaharlal Nehru'], 'Penguin India', 1946, 'Centenary Edition',
    ARRAY['Itihas (History)', 'Darshan (Philosophy)'], ARRAY['bharat', 'civilization', 'heritage'],
    'English', 'Hardcover',
    'Written during imprisonment at Ahmednagar Fort, exploring India''s philosophical traditions, cultural synthesis, and historical continuity.',
    '', '954 NEH', 599.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111107', '9788171673407', '8171673406',
    'Gitanjali (गीतांजलि)', ARRAY['Rabindranath Tagore'], 'Rupa Publications', 1912, 'Nobel Edition',
    ARRAY['Kavya (Poetry)', 'Darshan (Philosophy)'], ARRAY['bengali', 'nobel-prize', 'santiniketan'],
    'Bengali', 'Paperback',
    'Song offerings of devotion, nature, and inner freedom by Gurudev Rabindranath Tagore, winner of the 1913 Nobel Prize in Literature.',
    '', '891.441 TAG', 250.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111108', '9780140446036', '0140446036',
    'The Arthashastra (अर्थशास्त्र)', ARRAY['Kautilya', 'L.N. Rangarajan'], 'Penguin Classics India', 1992, 'Annotated Edition',
    ARRAY['Arthashastra (Economics)', 'Darshan (Philosophy)'], ARRAY['statecraft', 'sanskrit', 'governance'],
    'Sanskrit', 'Paperback',
    'Ancient Indian treatise on statecraft, public finance, law, diplomacy, and economic policy attributed to Acharya Kautilya.',
    '', '320.5 KAU', 499.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111109', '9780262033848', '0262033844',
    'Introduction to Algorithms', ARRAY['Thomas H. Cormen', 'Charles E. Leiserson', 'Ronald L. Rivest', 'Clifford Stein'], 'MIT Press', 2009, '3rd Edition',
    ARRAY['Computer Science', 'Ganit (Mathematics)'], ARRAY['algorithms', 'data-structures', 'graph-theory'],
    'English', 'Reference',
    'Rigorous reference text covering sorting, dynamic programming, graph algorithms, NP-completeness, and amortized analysis.',
    '', '005.1 COR', 950.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111110', '9780143417248', '014341724X',
    'Train to Pakistan', ARRAY['Khushwant Singh'], 'Penguin Books India', 1956, 'Golden Jubilee Edition',
    ARRAY['Sahitya (Fiction)', 'Itihas (History)'], ARRAY['punjab', '1947', 'historical-fiction'],
    'English', 'Audiobook',
    'Set in the quiet border village of Mano Majra in 1947, exploring human courage and compassion amidst the Partition.',
    '', '823.914 SIN', 340.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111111', '9788183220057', '8183220053',
    'Chanakya Neeti (चाणक्य नीति)', ARRAY['Acharya Chanakya'], 'Diamond Pocket Books', 2005, 'Bilingual Edition',
    ARRAY['Darshan (Philosophy)', 'Niti Shastra'], ARRAY['wisdom', 'ethics', 'leadership'],
    'Hindi', 'Hardcover',
    'Aphorisms on practical wisdom, disciplined conduct, governance, and ethical decision-making with Sanskrit shlokas and Hindi commentary.',
    '', '181.4 CHA', 275.00, FALSE
  ),
  (
    '11111111-1111-4111-8111-111111111112', '9781593279509', '1593279507',
    'Eloquent JavaScript', ARRAY['Marijn Haverbeke'], 'No Starch Press', 2018, '3rd Edition',
    ARRAY['Computer Science', 'Web Development'], ARRAY['javascript', 'typescript', 'browser'],
    'English', 'Ebook',
    'A modern introduction to programming in JavaScript covering higher-order functions, asynchronous workflows, and browser APIs.',
    '', '005.2762 HAV', 550.00, FALSE
  )
ON CONFLICT (id) DO NOTHING;

-- Multi-Copy Inventory (16 Copies)
INSERT INTO public.copies (id, copy_code, book_id, barcode, shelf_location, condition, status, acquired_at, notes)
VALUES
  ('c1111111-1111-4111-8111-111111111001', 'PRATI-1001', '11111111-1111-4111-8111-111111111101', '9780134685991-01', 'Manzil 2 · Tantragyan Kaksh · A3', 'Good', 'Available', '2026-01-12', ''),
  ('c1111111-1111-4111-8111-111111111002', 'PRATI-1002', '11111111-1111-4111-8111-111111111101', '9780134685991-02', 'Manzil 2 · Tantragyan Kaksh · A3', 'New', 'CheckedOut', '2026-02-05', ''),
  ('c1111111-1111-4111-8111-111111111003', 'PRATI-1003', '11111111-1111-4111-8111-111111111102', '9781449373320-01', 'Manzil 2 · Tantragyan Kaksh · B1', 'Good', 'CheckedOut', '2026-01-15', 'Adhik maang wali pustak'),
  ('c1111111-1111-4111-8111-111111111004', 'PRATI-1004', '11111111-1111-4111-8111-111111111102', '9781449373320-02', 'Manzil 2 · Tantragyan Kaksh · B1', 'Fair', 'Reserved', '2026-01-15', 'Granthpal patal par surakshit'),
  ('c1111111-1111-4111-8111-111111111005', 'PRATI-1005', '11111111-1111-4111-8111-111111111103', '9788173711466-01', 'Manzil 1 · Jeevani Khand · C4', 'Good', 'CheckedOut', '2026-02-02', ''),
  ('c1111111-1111-4111-8111-111111111006', 'PRATI-1006', '11111111-1111-4111-8111-111111111103', '9788173711466-02', 'Manzil 1 · Jeevani Khand · C4', 'New', 'Available', '2026-03-01', ''),
  ('c1111111-1111-4111-8111-111111111007', 'PRATI-1007', '11111111-1111-4111-8111-111111111104', '9788185986173-01', 'Manzil 1 · Bharatiya Sahitya · D2', 'Good', 'Available', '2026-02-12', ''),
  ('c1111111-1111-4111-8111-111111111008', 'PRATI-1008', '11111111-1111-4111-8111-111111111105', '9788126711581-01', 'Manzil 1 · Hindi Sahitya · A8', 'Good', 'Available', '2026-03-05', ''),
  ('c1111111-1111-4111-8111-111111111009', 'PRATI-1009', '11111111-1111-4111-8111-111111111106', '9780143031031-01', 'Manzil 3 · Itihas Vibhag · H2', 'New', 'CheckedOut', '2026-03-21', ''),
  ('c1111111-1111-4111-8111-111111111010', 'PRATI-1010', '11111111-1111-4111-8111-111111111106', '9780143031031-02', 'Manzil 3 · Itihas Vibhag · H2', 'Damaged', 'Maintenance', '2026-03-21', 'Jild marammat chal rahi hai'),
  ('c1111111-1111-4111-8111-111111111011', 'PRATI-1011', '11111111-1111-4111-8111-111111111107', '9788171673407-01', 'Manzil 1 · Kavya Sangrah · C6', 'Good', 'Available', '2026-04-03', ''),
  ('c1111111-1111-4111-8111-111111111012', 'PRATI-1012', '11111111-1111-4111-8111-111111111108', '9780140446036-01', 'Manzil 3 · Darshan Khand · P1', 'Good', 'Available', '2026-04-19', ''),
  ('c1111111-1111-4111-8111-111111111013', 'PRATI-1013', '11111111-1111-4111-8111-111111111109', '9780262033848-01', 'Manzil 2 · Sandarbh Patal · R1', 'New', 'Available', '2026-05-06', 'Pathan kaksh prati'),
  ('c1111111-1111-4111-8111-111111111014', 'PRATI-1014', '11111111-1111-4111-8111-111111111110', '9780143417248-01', 'Digital Sangrah · Shravya-04', 'New', 'Available', '2026-06-14', ''),
  ('c1111111-1111-4111-8111-111111111015', 'PRATI-1015', '11111111-1111-4111-8111-111111111111', '9788183220057-01', 'Manzil 3 · Niti Khand · W3', 'New', 'Available', '2026-07-02', ''),
  ('c1111111-1111-4111-8111-111111111016', 'PRATI-1016', '11111111-1111-4111-8111-111111111112', '9781593279509-01', 'Digital Sangrah · E-Pustak-12', 'New', 'Available', '2026-08-20', '')
ON CONFLICT (id) DO NOTHING;

-- Local Auth + Member Circulation Seed (safe when executed with supabase db reset / postgres role)
DO $$
DECLARE
  v_admin UUID := 'a0000000-0000-4000-8000-000000000001';
  v_lib   UUID := 'a0000000-0000-4000-8000-000000000002';
  v_ananya UUID := 'a0000000-0000-4000-8000-000000000003';
  v_vikram UUID := 'a0000000-0000-4000-8000-000000000004';
  v_meera  UUID := 'a0000000-0000-4000-8000-000000000005';
  v_kabir  UUID := 'a0000000-0000-4000-8000-000000000006';
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    ('00000000-0000-0000-0000-000000000000', v_admin,  'authenticated', 'authenticated', 'arundhati@nalanda.in', extensions.crypt('AdminPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Arundhati Deshmukh"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_lib,    'authenticated', 'authenticated', 'raghav@nalanda.in',    extensions.crypt('Librarian123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Raghavendra Kulkarni"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_ananya, 'authenticated', 'authenticated', 'ananya@nalanda.in',    extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Ananya Iyer"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_vikram, 'authenticated', 'authenticated', 'vikram@nalanda.in',    extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Vikramaditya Rao"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_meera,  'authenticated', 'authenticated', 'meera@nalanda.in',     extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Meera Chatterjee"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', v_kabir,  'authenticated', 'authenticated', 'kabir@nalanda.in',     extensions.crypt('Patron123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Kabir Malhotra"}', now(), now(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.members SET member_code = 'SADASYA-001', full_name = 'Arundhati Deshmukh', role = 'admin', status = 'Active', max_loans_override = 10, github_username = 'arundhati-admin' WHERE id = v_admin;
  UPDATE public.members SET member_code = 'SADASYA-002', full_name = 'Raghavendra Kulkarni', role = 'librarian', status = 'Active', max_loans_override = 8, github_username = 'raghav-granthpal' WHERE id = v_lib;
  UPDATE public.members SET member_code = 'SADASYA-003', full_name = 'Ananya Iyer', role = 'patron', status = 'Active', github_username = 'ananya-pathak' WHERE id = v_ananya;
  UPDATE public.members SET member_code = 'SADASYA-004', full_name = 'Vikramaditya Rao', role = 'patron', status = 'Active', github_username = 'vikram-pathak' WHERE id = v_vikram;
  UPDATE public.members SET member_code = 'SADASYA-005', full_name = 'Meera Chatterjee', role = 'patron', status = 'Active', github_username = 'meera-lekhika' WHERE id = v_meera;
  UPDATE public.members SET member_code = 'SADASYA-006', full_name = 'Kabir Malhotra', role = 'patron', status = 'Suspended', github_username = 'kabir-sadasya' WHERE id = v_kabir;

  INSERT INTO public.loans (id, copy_id, book_id, member_id, issued_by, checkout_date, due_date, returned_date, renewal_count, status)
  VALUES
    ('22222222-2222-4222-8222-222222222201', 'c1111111-1111-4111-8111-111111111002', '11111111-1111-4111-8111-111111111101', v_ananya, v_lib, CURRENT_DATE - 10, CURRENT_DATE + 4, NULL, 0, 'Active'),
    ('22222222-2222-4222-8222-222222222202', 'c1111111-1111-4111-8111-111111111003', '11111111-1111-4111-8111-111111111102', v_vikram, v_lib, CURRENT_DATE - 11, CURRENT_DATE + 3, NULL, 1, 'Active'),
    ('22222222-2222-4222-8222-222222222203', 'c1111111-1111-4111-8111-111111111005', '11111111-1111-4111-8111-111111111103', v_meera, v_lib, CURRENT_DATE - 24, CURRENT_DATE - 10, NULL, 0, 'Overdue'),
    ('22222222-2222-4222-8222-222222222204', 'c1111111-1111-4111-8111-111111111009', '11111111-1111-4111-8111-111111111106', v_ananya, v_admin, CURRENT_DATE - 7, CURRENT_DATE + 7, NULL, 0, 'Active'),
    ('22222222-2222-4222-8222-222222222205', 'c1111111-1111-4111-8111-111111111001', '11111111-1111-4111-8111-111111111101', v_vikram, v_lib, CURRENT_DATE - 60, CURRENT_DATE - 46, CURRENT_DATE - 48, 0, 'Returned'),
    ('22222222-2222-4222-8222-222222222206', 'c1111111-1111-4111-8111-111111111007', '11111111-1111-4111-8111-111111111104', v_ananya, v_lib, CURRENT_DATE - 45, CURRENT_DATE - 31, CURRENT_DATE - 33, 0, 'Returned'),
    ('22222222-2222-4222-8222-222222222207', 'c1111111-1111-4111-8111-111111111012', '11111111-1111-4111-8111-111111111108', v_kabir, v_lib, CURRENT_DATE - 90, CURRENT_DATE - 76, CURRENT_DATE - 66, 0, 'Returned')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.reservations (id, book_id, member_id, assigned_copy_id, requested_at, expires_at, status)
  VALUES
    ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111102', v_ananya, 'c1111111-1111-4111-8111-111111111004', now() - interval '2 days', now() + interval '2 days', 'ReadyForPickup'),
    ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111102', v_meera, NULL, now() - interval '1 day', NULL, 'Queued')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.fines (id, loan_id, member_id, amount, paid_amount, currency, status, assessed_at, settled_at, settled_by, notes)
  VALUES
    ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222203', v_meera, 45.00, 0.00, 'INR', 'Unpaid', now(), NULL, NULL, 'Vilambit shulk (10 din vilamb)'),
    ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222207', v_kabir, 45.00, 45.00, 'INR', 'Paid', now() - interval '65 days', now() - interval '64 days', v_lib, 'Granthpal patal par poora bhugtan.')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.reading_lists (member_id, book_id)
  VALUES
    (v_ananya, '11111111-1111-4111-8111-111111111101'),
    (v_ananya, '11111111-1111-4111-8111-111111111103')
  ON CONFLICT (member_id, book_id) DO NOTHING;
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  NULL;
END $$;
