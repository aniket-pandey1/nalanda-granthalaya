import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
} from '../frontend/src/domain/catalogQuery.ts';
import {
  buildPersonalizedRecommendations,
  computeReadingCertificateStats,
} from '../frontend/src/domain/readingRecommendations.ts';
import {
  buildIcsContent,
  parseStudySlotDates,
} from '../frontend/src/services/calendarExport.ts';
import { getTranslation } from '../frontend/src/i18n/translations.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';

function setupMemoryStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    },
    writable: true,
    configurable: true,
  });
}

describe('Advanced Library Enhancements (E1-E6, F1-F9)', () => {
  it('filters catalog titles by library branch and exposes branch facets (F9)', () => {
    const db = createInitialDemoDatabase();
    const engine = new CatalogSearchEngine(db);
    const facets = engine.getFacetOptions();

    expect(facets.branches).toContain('Main Granthalaya');
    expect(facets.branches).toContain('STEM Annex');
    expect(facets.branches).toContain('Digital Commons');

    const stemOnly = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      branch: 'STEM Annex',
    });
    expect(stemOnly.items.length).toBeGreaterThan(0);
    expect(
      stemOnly.items.every((item) =>
        item.copies.some((c) => (c.branch ?? 'Main Granthalaya') === 'STEM Annex')
      )
    ).toBe(true);
  });

  it('computes personalized reading recommendations and certificate stats (F2)', () => {
    const db = createInitialDemoDatabase();
    const engine = new CatalogSearchEngine(db);
    const catalog = engine.getAll();
    const ananya = db.members.find((m) => m.id === DEMO_USER_IDS.ananya)!;

    const recs = buildPersonalizedRecommendations({
      enrichedCatalog: catalog,
      member: ananya,
      loans: db.loans,
      reservations: db.reservations,
      readingLists: db.reading_lists,
      reviews: db.book_reviews ?? [],
      patronNotes: [],
      limit: 4,
    });
    expect(recs).toHaveLength(4);
    expect(recs[0]?.reason).toBeTruthy();

    const stats = computeReadingCertificateStats({
      member: ananya,
      loans: db.loans,
      books: db.books,
      patronNotes: [
        {
          id: 'note-1',
          book_id: db.books[0]!.id,
          member_id: ananya.id,
          current_page: 250,
          total_pages: 250,
          quotes_notes: 'Great conclusion.',
          bookmarks: [250],
          updated_at: new Date().toISOString(),
        },
      ],
      reviews: db.book_reviews ?? [],
      year: 2026,
    });
    expect(stats.memberName).toBe(ananya.full_name);
    expect(stats.booksCompleted).toBeGreaterThanOrEqual(1);
    expect(stats.totalPagesRead).toBeGreaterThanOrEqual(250);
  });

  it('generates RFC 5545 .ics calendar events for study slots (F4)', () => {
    const { startDate, endDate } = parseStudySlotDates('2026-12-25', 'Evening');
    expect(startDate.getHours()).toBe(17);
    expect(endDate.getHours()).toBe(21);

    const ics = buildIcsContent({
      uid: 'study-evt-1',
      title: 'POD-2A Reservation',
      description: 'Systems study; sprint, week 1',
      location: 'STEM Annex · Floor 2',
      startDate,
      endDate,
    });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:POD-2A Reservation');
    expect(ics).toContain('DESCRIPTION:Systems study\\; sprint\\, week 1');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('supports weekly recurring study space reservations and maintenance blackouts (F7)', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();

    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    const series = await svc.bookStudySpaceSeries({
      spaceId: '55555555-5555-4555-8555-555555555501',
      startDate: '2026-12-28',
      weeks: 3,
      slot: 'Morning',
      purpose: 'Weekly Calculus Group',
    });
    expect(series).toHaveLength(3);
    expect(series[0]?.series_id).toBeTruthy();
    expect(series.every((b) => b.series_id === series[0]?.series_id)).toBe(true);

    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const blackout = await svc.blockStudySpaceMaintenance({
      spaceId: '55555555-5555-4555-8555-555555555502',
      bookingDate: '2026-12-29',
      slot: 'Afternoon',
      reason: 'LED Lighting Replacement',
    });
    expect(blackout.status).toBe('Maintenance');
    expect(blackout.is_maintenance).toBe(true);

    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    await expect(
      svc.bookStudySpace({
        spaceId: '55555555-5555-4555-8555-555555555502',
        bookingDate: '2026-12-29',
        slot: 'Afternoon',
        purpose: 'Should fail on maintenance blackout',
      })
    ).rejects.toThrow(/already booked|maintenance/i);
  });

  it('records copy damage claims with fines (F5) and patron UPI UTR submission (F8)', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();

    // Meera submits her UPI UTR reference for her unpaid fine
    svc.switchDemoRole(DEMO_USER_IDS.meera);
    const beforeSnap = await svc.loadSnapshot();
    const unpaidFine = beforeSnap.fines.find(
      (f) => f.member_id === DEMO_USER_IDS.meera && f.status === 'Unpaid'
    );
    expect(unpaidFine).toBeTruthy();

    const updatedFine = await svc.submitFineUpiReference(unpaidFine!.id, '435198234120');
    expect(updatedFine.upi_reference).toBe('435198234120');
    expect(updatedFine.upi_submitted_at).toBeTruthy();

    // Librarian logs a copy condition damage claim linked to an active loan
    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const activeLoan = beforeSnap.loans.find((l) => l.status === 'Active' || l.status === 'Overdue');
    expect(activeLoan).toBeTruthy();

    const log = await svc.recordCopyDamageClaim({
      copyId: activeLoan!.copy_id!,
      loanId: activeLoan!.id,
      eventType: 'DamageClaim',
      condition: 'Damaged',
      severity: 'Moderate',
      damageFee: 120,
      photoUrl: '',
      notes: 'Torn dust jacket noted on return inspection.',
    });
    expect(log.damage_fee).toBe(120);

    const afterSnap = await svc.loadSnapshot();
    expect(afterSnap.copy_condition_logs.some((c) => c.id === log.id)).toBe(true);
    expect(
      afterSnap.copies.find((c) => c.id === activeLoan!.copy_id)?.condition
    ).toBe('Damaged');
  });

  it('provides Hindi dictionary strings for new E5/F1-F9 keys (E4)', () => {
    expect(getTranslation('hi', 'forgotPassword')).toBeTruthy();
    expect(getTranslation('hi', 'recommendedForYou')).toBeTruthy();
    expect(getTranslation('hi', 'batchBarcodeQueue')).toBeTruthy();
    expect(getTranslation('hi', 'allBranches')).toBeTruthy();
  });
});
