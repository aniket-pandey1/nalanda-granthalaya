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
  });
});
