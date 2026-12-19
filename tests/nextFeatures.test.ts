import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  computeReadingAchievements,
  rankCatalogSemantically,
} from '../frontend/src/domain/index.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';
import {
  cleanGoodreadsIsbn,
  mapGoodreadsShelf,
  parseGoodreadsExportCsv,
} from '../frontend/src/services/goodreadsImport.ts';
import { getTranslation } from '../frontend/src/i18n/translations.ts';
import { parseShelfLocation } from '../frontend/src/components/ShelfMapModal.tsx';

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

describe('Next-Tier Library Features (#1-#11)', () => {
  it('ranks conceptual natural-language queries with semantic vector search (#5)', () => {
    const db = createInitialDemoDatabase();
    const engine = new CatalogSearchEngine(db);
    const hits = rankCatalogSemantically(
      'inspiring stories of Indian scientists',
      engine.getAll(),
      5
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.summary.book.title).toContain('Wings of Fire');

    const paged = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      query: 'fault-tolerant distributed consensus database',
      semanticMode: true,
      page: 1,
      pageSize: 6,
    });
    expect(paged.items[0]?.book.title).toContain('Designing Data-Intensive Applications');
  });

  it('supports server-compatible pagination slices without breaking default full search (#9)', () => {
    const db = createInitialDemoDatabase();
    const engine = new CatalogSearchEngine(db);

    const full = engine.search(DEFAULT_CATALOG_FILTERS);
    expect(full.items).toHaveLength(12);
    expect(full.totalMatches).toBe(12);

    const page1 = engine.search({ ...DEFAULT_CATALOG_FILTERS, page: 1, pageSize: 5 });
    const page3 = engine.search({ ...DEFAULT_CATALOG_FILTERS, page: 3, pageSize: 5 });
    expect(page1.items).toHaveLength(5);
    expect(page1.totalMatches).toBe(12);
    expect(page3.items).toHaveLength(2);
  });

  it('prevents study pod double-booking and supports QR check-in (#1)', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.vikram);

    const today = new Date().toISOString().slice(0, 10);
    const booking = await svc.bookStudySpace({
      spaceId: '55555555-5555-4555-8555-555555555503', // POD-2A
      bookingDate: today,
      slot: 'Afternoon',
      purpose: 'Algorithms Mock Interview',
    });
    expect(booking.status).toBe('Confirmed');

    // Second active patron attempting the exact same space/date/slot must fail
    svc.switchDemoRole(DEMO_USER_IDS.meera);
    await expect(
      svc.bookStudySpace({
        spaceId: '55555555-5555-4555-8555-555555555503',
        bookingDate: today,
        slot: 'Afternoon',
        purpose: 'Conflict test',
      })
    ).rejects.toThrow(/already booked/i);

    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    const checkedIn = await svc.checkInStudySpace('POD-2A', booking.id);
    expect(checkedIn.status).toBe('CheckedIn');
  });

  it('enforces capacity RSVP + waitlist promotion and club threads (#2)', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.admin);

    const ev = await svc.createLibraryEvent({
      title: 'Mini Micro-Seminar',
      club_name: 'Tech Guild',
      event_type: 'Workshop',
      description: 'Compact 1-seat seminar',
      location: 'POD-2A',
      starts_at: new Date(Date.now() + 86400_000).toISOString(),
      duration_minutes: 45,
      capacity: 1,
      featured_book_id: '11111111-1111-4111-8111-111111111102',
    });

    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const firstRsvp = await svc.rsvpLibraryEvent(ev.id, false);
    expect(firstRsvp.status).toBe('Going');

    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    const waitlistRsvp = await svc.rsvpLibraryEvent(ev.id, false);
    expect(waitlistRsvp.status).toBe('Waitlist');

    const post = await svc.postClubDiscussion(ev.id, 'Looking forward to the session!');
    expect(post.author_name).toContain('Vikram');

    // First patron cancels -> waitlisted patron promotes to Going
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    await svc.rsvpLibraryEvent(ev.id, true);

    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const snap = await svc.loadSnapshot();
    const promoted = snap.event_rsvps.find(
      (r) => r.event_id === ev.id && r.member_id === DEMO_USER_IDS.vikram
    );
    expect(promoted?.status).toBe('Going');
  });

  it('keeps digital reader notes strictly owner-scoped (#4) and tracks donations + stocktake (#3, #8)', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();

    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const savedNote = await svc.savePatronBookNote({
      bookId: '11111111-1111-4111-8111-111111111102',
      currentPage: 120,
      totalPages: 590,
      quotesNotes: '"Replication lag creates subtle anomalies."',
      bookmarks: [45, 120],
    });
    expect(savedNote.current_page).toBe(120);

    // Different patron / admin must not see Ananya's private notes
    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const adminSnap = await svc.loadSnapshot();
    expect(
      adminSnap.patron_book_notes.some((n) => n.member_id === DEMO_USER_IDS.ananya)
    ).toBe(false);

    // Patron donation triage
    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    const don = await svc.submitBookDonation({
      isbn: '9780143423126',
      title: 'The Great Indian Novel',
      authors: 'Shashi Tharoor',
      copy_condition: 'Good',
      condition_notes: 'Paperback in clean condition',
      dropoff_date: null,
    });
    expect(don.status).toBe('Submitted');

    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const accepted = await svc.updateBookDonationStatus(don.id, 'Accepted', 'Ready for cataloging');
    expect(accepted.status).toBe('Accepted');

    const audit = await svc.saveStocktakeAudit({
      wingFilter: 'Floor 2 · Technology Wing',
      totalExpected: 3,
      scannedBarcodes: ['9781449373320-01'],
      missingBarcodes: ['9781449373320-02'],
      misplacedBarcodes: [],
      notes: 'Quick spot audit',
    });
    expect(audit.missing_count).toBe(1);
    expect(audit.scanned_count).toBe(1);
  });

  it('parses Goodreads CSV exports, computes badges, parses shelf map floors, and translates UI (#6, #7, #10)', () => {
    expect(cleanGoodreadsIsbn('="9781449373320"')).toBe('9781449373320');
    expect(mapGoodreadsShelf('read')).toBe('finished');
    expect(mapGoodreadsShelf('currently-reading')).toBe('reading');

    const db = createInitialDemoDatabase();
    const csv = [
      'Book Id,Title,Author,ISBN,ISBN13,My Rating,Exclusive Shelf,My Review',
      '1,Designing Data-Intensive Applications,Martin Kleppmann,="1449373321",="9781449373320",5,read,Best distributed systems book',
      '2,Some Uncataloged Novel,Unknown Author,="0000000000",="9780000000000",4,to-read,',
    ].join('\n');

    const preview = parseGoodreadsExportCsv(csv, db.books);
    expect(preview.matched).toHaveLength(1);
    expect(preview.matched[0]?.book.title).toContain('Designing Data-Intensive');
    expect(preview.matched[0]?.shelf).toBe('finished');
    expect(preview.matched[0]?.rating).toBe(5);
    expect(preview.unmatched).toHaveLength(1);

    const badges = computeReadingAchievements({
      memberId: DEMO_USER_IDS.ananya,
      readingGoalYearly: 12,
      loans: db.loans,
      readingList: db.reading_lists,
      reviews: db.book_reviews ?? [],
      books: db.books,
      notes: db.patron_book_notes ?? [],
      donations: db.book_donations ?? [],
      rsvps: db.event_rsvps ?? [],
      spaceBookings: db.space_bookings ?? [],
    });
    expect(badges.earnedCount).toBeGreaterThanOrEqual(2);
    expect(parseShelfLocation('Floor 2 · Technology Wing · A3').floorKey).toBe('2');
    expect(parseShelfLocation('Digital Collection · Ebook-12').floorKey).toBe('digital');
    expect(getTranslation('hi', 'navCatalog')).toBe('सूची (कैटलॉग)');
    expect(getTranslation('en', 'navCommunity')).toBe('Spaces & Clubs');
  });
});
