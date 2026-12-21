import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertSafePublicAnonKey } from '../frontend/src/services/supabaseClient.ts';

function fakeJwt(role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url');
  return `${header}.${payload}.signature`;
}

describe('Security Hygiene & Supabase SQL Migration Verification', () => {
  it('blocks service_role and sb_secret_ keys from ever being stored in browser config', () => {
    expect(() => assertSafePublicAnonKey(fakeJwt('service_role'))).toThrow(/Security block/i);
    expect(() => assertSafePublicAnonKey('sb_secret_test_key')).toThrow(/Security block/i);
    expect(() => assertSafePublicAnonKey(fakeJwt('anon'))).not.toThrow();
    expect(() => assertSafePublicAnonKey('sb_publishable_test_key')).not.toThrow();
  });

  it('verifies PostgreSQL migrations enforce RLS, partial unique indexes, and FOR UPDATE locks', () => {
    const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
    const m1 = fs.readFileSync(path.join(migrationsDir, '202612120001_initial_schema.sql'), 'utf8');
    const m2 = fs.readFileSync(path.join(migrationsDir, '202612120002_rls_and_storage.sql'), 'utf8');
    const m3 = fs.readFileSync(path.join(migrationsDir, '202612120003_triggers_and_rpcs.sql'), 'utf8');

    // Partial unique index preventing double checkouts
    expect(m1).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_copy_loan');
    expect(m1).toContain('idx_books_search_tsv');
    expect(m1).toContain('gin_trgm_ops');

    // RLS enabled on all core tables
    for (const tbl of [
      'books',
      'copies',
      'members',
      'loans',
      'reservations',
      'fines',
      'reading_lists',
      'notifications',
      'library_settings',
      'audit_logs',
    ]) {
      expect(m2).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }

    // Atomic RPCs with SELECT ... FOR UPDATE row locking
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.checkout_copy');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.return_copy');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.renew_loan');
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.process_overdue_loans');
    expect(m3).toContain('FOR UPDATE');

    // Auth user deletion cascade migration without breaking borrower financial ledger restrictions
    const m7 = fs.readFileSync(
      path.join(migrationsDir, '202612120007_allow_auth_user_delete_cascade.sql'),
      'utf8',
    );
    expect(m7).toContain('REFERENCES auth.users(id) ON DELETE CASCADE');
    expect(m7).toContain('ON DELETE SET NULL');

    // Enhancements migration enables RLS on reviews, suggestions, upvotes & Realtime publication
    const m8 = fs.readFileSync(
      path.join(migrationsDir, '202612120008_library_enhancements.sql'),
      'utf8',
    );
    expect(m8).toContain('ALTER TABLE public.book_reviews ENABLE ROW LEVEL SECURITY;');
    expect(m8).toContain('ALTER TABLE public.book_suggestions ENABLE ROW LEVEL SECURITY;');
    expect(m8).toContain('ALTER TABLE public.suggestion_upvotes ENABLE ROW LEVEL SECURITY;');
    expect(m8).toContain('book-files');

    // Migration 009: Study spaces, book clubs, donations, private notes, stocktake audits & pgvector
    const m9 = fs.readFileSync(
      path.join(migrationsDir, '202612120009_community_spaces_reader_stocktake_pgvector.sql'),
      'utf8',
    );
    expect(m9).toContain('CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;');
    expect(m9).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_space_slot');
    expect(m9).toContain('CREATE OR REPLACE FUNCTION public.match_books_semantic');
    expect(m9).toContain('CREATE OR REPLACE FUNCTION public.book_study_space');
    expect(m9).toContain('REVOKE ALL ON FUNCTION public.book_study_space');
    expect(m9).toContain('CREATE OR REPLACE FUNCTION public.rsvp_library_event');
    for (const tbl of [
      'study_spaces',
      'space_bookings',
      'library_events',
      'event_rsvps',
      'club_discussions',
      'book_donations',
      'patron_book_notes',
      'stocktake_audits',
    ]) {
      expect(m9).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }

    // Migration 010: RLS advisor split, Storage listing restriction, multi-branch, claims, UTR, recurring pods & 384-dim pgvector
    const m10 = fs.readFileSync(
      path.join(migrationsDir, '202612120010_rls_fix_branches_claims_utr_recurring_neural.sql'),
      'utf8',
    );
    expect(m10).toContain('DROP POLICY IF EXISTS loans_staff_write ON public.loans;');
    expect(m10).toContain('CREATE POLICY loans_staff_insert ON public.loans');
    expect(m10).toContain('CREATE POLICY reservations_staff_insert ON public.reservations');
    expect(m10).toContain('CREATE POLICY fines_staff_insert ON public.fines');
    expect(m10).toContain('copy-condition-photos');
    expect(m10).toContain('ALTER TABLE public.copy_condition_logs ENABLE ROW LEVEL SECURITY;');
    expect(m10).toContain('embedding_384');
    expect(m10).toContain('CREATE OR REPLACE FUNCTION public.match_books_neural');
    expect(m10).toContain('CREATE OR REPLACE FUNCTION public.record_copy_damage_claim');
    expect(m10).toContain('CREATE OR REPLACE FUNCTION public.submit_fine_upi_reference');
    expect(m10).toContain('CREATE OR REPLACE FUNCTION public.book_study_space_series');
    expect(m10).toContain('CREATE OR REPLACE FUNCTION public.block_study_space_maintenance');

    const embedFn = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/functions/embed-book/index.ts'),
      'utf8',
    );
    expect(embedFn).toContain("Supabase.ai.Session('gte-small')");
    expect(embedFn).toContain('embedding_384');

    // Migrations 0011 & 0012 + OPDS / OAI-PMH / SIP2 Edge Functions
    const m11 = fs.readFileSync(
      path.join(migrationsDir, '202612200011_discovery_kg_storygraph_cdl_exhibits.sql'),
      'utf8',
    );
    expect(m11).toContain('CREATE OR REPLACE FUNCTION public.match_books_hybrid_rrf');
    expect(m11).toContain('CREATE OR REPLACE FUNCTION public.acquire_cdl_seat');
    expect(m11).toContain('DROP FUNCTION IF EXISTS public.search_books');
    expect(m11).toContain('ENABLE ROW LEVEL SECURITY');
    for (const tbl of [
      'authority_terms',
      'book_relations',
      'library_exhibits',
      'exhibit_items',
      'reading_challenges',
      'challenge_entries',
      'cdl_loans',
    ]) {
      expect(m11).toContain(`'${tbl}'`);
    }

    const m12 = fs.readFileSync(
      path.join(migrationsDir, '202612200012_academic_acquisitions_privacy_kiosk.sql'),
      'utf8',
    );
    expect(m12).toContain('trg_loans_privacy_purge');
    expect(m12).toContain('get_k_anonymous_subject_stats');
    expect(m12).toContain('kiosk_checkout_by_codes');
    expect(m12).toContain('get_crew_weeding_candidates');
    expect(m12).toContain('ENABLE ROW LEVEL SECURITY');
    for (const tbl of [
      'anonymous_circulation_stats',
      'equipment_items',
      'equipment_loans',
      'courses',
      'course_reserve_items',
      'vendors',
      'fiscal_budgets',
      'purchase_orders',
      'serial_subscriptions',
      'serial_issues',
      'repository_items',
      'ill_requests',
    ]) {
      expect(m12).toContain(`'${tbl}'`);
    }

    for (const fnName of [
      'opds',
      'opds-v2',
      'oai-pmh',
      'sip2-bridge',
      'sushi-counter',
      'iso-18626',
    ]) {
      const code = fs.readFileSync(
        path.resolve(process.cwd(), `supabase/functions/${fnName}/index.ts`),
        'utf8',
      );
      expect(code).toContain('Deno.serve');
    }

    // Migrations 0014 & 0015 (Archival, ERM, PREMIS, Floating/Waivers, Makerspace, WebAuthn)
    const m14 = fs.readFileSync(
      path.join(migrationsDir, '202612200014_archival_erm_preservation_consortia.sql'),
      'utf8',
    );
    expect(m14).toContain('update_member_reading_streak');
    expect(m14).toContain('return_copy_with_branch');
    expect(m14).toContain('record_pda_preview');
    expect(m14).toContain('run_premis_fixity_audit');
    expect(m14).toContain('get_counter_r51_summary');
    for (const tbl of [
      'web_annotations',
      'oral_histories',
      'archival_ead_nodes',
      'reading_logs',
      'equipment_waivers',
      'homebound_deliveries',
      'marc_staging_batches',
      'erm_licenses',
      'kbart_holdings',
      'counter_usage_reports',
      'preservation_objects',
      'premis_events',
      'makerspace_jobs',
      'webauthn_credentials',
    ]) {
      expect(m14).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m14).toContain(`'${tbl}'`);
    }

    const m15 = fs.readFileSync(
      path.join(migrationsDir, '202612200015_seed_phase456_data.sql'),
      'utf8',
    );
    expect(m15).toContain('SEED-MILLETS-01');
    expect(m15).toContain('EQ-3DPRINT-01');
    expect(m15).toContain('PDA_Unowned');

    const m16 = fs.readFileSync(
      path.join(migrationsDir, '202612200016_phase7_consolidate_features.sql'),
      'utf8',
    );
    for (const tbl of [
      'subject_guides',
      'coar_notifications',
      'reference_tickets',
      'saved_searches',
      'web_archive_qa',
    ]) {
      expect(m16).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
    }
    expect(m16).toContain('CREATE OR REPLACE FUNCTION public.toggle_hold_freeze');
    expect(m16).toContain('CREATE OR REPLACE FUNCTION public.rollover_course_reserve');
    expect(m16).toContain('CREATE OR REPLACE FUNCTION public.increment_repo_mdc_metric');

    const m17 = fs.readFileSync(
      path.join(migrationsDir, '202612200017_seed_phase7_data.sql'),
      'utf8',
    );
    expect(m17).toContain('Systems Engineering Canon');
    expect(m17).toContain('gate-cs-systems-path');

    const functionsDir = path.resolve(migrationsDir, '../functions');
    expect(fs.existsSync(path.join(functionsDir, 'signposting/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'coar-notify/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'sru/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'iiif-manifest/index.ts'))).toBe(true);

    const m18 = fs.readFileSync(
      path.join(migrationsDir, '202612200018_phase8_enterprise_fair_ai.sql'),
      'utf8',
    );
    for (const tbl of [
      'library_holidays',
      'equipment_maintenance_logs',
      'librarian_appointments',
      'notice_templates',
      'acquisition_claims',
      'repository_access_requests',
      'ai_provenance_telemetry',
    ]) {
      expect(m18).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
    }
    expect(m18).toContain('CREATE OR REPLACE FUNCTION public.batch_update_copies');

    const m19 = fs.readFileSync(
      path.join(migrationsDir, '202612200019_seed_phase8_data.sql'),
      'utf8',
    );
    expect(m19).toContain('KIT-CLUB-01');
    expect(m19).toContain('PASS-MUSEUM-01');
    expect(m19).toContain('swh:1:dir:');

    const m20 = fs.readFileSync(
      path.join(migrationsDir, '202612210020_phase9_enterprise_ncip_dpdp_recalls.sql'),
      'utf8',
    );
    for (const tbl of [
      'item_recalls',
      'reading_room_calls',
      'circulation_overrides',
      'patron_consent_records',
    ]) {
      expect(m20).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m20).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(m20).toContain('CREATE OR REPLACE FUNCTION public.stage_reservation_fulfillment');
    expect(m20).toContain('CREATE OR REPLACE FUNCTION public.issue_item_recall');
    expect(m20).toContain('CREATE OR REPLACE FUNCTION public.execute_dpdp_erasure');

    expect(fs.existsSync(path.join(functionsDir, 'ncip/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'mcp-catalog/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'iiif-change-discovery/index.ts'))).toBe(true);
    expect(fs.existsSync(path.resolve(migrationsDir, '../../frontend/public/llms.txt'))).toBe(true);

    const m22 = fs.readFileSync(
      path.join(migrationsDir, '202612210022_phase10_enterprise_research_edition.sql'),
      'utf8',
    );
    for (const tbl of [
      'proxy_authorizations',
      'article_requests',
      'pos_shifts',
      'conservation_treatments',
      'link_rot_audits',
    ]) {
      expect(m22).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m22).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(m22).toContain('CREATE OR REPLACE FUNCTION public.update_loan_claim_status');
    expect(m22).toContain('CREATE OR REPLACE FUNCTION public.move_hold_target');
    expect(m22).toContain('CREATE OR REPLACE FUNCTION public.soft_delete_book');
    expect(m22).toContain('CREATE OR REPLACE FUNCTION public.execute_fiscal_year_rollover');

    const m23 = fs.readFileSync(
      path.join(migrationsDir, '202612210023_seed_phase10_data.sql'),
      'utf8',
    );
    expect(m23).toContain('PROXY-9402');
    expect(m23).toContain('MylarEncapsulation');

    expect(fs.existsSync(path.join(functionsDir, 'iiif-content-search/index.ts'))).toBe(true);
    expect(fs.existsSync(path.join(functionsDir, 'iiif-auth/index.ts'))).toBe(true);

    const m25 = fs.readFileSync(
      path.join(migrationsDir, '202612210025_phase11_global_federation_edition.sql'),
      'utf8',
    );
    for (const tbl of [
      'patron_incidents',
      'shift_handovers',
      'diy_memory_lab_bookings',
      'serial_routing_lists',
      'alternative_format_requests',
      'bulk_edit_profiles',
      'preservation_trains',
      'equipment_bundles',
    ]) {
      expect(m25).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m25).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(m25).toContain('CREATE OR REPLACE FUNCTION public.issue_virtual_library_card');
    expect(m25).toContain('CREATE OR REPLACE FUNCTION public.fulfill_batch_group_hold');
    expect(m25).toContain('CREATE OR REPLACE FUNCTION public.pseudonymize_closed_loans');
    expect(m25).toContain('CREATE OR REPLACE FUNCTION public.track_eresource_click');
    expect(m25).toContain('REVOKE ALL ON FUNCTION public.issue_virtual_library_card() FROM PUBLIC, anon');
    expect(m25).not.toContain('patron_note');

    const m26 = fs.readFileSync(
      path.join(migrationsDir, '202612210026_seed_phase11_data.sql'),
      'utf8',
    );
    expect(m26).toContain('diy_memory_lab_bookings');
    expect(m26).toContain('preservation_trains');

    for (const fnName of ['nlweb', 'activitypub', 'openurl', 'opds-auth']) {
      expect(fs.existsSync(path.join(functionsDir, `${fnName}/index.ts`))).toBe(true);
    }

    const m27 = fs.readFileSync(
      path.join(migrationsDir, '202612210027_phase12_croissant_sroi_conspectus_risk.sql'),
      'utf8',
    );
    for (const tbl of [
      'prisma_screening_records',
      'collection_conspectus',
      'risk_register_entries',
      'circulation_email_receipts',
    ]) {
      expect(m27).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m27).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(m27).toContain('CREATE OR REPLACE FUNCTION public.self_renew_ecard');
    expect(m27).toContain('CREATE OR REPLACE FUNCTION public.record_in_house_book_use');
    expect(m27).toContain('CREATE OR REPLACE FUNCTION public.consume_analytics_dp_budget');
    expect(m27).toContain('REVOKE ALL ON FUNCTION public.self_renew_ecard() FROM PUBLIC, anon');
    expect(m27).toContain('(SELECT auth.uid())');
    expect(m27).not.toMatch(/\bDELETE\s+FROM\b/i);

    const m28 = fs.readFileSync(
      path.join(migrationsDir, '202612210028_seed_phase12_data.sql'),
      'utf8',
    );
    expect(m28).toContain('collection_conspectus');
    expect(m28).toContain('risk_register_entries');
    expect(m28).toContain('prisma_screening_records');

    const m29 = fs.readFileSync(
      path.join(migrationsDir, '202612220029_phase13_niso_jav_arm_datacite46_eba_cart.sql'),
      'utf8',
    );
    for (const tbl of [
      'accessibility_remediation_records',
      'book_cart_items',
      'collection_communities',
      'eba_selection_allocations',
    ]) {
      expect(m29).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(m29).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(m29).toContain('CREATE OR REPLACE FUNCTION public.toggle_hide_patron_name_preference');
    expect(m29).toContain('CREATE OR REPLACE FUNCTION public.join_collection_community');
    expect(m29).toContain('CREATE OR REPLACE FUNCTION public.select_eba_permanent_title');
    expect(m29).toContain('REVOKE ALL ON FUNCTION public.toggle_hide_patron_name_preference(BOOLEAN) FROM PUBLIC, anon');
    expect(m29).toContain('(SELECT auth.uid())');
    expect(m29).not.toMatch(/\bDELETE\s+FROM\b/i);

    const m30 = fs.readFileSync(
      path.join(migrationsDir, '202612220030_seed_phase13_data.sql'),
      'utf8',
    );
    expect(m30).toContain('collection_communities');
    expect(m30).toContain('accessibility_remediation_records');
    expect(m30).toContain('eba_selection_allocations');

    // Migration 0013 + regression guard: no policy granting anon access may reference private.* helpers
    const m13 = fs.readFileSync(
      path.join(migrationsDir, '202612200013_fix_anon_select_policies.sql'),
      'utf8',
    );
    expect(m13).toContain('library_exhibits_anon_select');
    expect(m13).toContain('reading_challenges_anon_select');
    expect(m13).toContain('repository_items_anon_select');

    for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'))) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      expect(sql).not.toMatch(/CREATE POLICY\s+\S+\s+ON\s+[^;]*\bTO\s+anon\b[^;]*\bprivate\./i);
    }
  });
});
