-- Migration 017: Idempotent Seed Data for Phase 7 Capabilities
-- Seeds Series sequences, Local Contexts TK/BC Labels, Memento links, Make Data Count metrics,
-- Subject Research Guides, COAR Notify LDN Inbox items, Reference Tickets & Web Archive QA entries.

UPDATE public.books
SET
  series_name = 'Systems Engineering Canon',
  series_position = 1,
  external_link_health = 'Healthy'
WHERE id = '11111111-1111-4111-8111-111111111101';

UPDATE public.books
SET
  series_name = 'Systems Engineering Canon',
  series_position = 2,
  external_link_health = 'Healthy'
WHERE id = '11111111-1111-4111-8111-111111111102';

UPDATE public.books
SET
  series_name = 'Systems Engineering Canon',
  series_position = 3,
  external_link_health = 'Healthy',
  memento_url = 'https://web.archive.org/web/20260101000000/https://eloquentjavascript.net/'
WHERE id = '11111111-1111-4111-8111-111111111112';

UPDATE public.books
SET
  series_name = 'Classical Indian Polity & Wisdom',
  series_position = 1,
  tk_labels = ARRAY['TK A', 'TK NC']
WHERE id = '11111111-1111-4111-8111-111111111108';

UPDATE public.books
SET
  series_name = 'Classical Indian Polity & Wisdom',
  series_position = 2,
  tk_labels = ARRAY['TK A', 'TK C']
WHERE id = '11111111-1111-4111-8111-111111111111';

UPDATE public.oral_histories
SET tk_labels = ARRAY['TK A', 'TK C']
WHERE id = 'dddd1111-1111-4111-8111-111111111101';

UPDATE public.archival_ead_nodes
SET tk_labels = ARRAY['TK A', 'TK NC']
WHERE collection_code = 'ARC-NAL-01';

UPDATE public.repository_items
SET
  views_count = 142,
  downloads_count = 38,
  tk_labels = ARRAY['TK A'],
  scholix_links = '[{"targetIdentifier":"10.1145/3539618.3591642","relationshipType":"Cites","dataOrigin":"primary_data"}]'::jsonb
WHERE doi = '10.5281/zenodo.1492026';

INSERT INTO public.subject_guides (id, slug, title, subject_area, curator_name, summary, featured_book_ids, external_links, is_published)
VALUES
  (
    'aa000000-0000-4000-8000-000000000001',
    'gate-cs-systems-path',
    'GATE CS & Distributed Systems Research Path',
    'Computer Science',
    'Raghavendra Kulkarni',
    'Core reference path linking Effective Java, DDIA, CLRS Algorithms, and GATE archive papers.',
    ARRAY[
      '11111111-1111-4111-8111-111111111101'::uuid,
      '11111111-1111-4111-8111-111111111102'::uuid,
      '11111111-1111-4111-8111-111111111109'::uuid
    ],
    '[{"label":"INFLIBNET e-PG Pathshala CS","url":"https://epgp.inflibnet.ac.in/"},{"label":"MIT OpenCourseWare 6.824","url":"https://pdos.csail.mit.edu/6.824/"}]'::jsonb,
    TRUE
  ),
  (
    'aa000000-0000-4000-8000-000000000002',
    'indian-statecraft-oral-heritage',
    'Indian Polity, Ethical Philosophy & Archival Manuscripts',
    'History & Philosophy',
    'Arundhati Deshmukh',
    'Bilingual Sanskrit/Hindi treatises paired with Oral History WebVTT records and Local Contexts labels.',
    ARRAY[
      '11111111-1111-4111-8111-111111111108'::uuid,
      '11111111-1111-4111-8111-111111111111'::uuid,
      '11111111-1111-4111-8111-111111111106'::uuid
    ],
    '[{"label":"National Digital Library of India","url":"https://ndl.iitkgp.ac.in/"},{"label":"Local Contexts TK/BC Notices","url":"https://localcontexts.org/"}]'::jsonb,
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.coar_notifications (id, notification_id, direction, pattern, origin_inbox, target_inbox, object_uri, repository_item_id, status, payload)
VALUES (
  'bb000000-0000-4000-8000-000000000001',
  'urn:uuid:coar-notify-seed-01',
  'Inbound',
  'Offer / Peer Review Action',
  'https://prereview.org/coar-inbox',
  'https://mlvmhcctpmxxqupsdtvn.supabase.co/functions/v1/coar-notify',
  'https://doi.org/10.5281/zenodo.1492026',
  'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
  'Received',
  '{"@context":["https://www.w3.org/ns/activitystreams","https://coar-notify.net"],"type":["Offer","coar-notify:ReviewAction"]}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.web_archive_qa (id, title, source_url, memento_url, wacz_checksum, qa_grade, link_health, qa_notes, reviewer_name)
VALUES (
  'cc000000-0000-4000-8000-000000000001',
  'Eloquent JavaScript Open Web Book Snapshot',
  'https://eloquentjavascript.net/',
  'https://web.archive.org/web/20260101000000/https://eloquentjavascript.net/',
  'sha256:9f86d081884c7d659a2feaa0c55ad015',
  'Excellent',
  'Healthy',
  'Verified full-text HTML exercises and SVGs inside WACZ replay.',
  'Raghavendra Kulkarni'
)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
