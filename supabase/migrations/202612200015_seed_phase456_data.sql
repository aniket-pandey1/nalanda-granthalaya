-- Migration 015: Idempotent Seed Data for Phase 4-6 Capabilities
-- Seeds rich realistic data for: A11y 1.1, LRM, SMIL, Print Page Map, OCR Folio Boxes, Historical Map GCPs,
-- Floating & Seed Library copies, Oral Histories (WebVTT), EAD3 Archival Tree, ERM/KBART/COUNTER, PREMIS Fixity & Makerspace Tools.

-- 1. Enrich Starter Books with A11y 1.1, Print Page Maps, OCR Folios, SMIL Overlay & Map Tie-Points
UPDATE public.books
SET
  page_list_count = 240,
  lrm_work_uri = 'https://nalanda-library.org/lrm/work/effective-java',
  lrm_expression_notes = 'English 3rd Revised Expression with Java 8-17 Concurrency & Streams Items',
  ocr_pages = '[{"page":1,"text":"Item 1: Consider static factory methods instead of constructors. Distributed systems libraries value clarity and immutability.","boxes":[{"x":12,"y":18,"w":18,"h":5,"text":"factory"},{"x":34,"y":18,"w":22,"h":5,"text":"constructors"},{"x":14,"y":36,"w":20,"h":5,"text":"Distributed"},{"x":40,"y":36,"w":24,"h":5,"text":"immutability"}]}]'::jsonb,
  print_page_map = '[{"printPage":"i","cfi":"/6/2!/4/2","label":"Preface"},{"printPage":"1","cfi":"/6/4!/4/2","label":"Chapter 1: Creating and Destroying Objects"},{"printPage":"117","cfi":"/6/8!/4/2","label":"Chapter 5: Generics & Type Safety"}]'::jsonb
WHERE id = '11111111-1111-4111-8111-111111111101';

UPDATE public.books
SET
  page_list_count = 611,
  lrm_work_uri = 'https://nalanda-library.org/lrm/work/ddia-kleppmann',
  lrm_expression_notes = 'First English Authoritative Expression · Distributed Systems Canon',
  a11y_schema = '{"accessMode":["textual","visual"],"accessModeSufficient":["textual"],"accessibilityFeature":["structuredNavigation","longDescription","tableOfContents","pageNavigation"],"accessibilityHazard":["none"],"conformsTo":"EPUB Accessibility 1.1 - WCAG 2.1 AA","summary":"Includes complete semantic headings, print-equivalent page-list, and diagram descriptions."}'::jsonb,
  ocr_pages = '[{"page":1,"text":"Chapter 9: Consistency and Consensus. Linearizability, total order broadcast, Raft and Paxos algorithms across replicated logs.","boxes":[{"x":18,"y":24,"w":22,"h":6,"text":"Consensus"},{"x":45,"y":24,"w":20,"h":6,"text":"Linearizability"},{"x":22,"y":44,"w":14,"h":5,"text":"Raft"},{"x":42,"y":44,"w":16,"h":5,"text":"Paxos"}]}]'::jsonb
WHERE id = '11111111-1111-4111-8111-111111111102';

UPDATE public.books
SET
  media_overlay_smil = '<smil xmlns="http://www.w3.org/ns/SMIL"><body id="body1"><par id="p1" data-excerpt="You have to dream before your dreams can come true."><text src="ch1.xhtml#s1"/><audio src="demo-narration" clipBegin="00:00" clipEnd="00:05"/></par><par id="p2" data-excerpt="Great dreams of great dreamers are always transcended."><text src="ch1.xhtml#s2"/><audio src="demo-narration" clipBegin="00:05" clipEnd="00:11"/></par><par id="p3" data-excerpt="Small aim is a crime; have great aim in science and service."><text src="ch1.xhtml#s3"/><audio src="demo-narration" clipBegin="00:11" clipEnd="00:17"/></par></body></smil>',
  georef_gcps = '[{"label":"Rameswaram Observatory Point","pixel":[180,220],"lonLat":[79.3129,9.2876]},{"label":"Thumba Equatorial Launch Pad","pixel":[120,410],"lonLat":[76.8686,8.5322]},{"label":"Chandipur Coastal Range","pixel":[410,160],"lonLat":[87.0189,21.4667]}]'::jsonb
WHERE id = '11111111-1111-4111-8111-111111111103';

-- Seed one unowned PDA Discovery Title (#33) safely
INSERT INTO public.books (
  id, isbn_13, title, authors, publisher, pub_year, edition, genres, tags, language, format,
  synopsis, call_number, replacement_cost, pda_model, pda_preview_count, pda_threshold, lrm_work_uri
)
VALUES (
  '11111111-1111-4111-8111-111111111199',
  '9781098156152',
  'Building High-Trust Digital Archives & Linked Data Portals',
  ARRAY['Elena Subramanian', 'Prakash Iyer'],
  'O''Reilly / Nalanda Open Consortium',
  2025,
  'First Edition',
  ARRAY['Information Retrieval', 'Digital Libraries', 'Linked Data'],
  ARRAY['IIIF', 'OPDS 2.0', 'PREMIS', 'PDA Candidate'],
  'English',
  'Ebook',
  'Patron-Driven Acquisition (PDA) candidate covering IIIF Content Search, BagIt RFC 8493 preservation, COUNTER R5.1 usage harvesting, and accessible EPUB 3 pipelines.',
  '025.04 SUB',
  1450.00,
  'PDA_Unowned',
  2,
  3,
  'https://nalanda-library.org/lrm/work/digital-archives-2025'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Configure Floating Collection flags + Seed Library Packets (#20 & #24)
UPDATE public.copies
SET is_floating = TRUE, transit_status = 'Floating'
WHERE copy_code IN ('COPY-1002', 'COPY-1005');

INSERT INTO public.copies (
  id, book_id, copy_code, barcode, shelf_location, branch, current_branch,
  condition, status, is_floating, transit_status, item_kind, seed_variety, seed_harvest_year, germination_notes
)
VALUES (
  '22222222-2222-4222-8222-222222222291',
  '11111111-1111-4111-8111-111111111103',
  'SEED-MILLETS-01',
  'SEED2026001',
  'Community Seed Cabinet · Main Lobby',
  'Main Granthalaya',
  'Main Granthalaya',
  'New',
  'Available',
  TRUE,
  'Floating',
  'SeedPacket',
  'Ragi Heirloom Finger Millet (Eleusine coracana)',
  2026,
  'Monsoon sowing · 85% germination tested · zero late fines'
)
ON CONFLICT (id) DO NOTHING;

-- 3. Seed Equipment Waivers & Makerspace Tools (#23 & #41)
UPDATE public.equipment_items
SET
  requires_waiver = TRUE,
  waiver_template = 'I agree to inspect battery safety, handle calibrated optical/electronic parts carefully, and notify staff immediately if damaged.',
  is_makerspace_tool = CASE WHEN asset_code = 'EQ-CALC-02' THEN FALSE ELSE TRUE END,
  required_cert = CASE WHEN asset_code = 'EQ-CALC-02' THEN '' ELSE 'Maker-Orientation' END
WHERE asset_code IN ('EQ-CALC-02', 'EQ-KINDLE-01');

INSERT INTO public.equipment_items (
  id, asset_code, name, category, branch, status, max_loan_hours,
  requires_waiver, waiver_template, is_makerspace_tool, required_cert, filament_fee_per_hour, notes
)
VALUES (
  'cccccccc-cccc-4ccc-8ccc-cccccccccc99',
  'EQ-3DPRINT-01',
  'Prusa MK4S 3D Printer & PLA Lab Bay',
  'Makerspace 3D Printer',
  'STEM Annex',
  'Available',
  4,
  TRUE,
  'Makerspace Safety Waiver: Keep enclosure shut during hotend extrusion (215C) and clear the PEI build sheet upon print completion.',
  TRUE,
  'FDM-3D-Safety',
  45.00,
  'Open to certified patrons · INR 45/hr PLA filament charge'
)
ON CONFLICT (asset_code) DO NOTHING;

-- 4. Seed Oral Histories (OHMS WebVTT #10)
INSERT INTO public.oral_histories (
  id, title, interviewee, interviewer, recorded_date, duration_seconds, media_url, vtt_transcript, index_segments, entities, is_published
)
VALUES (
  'dddd1111-1111-4111-8111-111111111101',
  'Building Rural Digital Reading Rooms Across Maharashtra (1998-2025)',
  'Dr. Vasudha Kulkarni',
  'Prof. Raghavendra Rao',
  '2025-11-14',
  1860,
  'https://archive.org/download/testmp3testfile/mpthreetest.mp3',
  E'WEBVTT\n\n00:00:01.000 --> 00:00:08.000\nDr. Kulkarni: Our first village reading room began inside a school veranda in Satara with forty Marathi science paperbacks.\n\n00:00:08.500 --> 00:00:16.000\nProf. Rao: How did you link rural libraries with INFLIBNET and open digital textbooks without reliable fiber?\n\n00:00:16.500 --> 00:00:25.000\nDr. Kulkarni: Local caching servers and offline OPDS bundles changed everything for first-generation college students.',
  '[{"timeSec":1,"title":"Satara Village Reading Room Origins (1998)","summary":"Community-funded Marathi STEM collection"},{"timeSec":8,"title":"Bridging INFLIBNET & Rural Schools","summary":"Low-bandwidth catalog federation challenges"},{"timeSec":16,"title":"Offline OPDS & Student Access","summary":"How local browser caching expanded STEM literacy"}]'::jsonb,
  ARRAY['Satara', 'INFLIBNET', 'OPDS', 'Maharashtra', 'Marathi Literature'],
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 5. Seed Archival EAD3 Hierarchical Tree (#13)
INSERT INTO public.archival_ead_nodes (id, collection_code, parent_id, level, unit_title, unit_date, extent, scope_note, iiif_manifest_url, sort_order)
VALUES
  ('eeee1111-1111-4111-8111-111111111101', 'ARC-NAL-01', NULL, 'collection', 'Nalanda Civic Science & Library Heritage Papers', '1952-2025', '12 archival boxes', 'Administrative correspondence, regional reading movement circulars, and early Indian catalog card specimens.', '', 1),
  ('eeee1111-1111-4111-8111-111111111102', 'ARC-NAL-01', 'eeee1111-1111-4111-8111-111111111101', 'series', 'Series I: Early Colon & Dewey Decimal Catalog Cards', '1952-1978', '4 boxes', 'Hand-typed catalog slips, S.R. Ranganathan Five Laws notes, and vernacular transliteration drafts.', '', 2),
  ('eeee1111-1111-4111-8111-111111111103', 'ARC-NAL-01', 'eeee1111-1111-4111-8111-111111111102', 'folder', 'Folder 1.3: Devanagari Transliteration Manual (MS Draft)', '1964', '28 folios', 'Annotated bilingual Romanization guidelines for multi-script card catalogs.', 'https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json', 3)
ON CONFLICT (id) DO NOTHING;

-- 6. Enrich Existing Repository Item with CRediT Taxonomy & ROR (#29, #38, #39)
UPDATE public.repository_items
SET
  ror_id = 'https://ror.org/02mhbdp94',
  ror_name = 'Indian Institute of Technology Bombay / Academic Consortium',
  citation_count = 14,
  referenced_dois = ARRAY['10.1045/may2015-nelson', '10.1145/3539618.3591642'],
  credit_roles = '[{"name":"Aarav Deshmukh","orcid":"0000-0002-1825-0097","roles":["Conceptualization","Software","Methodology"]},{"name":"Dr. Meera Iyer","orcid":"0000-0001-5109-3700","roles":["Supervision","Writing - Review & Editing"]}]'::jsonb,
  supplements = '[{"name":"rrf_benchmark_results.csv","kind":"csv","previewText":"query_type,ndcg_10,latency_ms\nhybrid_rrf,0.89,41.2\nbm25_only,0.74,18.4\ndense_384,0.81,27.9"},{"name":"evaluation_notes.md","kind":"markdown","previewText":"# Experiment Notes\nTested k=60 RRF fusion across 12,000 bilingual catalog records with zero RLS leakage."}]'::jsonb
WHERE doi = '10.5281/zenodo.1492026';

-- 7. Seed ERM License, KBART Phase III & COUNTER R5.1 (#31, #32)
INSERT INTO public.erm_licenses (
  id, package_name, vendor_name, start_date, end_date, annual_cost, ill_electronic_permitted, perpetual_access, status, terms_summary
)
VALUES (
  'ffff1111-1111-4111-8111-111111111101',
  'DOAB / Open Engineering Monographs Consortium Pack',
  'INFLIBNET Open Consortium',
  '2026-01-01',
  '2026-12-31',
  0.00,
  TRUE,
  TRUE,
  'Active',
  'CC BY / Open Access perpetual scholarly package; electronic ILL chapter sharing 100% permitted.'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.kbart_holdings (
  id, license_id, publication_title, print_identifier, online_identifier, date_first_issue_online, coverage_depth, access_type, ill_electronic_permitted
)
VALUES
  ('ffff2222-2222-4222-8222-222222222201', 'ffff1111-1111-4111-8111-111111111101', 'Journal of Open Digital Libraries & Heritage Tech', '2349-1010', '2349-1029', '2022', 'fulltext', 'OA_Gold', TRUE),
  ('ffff2222-2222-4222-8222-222222222202', 'ffff1111-1111-4111-8111-111111111101', 'Indian Heritage & Distributed Computing Monographs', '978-93-0001-120', '978-93-0001-121', '2024', 'fulltext', 'Free_To_Read', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.counter_usage_reports (
  id, report_id, package_name, title, access_type, metric_type, reporting_period, request_count, cost_per_use
)
VALUES
  ('ffff3333-3333-4333-8333-333333333301', 'TR_B1', 'DOAB / Open Engineering Monographs', 'Designing Data-Intensive Applications (Chapter Extracts)', 'Controlled', 'Total_Item_Requests', '2026-11', 318, 0.00),
  ('ffff3333-3333-4333-8333-333333333302', 'TR_J1', 'INFLIBNET Open Consortium', 'Journal of Open Digital Libraries & Heritage Tech', 'OA_Gold', 'Unique_Item_Requests', '2026-11', 492, 0.00),
  ('ffff3333-3333-4333-8333-333333333303', 'IR', 'Nalanda Institutional Repository', 'GATE 2026 CS Solved Archive (PDF)', 'OA_Gold', 'Total_Item_Requests', '2026-11', 845, 0.00)
ON CONFLICT (id) DO NOTHING;

-- 8. Seed OAIS PREMIS Preservation Objects & Initial Ingest Event (#36)
INSERT INTO public.preservation_objects (
  id, book_id, object_label, storage_path, sha256_checksum, mime_type, byte_size, fixity_status
)
VALUES (
  'aaaa9999-9999-4999-8999-999999999901',
  '11111111-1111-4111-8111-111111111103',
  'wings_of_fire_open_folio.pdf',
  'book-files/wings_of_fire_open_folio.pdf',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'application/pdf',
  2418920,
  'Verified'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.premis_events (
  id, preservation_object_id, event_type, outcome, agent, detail
)
VALUES (
  'bbbb9999-9999-4999-8999-999999999901',
  'aaaa9999-9999-4999-8999-999999999901',
  'Ingest',
  'Success',
  'Nalanda-OAIS-Agent',
  'Initial OAIS SIP ingest & SHA-256 checksum sealed.'
)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
