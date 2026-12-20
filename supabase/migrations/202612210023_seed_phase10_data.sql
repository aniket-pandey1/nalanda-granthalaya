-- Migration 023: Idempotent Seed Data for Phase 10 Features
-- Proxy Authorizations, Article Scan-on-Demand, POS Register Shift,
-- Conservation Vault Telemetry & Scholarly URL Link-Rot Audits.

INSERT INTO public.proxy_authorizations (id, patron_id, proxy_member_id, proxy_name, pickup_token, can_checkout, can_pickup_holds, expires_at, is_active)
SELECT
  'ea100000-0000-4000-8000-000000000001',
  m1.id,
  COALESCE(m2.id, m1.id),
  COALESCE(m2.full_name, 'Meera Nair (Library Desk)') || ' (Authorized Proxy)',
  'PROXY-9402',
  TRUE,
  TRUE,
  CURRENT_DATE + 90,
  TRUE
FROM public.members m1
LEFT JOIN public.members m2 ON m2.role IN ('librarian', 'admin') AND m2.id <> m1.id
ORDER BY m1.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.article_requests (id, book_id, member_id, member_name, chapter_or_article, page_range, purpose, status, scan_url, expires_at)
SELECT
  'ea200000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111108',
  m.id,
  m.full_name,
  'Book I, Ch. 2: Enumeration of the Sciences',
  'pp. 12-28',
  'Comparative political economy seminar excerpt',
  'Ready',
  'https://archive.org/details/arthashastra-excerpt-demo',
  CURRENT_DATE + 7
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pos_shifts (id, register_name, staff_id, staff_name, opening_float, cash_collected, upi_collected, card_collected, expected_closing_cash, variance, status, notes)
SELECT
  'ea300000-0000-4000-8000-000000000001',
  'Main Circulation Desk Till #1',
  m.id,
  m.full_name,
  1000.00,
  250.00,
  480.00,
  0.00,
  1250.00,
  0.00,
  'Open',
  'Morning circulation counter shift'
FROM public.members m
WHERE m.role IN ('librarian', 'admin')
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.conservation_treatments (id, book_id, treatment_type, vault_temp_c, vault_rh_pct, condition_before, condition_after, technician, notes)
SELECT
  'ea400000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111108',
  'MylarEncapsulation',
  19.4,
  44.0,
  'Edge foxing & loose endpaper',
  'Acid-free polyester sleeve stabilized',
  'Conservator R. Deshmukh',
  'Stored in ASHRAE Class AA Rare Vault Rack 2.'
WHERE EXISTS (SELECT 1 FROM public.books WHERE id = '11111111-1111-4111-8111-111111111108')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.link_rot_audits (id, source_type, source_id, url, http_status, wayback_snapshot_url, wayback_timestamp, status)
VALUES (
  'ea500000-0000-4000-8000-000000000001',
  'Book',
  '11111111-1111-4111-8111-111111111102',
  'https://dataintensive.net/',
  200,
  'https://web.archive.org/web/20260101000000/https://dataintensive.net/',
  '20260101000000',
  'Healthy'
)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
