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

    for (const fnName of ['opds', 'oai-pmh', 'sip2-bridge']) {
      const code = fs.readFileSync(
        path.resolve(process.cwd(), `supabase/functions/${fnName}/index.ts`),
        'utf8',
      );
      expect(code).toContain('Deno.serve');
    }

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
