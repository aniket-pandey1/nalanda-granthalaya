-- Migration 030: Idempotent Seed Data for Phase 13 Capabilities

UPDATE public.books
SET
  audio_duration_minutes = COALESCE(audio_duration_minutes, 420),
  isbdm_statement = CASE
    WHEN COALESCE(isbdm_statement, '') = '' THEN title || ' / ' || COALESCE(array_to_string(authors, '; '), 'Staff Compiler')
    ELSE isbdm_statement
  END
WHERE format = 'Audiobook' OR title ILIKE '%Designing Data-Intensive%';

UPDATE public.repository_items
SET
  jav_stage = 'EVoR',
  datacite_rrid = 'SCR_025812',
  datacite_cstr = 'CSTR:31253.11.nalanda.2026.01',
  community_slug = 'indic-epigraphy'
WHERE doi = '10.5281/zenodo.1492026';

INSERT INTO public.collection_communities (id, slug, name, theme_accent, curation_query, description, member_count, is_open_join)
VALUES
  ('c3100000-0000-4000-8000-000000000001', 'indic-epigraphy', 'Indic Epigraphy & Sanskrit Manuscript Circle', 'amber', 'sanskrit indology manuscript', 'Peer-curated Indic manuscript facsimiles, Prakrit/Sanskrit lexicons, and colophon research.', 24, TRUE),
  ('c3100000-0000-4000-8000-000000000002', 'distributed-systems-lab', 'Systems & Distributed Architecture Guild', 'emerald', 'distributed systems algorithms', 'Reproducible systems benchmarks, RAG evaluation datasets, and graduate course reserves.', 42, TRUE),
  ('c3100000-0000-4000-8000-000000000003', 'green-library-sustainability', 'IFLA ENSULIB & Climate Resilience Commons', 'sky', 'climate ecology sustainability', 'SDG-aligned environmental stewardship corpora and campus zero-paper scholarly resources.', 19, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.accessibility_remediation_records (id, book_id, book_title, remediation_type, conformance_wcag, remediation_source, notes, verified_by)
SELECT
  'a3200000-0000-4000-8000-000000000001',
  b.id,
  b.title,
  'ScreenReaderPDF',
  'WCAG 2.2 AA',
  'Nalanda Accessibility Lab · NISO ARM',
  'Full heading tree, structural alt-text for architecture diagrams, and MathML equation labels.',
  'Dr. Kavita Iyer'
FROM public.books b
ORDER BY b.created_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.eba_selection_allocations (id, book_id, book_title, pool_name, deposit_inr, usage_clicks, selected_permanent, fiscal_year)
SELECT
  'e3300000-0000-4000-8000-000000000001',
  b.id,
  b.title,
  'STEM & Systems Consortial EBA 2026',
  1650,
  28,
  TRUE,
  'FY2026-27'
FROM public.books b
ORDER BY b.created_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
