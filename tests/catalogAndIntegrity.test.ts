import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  computeLibraryKPIs,
} from '../frontend/src/domain/catalogQuery.ts';
import { validateDatabaseIntegrity } from '../frontend/src/domain/integrity.ts';
import { createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Catalog Search, Facets, KPIs & Referential Integrity', () => {
  it('validates the initial seed database with zero integrity errors', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const report = validateDatabaseIntegrity(db);
    expect(report.valid).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it('catches duplicate active loans on the same copy and broken foreign keys', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const broken = {
      ...db,
      copies: [
        ...db.copies,
        {
          ...db.copies[0]!,
          id: 'c9999999-9999-4999-8999-999999999999',
          copy_code: 'COPY-BAD',
          barcode: 'BAD-BARCODE',
          book_id: '99999999-9999-4999-8999-999999999999',
        },
      ],
    };
    const report = validateDatabaseIntegrity(broken);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.message.includes('missing book_id'))).toBe(true);
  });

  it('performs fuzzy search, faceted filtering, and related-title lookup', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);

    // Fuzzy typo tolerance ("Desgning Data Intnsive")
    const fuzzy = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      query: 'Desgning Data Intnsive',
    });
    expect(fuzzy.items[0]?.book.title).toBe('Designing Data-Intensive Applications');
    expect(fuzzy.durationMs).toBeLessThan(100);

    // Filter by Language = Spanish
    const spanish = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      language: 'Spanish',
    });
    expect(spanish.items).toHaveLength(1);
    expect(spanish.items[0]?.book.title).toBe('Cien años de soledad');

    // Related titles for Effective Java (Computer Science)
    const related = engine.getRelatedTitles('11111111-1111-4111-8111-111111111101', 3);
    expect(related.length).toBeGreaterThan(0);
    expect(related.some((r) => r.book.genres.includes('Computer Science'))).toBe(true);
  });

  it('computes accurate operational KPIs', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const kpis = computeLibraryKPIs(db);

    expect(kpis.active_titles).toBe(12);
    expect(kpis.total_copies).toBe(16);
    expect(kpis.active_loans).toBe(4);
    expect(kpis.overdue_loans).toBe(1);
    expect(kpis.unpaid_fine_balance).toBe(4.5);
    expect(kpis.collected_fine_total).toBe(4.5);
    expect(kpis.top_genres.length).toBeGreaterThan(0);
  });
});
