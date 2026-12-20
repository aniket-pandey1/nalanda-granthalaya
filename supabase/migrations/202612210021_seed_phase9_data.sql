-- Migration 021: Idempotent Seed Data for Phase 9 Features
-- Concept DOIs, Repository Version Lineage, Sample Reading Room Call Slip & DPDP Consent Defaults.

UPDATE public.repository_items
SET
  concept_doi = '10.5281/zenodo.1492025',
  version_number = 1,
  version_notes = 'Initial peer-reviewed preprint & RRF benchmark bundle.',
  retraction_status = 'Clear'
WHERE doi = '10.5281/zenodo.1492026';

INSERT INTO public.reading_room_calls (id, member_id, member_name, book_id, call_number, table_assignment, status, purpose, scheduled_date)
SELECT
  'e9100000-0000-4000-8000-000000000001',
  m.id,
  m.full_name,
  (SELECT id FROM public.books WHERE id = '11111111-1111-4111-8111-111111111108'),
  '320.50954 KAU',
  'Reading Room Table R-2',
  'Paged',
  'Examine Sanskrit commentary folio bindings',
  CURRENT_DATE + 1
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.patron_consent_records (id, member_id, purpose, granted)
SELECT
  'e9200000-0000-4000-8000-000000000001',
  m.id,
  'email_alerts',
  TRUE
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (member_id, purpose) DO NOTHING;

NOTIFY pgrst, 'reload schema';
