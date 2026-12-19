import Fuse from 'fuse.js';
import type {
  Book,
  BookFormat,
  Copy,
  LibraryDatabase,
  Loan,
  Reservation,
} from '../schemas/index.ts';
import { rankCatalogSemantically } from './semanticSearch.ts';

export interface EnrichedBook {
  book: Book;
  copies: Copy[];
  totalCopies: number;
  availableCopies: number;
  checkedOutCopies: number;
  reservedCopies: number;
  maintenanceOrLostCopies: number;
  nextAvailableDate: string | null;
  waitlistCount: number;
  totalBorrowCount: number;
  averageRating: number | null;
  reviewCount: number;
  semanticScore?: number;
  matchedConcepts?: string[];
}

export interface CatalogFilterState {
  query: string;
  genre: string;
  availability: 'all' | 'available' | 'waitlist';
  language: string;
  format: BookFormat | 'all';
  branch?: string;
  yearMin: number | null;
  yearMax: number | null;
  includeArchived: boolean;
  sortBy: 'relevance' | 'title' | 'newest' | 'popular';
  semanticMode?: boolean;
  page?: number;
  pageSize?: number;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilterState = {
  query: '',
  genre: 'all',
  availability: 'all',
  language: 'all',
  format: 'all',
  yearMin: null,
  yearMax: null,
  includeArchived: false,
  sortBy: 'relevance',
};

export function enrichCatalog(db: LibraryDatabase): EnrichedBook[] {
  const copiesByBook = new Map<string, Copy[]>();
  for (const copy of db.copies) {
    const arr = copiesByBook.get(copy.book_id) ?? [];
    arr.push(copy);
    copiesByBook.set(copy.book_id, arr);
  }

  const activeLoansByBook = new Map<string, Loan[]>();
  const loanCountByBook = new Map<string, number>();
  for (const loan of db.loans) {
    if (loan.status === 'Active' || loan.status === 'Returned' || loan.status === 'Overdue') {
      loanCountByBook.set(loan.book_id, (loanCountByBook.get(loan.book_id) ?? 0) + 1);
    }
    if (loan.status === 'Active' || loan.status === 'Overdue') {
      const arr = activeLoansByBook.get(loan.book_id) ?? [];
      arr.push(loan);
      activeLoansByBook.set(loan.book_id, arr);
    }
  }

  const waitlistByBook = new Map<string, Reservation[]>();
  for (const res of db.reservations) {
    if (res.status === 'Queued' || res.status === 'ReadyForPickup') {
      const arr = waitlistByBook.get(res.book_id) ?? [];
      arr.push(res);
      waitlistByBook.set(res.book_id, arr);
    }
  }

  const ratingStatsByBook = new Map<string, { sum: number; count: number }>();
  for (const rev of db.book_reviews ?? []) {
    const cur = ratingStatsByBook.get(rev.book_id) ?? { sum: 0, count: 0 };
    cur.sum += rev.rating;
    cur.count += 1;
    ratingStatsByBook.set(rev.book_id, cur);
  }

  return db.books.map((book) => {
    const copies = copiesByBook.get(book.id) ?? [];
    const availableCopies = copies.filter((c) => c.status === 'Available').length;
    const checkedOutCopies = copies.filter((c) => c.status === 'CheckedOut').length;
    const reservedCopies = copies.filter((c) => c.status === 'Reserved').length;
    const maintenanceOrLostCopies = copies.filter(
      (c) => c.status === 'Lost' || c.status === 'Maintenance'
    ).length;

    const activeLoans = activeLoansByBook.get(book.id) ?? [];
    let nextAvailableDate: string | null = null;
    if (availableCopies === 0 && activeLoans.length > 0) {
      const sortedDue = activeLoans
        .map((l) => l.due_date)
        .filter((d): d is string => Boolean(d))
        .sort((a, b) => a.localeCompare(b));
      nextAvailableDate = sortedDue[0] ?? null;
    }

    const revStats = ratingStatsByBook.get(book.id);
    const averageRating =
      revStats && revStats.count > 0
        ? Math.round((revStats.sum / revStats.count) * 10) / 10
        : null;

    return {
      book,
      copies,
      totalCopies: copies.length,
      availableCopies,
      checkedOutCopies,
      reservedCopies,
      maintenanceOrLostCopies,
      nextAvailableDate,
      waitlistCount: (waitlistByBook.get(book.id) ?? []).length,
      totalBorrowCount: loanCountByBook.get(book.id) ?? 0,
      averageRating,
      reviewCount: revStats?.count ?? 0,
    };
  });
}

export class CatalogSearchEngine {
  private readonly enriched: EnrichedBook[];
  private readonly fuse: Fuse<EnrichedBook>;

  constructor(db: LibraryDatabase) {
    this.enriched = enrichCatalog(db);
    this.fuse = new Fuse(this.enriched, {
      keys: [
        { name: 'book.title', weight: 0.45 },
        { name: 'book.authors', weight: 0.25 },
        { name: 'book.isbn_13', weight: 0.15 },
        { name: 'book.isbn_10', weight: 0.1 },
        { name: 'book.tags', weight: 0.12 },
        { name: 'book.genres', weight: 0.1 },
        { name: 'book.synopsis', weight: 0.08 },
        { name: 'book.call_number', weight: 0.05 },
      ],
      threshold: 0.36,
      ignoreLocation: true,
      includeScore: true,
      minMatchCharLength: 2,
    });
  }

  getAll(): EnrichedBook[] {
    return this.enriched;
  }

  getFacetOptions() {
    const genres = new Set<string>();
    const languages = new Set<string>();
    const formats = new Set<BookFormat>();
    const branches = new Set<string>();
    let minYear = Infinity;
    let maxYear = -Infinity;

    for (const item of this.enriched) {
      if (item.book.is_archived) continue;
      item.book.genres.forEach((g) => genres.add(g));
      languages.add(item.book.language);
      formats.add(item.book.format);
      for (const copy of item.copies) {
        branches.add(
          copy.branch ||
            (copy.shelf_location.includes('Digital Collection')
              ? 'Digital Commons'
              : copy.shelf_location.includes('Floor 2')
                ? 'STEM Annex'
                : 'Main Granthalaya')
        );
      }
      if (item.book.pub_year < minYear) minYear = item.book.pub_year;
      if (item.book.pub_year > maxYear) maxYear = item.book.pub_year;
    }

    return {
      genres: [...genres].sort((a, b) => a.localeCompare(b)),
      languages: [...languages].sort((a, b) => a.localeCompare(b)),
      formats: [...formats].sort((a, b) => a.localeCompare(b)),
      branches: [...branches].sort((a, b) => a.localeCompare(b)),
      yearBounds:
        Number.isFinite(minYear) && Number.isFinite(maxYear)
          ? { min: minYear, max: maxYear }
          : { min: 1900, max: 2026 },
    };
  }

  search(filters: CatalogFilterState): {
    items: EnrichedBook[];
    totalMatches: number;
    durationMs: number;
  } {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const trimmedQuery = filters.query.trim();

    let results: Array<{ item: EnrichedBook; score: number }>;
    if (trimmedQuery.length > 0 && filters.semanticMode) {
      const semanticHits = rankCatalogSemantically(trimmedQuery, this.enriched, 100, 0.04);
      results = semanticHits.map((hit) => ({
        item: {
          ...hit.summary,
          semanticScore: hit.score,
          matchedConcepts: hit.matchedConcepts,
        },
        // Invert similarity so existing ascending score sort keeps best semantic match first
        score: 1 - hit.score,
      }));
    } else if (trimmedQuery.length > 0) {
      results = this.fuse.search(trimmedQuery).map((r) => ({
        item: r.item,
        score: r.score ?? 1,
      }));
    } else {
      results = this.enriched.map((item) => ({ item, score: 0 }));
    }

    const filtered = results.filter(({ item }) => {
      const { book } = item;
      if (!filters.includeArchived && book.is_archived) return false;
      if (filters.genre !== 'all' && !book.genres.includes(filters.genre)) {
        return false;
      }
      if (filters.language !== 'all' && book.language !== filters.language) {
        return false;
      }
      if (filters.format !== 'all' && book.format !== filters.format) {
        return false;
      }
      if (filters.availability === 'available' && item.availableCopies === 0) {
        return false;
      }
      if (filters.availability === 'waitlist' && item.availableCopies > 0) {
        return false;
      }
      if (filters.branch && filters.branch !== 'all') {
        const hasBranchCopy = item.copies.some(
          (c) =>
            (c.branch ||
              (c.shelf_location.includes('Digital Collection')
                ? 'Digital Commons'
                : c.shelf_location.includes('Floor 2')
                  ? 'STEM Annex'
                  : 'Main Granthalaya')) === filters.branch
        );
        if (!hasBranchCopy) return false;
      }
      if (filters.yearMin !== null && book.pub_year < filters.yearMin) {
        return false;
      }
      if (filters.yearMax !== null && book.pub_year > filters.yearMax) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (filters.sortBy) {
        case 'title':
          return a.item.book.title.localeCompare(b.item.book.title);
        case 'newest':
          return b.item.book.created_at.localeCompare(a.item.book.created_at);
        case 'popular':
          return (
            b.item.totalBorrowCount - a.item.totalBorrowCount ||
            a.item.book.title.localeCompare(b.item.book.title)
          );
        case 'relevance':
        default:
          if (trimmedQuery.length > 0) {
            return a.score - b.score;
          }
          return b.item.book.created_at.localeCompare(a.item.book.created_at);
      }
    });

    const totalMatches = filtered.length;
    const allItems = filtered.map((r) => r.item);
    let pagedItems = allItems;
    if (filters.pageSize && filters.pageSize > 0) {
      const page = Math.max(1, filters.page ?? 1);
      const offset = (page - 1) * filters.pageSize;
      pagedItems = allItems.slice(offset, offset + filters.pageSize);
    }

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      items: pagedItems,
      totalMatches,
      durationMs: Math.max(0.1, Math.round((end - start) * 10) / 10),
    };
  }

  getRelatedTitles(bookId: string, limit = 4): EnrichedBook[] {
    const target = this.enriched.find((e) => e.book.id === bookId);
    if (!target) return [];

    const targetGenres = new Set(target.book.genres);
    const targetAuthors = new Set(target.book.authors);

    return this.enriched
      .filter((e) => e.book.id !== bookId && !e.book.is_archived)
      .map((candidate) => {
        let overlap = 0;
        for (const g of candidate.book.genres) {
          if (targetGenres.has(g)) overlap += 2;
        }
        for (const a of candidate.book.authors) {
          if (targetAuthors.has(a)) overlap += 3;
        }
        return { candidate, overlap };
      })
      .filter((x) => x.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, limit)
      .map((x) => x.candidate);
  }
}

export interface LibraryKPIs {
  total_titles: number;
  active_titles: number;
  total_copies: number;
  available_copies: number;
  checked_out_copies: number;
  reserved_copies: number;
  maintenance_or_lost_copies: number;
  active_loans: number;
  overdue_loans: number;
  pending_requests: number;
  overdue_rate_percent: number;
  active_members: number;
  suspended_members: number;
  unpaid_fine_balance: number;
  collected_fine_total: number;
  pending_holds: number;
  top_genres: Array<{ genre: string; count: number }>;
  top_books: Array<{ book_id: string; title: string; loans: number }>;
  monthly_circulation: Array<{ month: string; checkouts: number; returns: number }>;
}

export function computeLibraryKPIs(db: LibraryDatabase): LibraryKPIs {
  const activeTitles = db.books.filter((b) => !b.is_archived).length;
  const availableCopies = db.copies.filter((c) => c.status === 'Available').length;
  const checkedOutCopies = db.copies.filter((c) => c.status === 'CheckedOut').length;
  const reservedCopies = db.copies.filter((c) => c.status === 'Reserved').length;
  const maintenanceOrLostCopies = db.copies.filter(
    (c) => c.status === 'Lost' || c.status === 'Maintenance'
  ).length;

  const openLoans = db.loans.filter(
    (l) => l.status === 'Active' || l.status === 'Overdue'
  );
  const overdueLoans = db.loans.filter((l) => l.status === 'Overdue').length;
  const pendingRequests = db.loans.filter((l) => l.status === 'Pending').length;
  const overdueRatePercent =
    openLoans.length > 0
      ? Math.round((overdueLoans / openLoans.length) * 1000) / 10
      : 0;

  const unpaidFineBalance = db.fines
    .filter((f) => f.status === 'Unpaid')
    .reduce((sum, f) => sum + Math.max(0, f.amount - f.paid_amount), 0);
  const collectedFineTotal = db.fines.reduce((sum, f) => sum + f.paid_amount, 0);

  const genreCounts = new Map<string, number>();
  const bookMap = new Map(db.books.map((b) => [b.id, b]));
  const bookLoanCounts = new Map<string, number>();
  const monthMap = new Map<string, { checkouts: number; returns: number }>();

  for (const loan of db.loans) {
    if (loan.status === 'Pending' || loan.status === 'Rejected') continue;
    bookLoanCounts.set(loan.book_id, (bookLoanCounts.get(loan.book_id) ?? 0) + 1);
    const book = bookMap.get(loan.book_id);
    if (book) {
      for (const g of book.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }
    if (loan.checkout_date) {
      const checkoutMonth = loan.checkout_date.slice(0, 7);
      const entry = monthMap.get(checkoutMonth) ?? { checkouts: 0, returns: 0 };
      entry.checkouts += 1;
      monthMap.set(checkoutMonth, entry);
    }
    if (loan.returned_date) {
      const returnMonth = loan.returned_date.slice(0, 7);
      const retEntry = monthMap.get(returnMonth) ?? { checkouts: 0, returns: 0 };
      retEntry.returns += 1;
      monthMap.set(returnMonth, retEntry);
    }
  }

  return {
    total_titles: db.books.length,
    active_titles: activeTitles,
    total_copies: db.copies.length,
    available_copies: availableCopies,
    checked_out_copies: checkedOutCopies,
    reserved_copies: reservedCopies,
    maintenance_or_lost_copies: maintenanceOrLostCopies,
    active_loans: openLoans.length,
    overdue_loans: overdueLoans,
    pending_requests: pendingRequests,
    overdue_rate_percent: overdueRatePercent,
    active_members: db.members.filter((m) => m.status === 'Active').length,
    suspended_members: db.members.filter((m) => m.status === 'Suspended').length,
    unpaid_fine_balance: Math.round(unpaidFineBalance * 100) / 100,
    collected_fine_total: Math.round(collectedFineTotal * 100) / 100,
    pending_holds: db.reservations.filter(
      (r) => r.status === 'Queued' || r.status === 'ReadyForPickup'
    ).length,
    top_genres: [...genreCounts.entries()]
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    top_books: [...bookLoanCounts.entries()]
      .map(([book_id, loans]) => ({
        book_id,
        title: bookMap.get(book_id)?.title ?? book_id,
        loans,
      }))
      .sort((a, b) => b.loans - a.loans)
      .slice(0, 6),
    monthly_circulation: [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, data]) => ({ month, ...data })),
  };
}
