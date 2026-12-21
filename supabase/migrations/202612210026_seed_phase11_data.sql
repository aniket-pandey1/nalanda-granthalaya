-- Migration 026: Idempotent Seed Data for Phase 11 Global Standards & Operations

UPDATE public.books
SET
  bookplate_donor = 'Prof. D. D. Kosambi Memorial Endowment',
  bookplate_endowment = 'Classical Indology & Governance Fund',
  openaire_grant_id = 'EC-HORIZON-2026-NAL-101'
WHERE id = '11111111-1111-4111-8111-111111111108'
  AND bookplate_donor = '';

INSERT INTO public.patron_incidents (id, patron_label, category, severity, description, status, reported_by)
VALUES (
  'f1100000-0000-4000-8000-000000000001',
  'Visitor #409 (Main Reading Hall)',
  'Conduct',
  'Low',
  'Repeated mobile speaker audio in Silent Study Wing B; verbal reminder issued.',
  'Resolved',
  'Meera Nair'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.shift_handovers (id, shift_label, staff_name, bookdrop_swept, lockers_audited, unreturned_keys_count, pinned_note)
VALUES (
  'f1200000-0000-4000-8000-000000000001',
  'Morning Opening (08:30–14:00)',
  'Meera Nair',
  TRUE,
  TRUE,
  0,
  'Exterior bookdrop cleared (14 returns); Reading Room C projector recalibrated.'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.diy_memory_lab_bookings (id, member_id, member_name, station_name, media_format, booking_date, slot, usb_checklist_confirmed, status)
SELECT
  'f1300000-0000-4000-8000-000000000001',
  m.id,
  m.full_name,
  'Memory Lab Station 1 · VHS / MiniDV Transfer Deck',
  'VHS-to-MP4',
  CURRENT_DATE + 2,
  'Afternoon',
  TRUE,
  'Confirmed'
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.serial_routing_lists (id, subscription_id, journal_title, issue_label, subscribers, current_holder_idx)
SELECT
  'f1400000-0000-4000-8000-000000000001',
  s.id,
  s.title,
  format('Vol. %s, No. %s', s.volume, s.issue_number),
  '["Prof. A. Kulkarni (CS)", "Dr. R. Subramanian (DL)", "Periodicals Display Rack"]'::jsonb,
  0
FROM public.serial_subscriptions s
ORDER BY s.created_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.alternative_format_requests (id, book_id, member_id, member_name, requested_format, sugamya_reference, status, download_url)
SELECT
  'f1500000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111106',
  m.id,
  m.full_name,
  'DAISY_Audio',
  'DFI-MARRAKESH-2026-08',
  'Ready',
  'https://aniket-pandey1.github.io/nalanda-granthalaya/#catalog'
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.bulk_edit_profiles (id, profile_name, target_type, query_filter, target_field, new_value)
VALUES (
  'f1600000-0000-4000-8000-000000000001',
  'Reference Shelf Hold Block',
  'Books',
  'Reference',
  'shelving_hold_policy',
  'ReferenceBlocked'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.preservation_trains (id, train_name, book_id, stage, technician, notes)
SELECT
  'f1700000-0000-4000-8000-000000000001',
  'Sanskrit Palm-Leaf & Cloth Rebind Batch #4',
  '11111111-1111-4111-8111-111111111108',
  'Bindery',
  'Conservator R. Deshmukh',
  'Spine sewing & acid-free buckram boards in progress.'
WHERE EXISTS (SELECT 1 FROM public.books WHERE id = '11111111-1111-4111-8111-111111111108')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.equipment_bundles (id, bundle_name, equipment_ids, notes)
VALUES (
  'f1800000-0000-4000-8000-000000000001',
  'Seminar Presentation Kit (Projector + HDMI + Wireless Mic)',
  ARRAY['e9111111-1111-4111-8111-111111111101']::uuid[],
  'Verify laser lens cap and USB-C dongle upon return.'
)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
