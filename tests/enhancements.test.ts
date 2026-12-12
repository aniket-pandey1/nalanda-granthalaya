import { describe, expect, it } from 'vitest';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import {
  buildUpiPaymentUri,
  formatCitation,
  generateCode128DataUrl,
  generateQrDataUrl,
} from '../frontend/src/services/barcodePrint.ts';
import { suggestCallNumber } from '../frontend/src/services/isbnLookup.ts';
import { DEMO_USER_IDS } from '../frontend/src/services/demoSeed.ts';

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

describe('Library Cataloging, Community & Print Enhancements', () => {
  it('creates a catalog title together with initial borrowable copies', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.admin);

    const { book, copiesCreated } = await svc.upsertBookWithCopies(
      {
        isbn_13: '9780132350884',
        isbn_10: '0132350882',
        title: 'Clean Code',
        authors: ['Robert C. Martin'],
        publisher: 'Prentice Hall',
        pub_year: 2008,
        edition: '1st Edition',
        genres: ['Computer Science'],
        tags: ['clean-code'],
        language: 'English',
        format: 'Paperback',
        synopsis: 'A handbook of agile software craftsmanship.',
        cover_url: '',
        digital_url: '',
        call_number: '005.1 MAR',
        replacement_cost: 699,
        is_archived: false,
      },
      {
        count: 3,
        shelfLocation: 'Floor 2 · Technology Wing · A4',
        condition: 'New',
      }
    );

    expect(copiesCreated).toBe(3);
    const snap = await svc.loadSnapshot();
    const bookCopies = snap.copies.filter((c) => c.book_id === book.id);
    expect(bookCopies).toHaveLength(3);
    expect(bookCopies.every((c) => c.status === 'Available')).toBe(true);
  });

  it('supports reading shelves, patron reviews, and book suggestion triage', async () => {
    setupMemoryStorage();
    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.ananya);

    const shelf = await svc.setReadingListShelf(
      '11111111-1111-4111-8111-111111111102',
      'finished'
    );
    expect(shelf).toBe('finished');

    const rev = await svc.saveBookReview(
      '11111111-1111-4111-8111-111111111102',
      5,
      'Essential systems engineering reference.'
    );
    expect(rev.rating).toBe(5);

    const sug = await svc.submitBookSuggestion({
      isbn: '9780143451754',
      title: 'The Ivory Throne',
      authors: 'Manu S. Pillai',
      notes: 'Requested for history section',
    });
    const voted = await svc.toggleSuggestionUpvote(sug.id);
    expect(voted).toBe(true);

    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const updated = await svc.updateSuggestionStatus(
      sug.id,
      'Approved',
      'Ordered from distributor'
    );
    expect(updated.status).toBe('Approved');
    expect(updated.staff_notes).toBe('Ordered from distributor');
  });

  it('generates barcodes, QR codes, UPI URIs, citations, and Dewey call numbers', async () => {
    expect(suggestCallNumber(['Computer Science'], ['Joshua Bloch'])).toBe('005 BLO');

    const code128 = generateCode128DataUrl('9780134685991-01');
    expect(code128.startsWith('data:image/svg+xml;utf8,')).toBe(true);

    const qr = await generateQrDataUrl('MEM-001');
    expect(qr.startsWith('data:image/png;base64,')).toBe(true);

    const upi = buildUpiPaymentUri({
      upiId: 'nalanda.library@upi',
      payeeName: 'Nalanda Library',
      amount: 45,
      note: 'Fine MEM-005',
    });
    expect(upi).toContain('pa=nalanda.library%40upi');
    expect(upi).toContain('am=45.00');

    const apa = formatCitation(
      {
        id: '11111111-1111-4111-8111-111111111101',
        isbn_13: '9780134685991',
        isbn_10: '0134685997',
        title: 'Effective Java',
        authors: ['Joshua Bloch'],
        publisher: 'Addison-Wesley',
        pub_year: 2018,
        edition: '3rd Edition',
        genres: ['Computer Science'],
        tags: [],
        language: 'English',
        format: 'Paperback',
        synopsis: '',
        cover_url: '',
        digital_url: '',
        call_number: '005.133 BLO',
        replacement_cost: null,
        is_archived: false,
        created_at: '2026-01-01T00:00:00.000Z',
      },
      'APA'
    );
    expect(apa).toContain('Joshua Bloch (2018). Effective Java');
  });
});
