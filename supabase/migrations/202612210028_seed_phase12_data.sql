-- Migration 028: Idempotent Seed Data for Phase 12 Capabilities

UPDATE public.repository_items
SET
  stm_peer_review_tags = '["Z39.106 Identity: All identities visible", "Z39.106 Interaction: Reviewers interact directly with authors", "Z39.106 Transparency: Review reports published", "Z39.106 Post-Pub: Open COAR Notify replies"]'::jsonb,
  un_sdg_tags = ARRAY['SDG 9', 'SDG 4'],
  overlay_endorsements = '[{"journal":"Peer Community In Digital Libraries","summary":"Methodology & reproducible pgvector benchmark verified.","endorsedAt":"2026-12-20T10:00:00Z"}]'::jsonb
WHERE doi = '10.5281/zenodo.1492026';

INSERT INTO public.prisma_screening_records (id, topic, candidate_title, source_db, abstract_snippet, stage, exclusion_reason, screened_by)
VALUES (
  'f2100000-0000-4000-8000-000000000001',
  'Hybrid RRF & Neural Retrieval in Indic Digital Libraries',
  'Cross-Script Transliteration Fusion with pgvector for Sanskrit OPACs',
  'OpenAlex',
  'Evaluates zero-shot script folding alongside 384-dim embeddings on 14,000 Indic bibliographic records.',
  'Included',
  '',
  'Dr. Kavita Iyer'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.collection_conspectus (id, subject_division, call_range, existing_strength, current_intensity, desired_level, acq_unit)
VALUES
  ('f2200000-0000-4000-8000-000000000001', 'Computer Science & Distributed Systems', '004–006', 4, 4, 5, 'stem'),
  ('f2200000-0000-4000-8000-000000000002', 'Classical Indology & Sanskrit Manuscripts', '294 / 891', 4, 3, 5, 'archives')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.risk_register_entries (id, asset_or_zone, hazard_type, priority_tier, salvage_playbook, ashrae_threshold_note, status)
VALUES (
  'f2300000-0000-4000-8000-000000000001',
  'Rare Book Vault & Arthashastra Palm-Leaf Folios',
  'Mold',
  'Tier1_Immediate',
  'Isolate damp folios at < 45% RH, interleave blotting tissue, freeze-stabilize within 24h.',
  'Target 18–21 °C / 35–50% RH per ASHRAE Chapter 24',
  'Active'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.circulation_email_receipts (id, member_id, action_type, book_title, due_date, receipt_body)
SELECT
  'f2400000-0000-4000-8000-000000000001',
  m.id,
  'Checkout',
  'Designing Data-Intensive Applications',
  CURRENT_DATE + 14,
  'NALANDA LIBRARY TRANSACTION RECEIPT | Action: Checkout | Title: Designing Data-Intensive Applications'
FROM public.members m
ORDER BY m.joined_at ASC
LIMIT 1
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';