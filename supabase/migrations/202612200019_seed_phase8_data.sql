-- Migration 019: Idempotent Seed Data for Phase 8 Features
-- Holiday Closure Calendar, Book Club Kit & Museum Pass Equipment, Notice Templates,
-- PRONOM PUIDs, Software Heritage SWHID & NISO TRACE AI Telemetry.

INSERT INTO public.library_holidays (id, holiday_date, title, branch, is_recurring_yearly, closed_weekday)
VALUES
  ('e8000000-0000-4000-8000-000000000001', '2026-01-26', 'Republic Day National Holiday', 'All', TRUE, NULL),
  ('e8000000-0000-4000-8000-000000000002', '2026-08-15', 'Independence Day National Holiday', 'All', TRUE, NULL),
  ('e8000000-0000-4000-8000-000000000003', '2026-10-02', 'Gandhi Jayanti Public Closure', 'All', TRUE, NULL),
  ('e8000000-0000-4000-8000-000000000004', '2026-12-25', 'Winter Break Holiday', 'All', TRUE, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.equipment_items (id, asset_code, name, category, branch, condition, status, max_loan_hours, requires_waiver, waiver_template, kind, kit_contents, next_maintenance_due, notes)
VALUES
  (
    'e8100000-0000-4000-8000-000000000001',
    'KIT-CLUB-01',
    'Book Club in a Bag: Indian Classics Canvas Tote',
    'BookClubKit',
    'Main Branch',
    'Good',
    'Available',
    336,
    FALSE,
    '',
    'BookClubKit',
    ARRAY['8x Paperback Reading Copies', 'Printed Moderator Discussion Prompt Booklet', 'Bookmarks & Large-Print Glossary'],
    '2027-02-01',
    '14-day multi-copy neighborhood reading circle bag.'
  ),
  (
    'e8100000-0000-4000-8000-000000000002',
    'PASS-MUSEUM-01',
    'National Crafts & Science Museum Family Entry Pass',
    'MuseumPass',
    'Main Branch',
    'New',
    'Available',
    72,
    FALSE,
    '',
    'MuseumPass',
    ARRAY['Admits 2 Adults + 3 Youth Visitors', 'Priority Heritage Gallery Entry Card'],
    NULL,
    'Returnable cultural pass lending card.'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.notice_templates (id, template_key, subject_template, body_template, channel, is_active)
VALUES
  (
    'e8200000-0000-4000-8000-000000000001',
    'hold_ready',
    'Hold Ready for Pickup: {{book_title}}',
    'Dear {{patron_name}}, copy {{copy_code}} of "{{book_title}}" is held at {{branch}} Desk until {{expires_at}}.',
    'Email',
    TRUE
  ),
  (
    'e8200000-0000-4000-8000-000000000002',
    'pre_due_courtesy',
    'Courtesy Reminder: {{book_title}} due {{due_date}}',
    'Namaste {{patron_name}}, your loan of "{{book_title}}" is due on {{due_date}}. Renew online in My Library.',
    'Email',
    TRUE
  ),
  (
    'e8200000-0000-4000-8000-000000000003',
    'overdue_notice',
    'Overdue Notice: Please return {{book_title}}',
    'Dear {{patron_name}}, "{{book_title}}" passed due date {{due_date}}. Closed library holidays are exempt from daily fines.',
    'InApp',
    TRUE
  )
ON CONFLICT (template_key) DO NOTHING;

UPDATE public.repository_items
SET swhid = 'swh:1:dir:d198bc9d7a6bcf6db04f476d29314f157507d505'
WHERE doi = '10.5281/zenodo.1492026';

UPDATE public.preservation_objects
SET
  pronom_puid = 'fmt/18',
  format_risk = 'Watch',
  normalization_target = 'PDF/A-2b (fmt/477)'
WHERE mime_type = 'application/pdf';

INSERT INTO public.ai_provenance_telemetry (id, event_type, book_id, repository_item_id, query_topic, verification_grade)
SELECT
  'e8300000-0000-4000-8000-000000000001',
  'Cited',
  (SELECT id FROM public.books WHERE id = '11111111-1111-4111-8111-111111111102'),
  (SELECT id FROM public.repository_items ORDER BY created_at ASC LIMIT 1),
  'Distributed systems consensus & Raft state machines',
  'Exact'
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
