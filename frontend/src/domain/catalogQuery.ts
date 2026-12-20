import Fuse from 'fuse.js';
import type {
  AuthorityTerm,
  Book,
  BookFormat,
  Copy,
  LibraryDatabase,
  Loan,
  Reservation,
} from '../schemas/index.ts';
import { rankCatalogSemantically } from './semanticSearch.ts';
import { expandCrossScriptQueries } from './transliteration.ts';
import { rerankWithSerendipityILD } from './scholarlyIR.ts';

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
  rrfScore?: number;
}

export interface CatalogFilterState {
  query: string;
  genre: string;
  availability: 'all' | 'available' | 'waitlist';
  language: string;
  format: BookFormat | 'all';
  branch?: string;
  mood?: string;
  pace?: 'all' | 'Slow' | 'Medium' | 'Fast';
  examTrack?: string;
  accessibilityFeature?: string;
  hazardFreeOnly?: boolean;
  serendipityWeight?: number;
  seriesName?: string;
  tkLabel?: string;
  yearMin: number | null;
  yearMax: number | null;
  includeArchived: boolean;
  sortBy: 'relevance' | 'title' | 'newest' | 'popular';
  semanticMode?: boolean;
  hybridMode?: boolean;
  groupByWork?: boolean;
  page?: number;
  pageSize?: number;
}

export interface WorkCluster {
  workGroupId: string;
  primary: EnrichedBook;
  manifestations: EnrichedBook[];
  totalAvailableAcrossWork: number;
}

/**
 * Reciprocal Rank Fusion (RRF): `score(d) = sum(1 / (k + rank(d)))`.
 * Merges lexical BM25/Fuse rankings with dense vector semantic rankings without score-scale calibration.
 */
export function fuseReciprocalRank(
  lexicalOrderIds: string[],
  semanticOrderIds: string[],
  k = 60
): Map<string, number> {
  const scores = new Map<string, number>();
  lexicalOrderIds.forEach((id, idx) => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + idx + 1));
  });
  semanticOrderIds.forEach((id, idx) => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + idx + 1));
  });
  return scores;
}

/**
 * Resolves controlled Authority synonyms ("Kautilya" -> "Chanakya", "Vishnugupta", etc.)
 * and returns expanded search query strings plus matching controlled terms.
 */
export function expandQueryWithAuthority(
  query: string,
  authorityTerms: AuthorityTerm[]
): { expandedTerms: string[]; matchedAuthorities: AuthorityTerm[] } {
  const clean = query.trim().toLowerCase();
  if (!clean) return { expandedTerms: [], matchedAuthorities: [] };
  const expanded = new Set<string>([clean]);
  const matchedAuthorities: AuthorityTerm[] = [];

  for (const term of authorityTerms) {
    const allLabels = [term.authorized_term, term.variant_term, ...(term.see_also ?? [])];
    const hit = allLabels.some((lbl) => {
      const l = lbl.toLowerCase();
      return l.includes(clean) || clean.includes(l);
    });
    if (hit) {
      matchedAuthorities.push(term);
      allLabels.forEach((l) => expanded.add(l.toLowerCase()));
    }
  }
  return { expandedTerms: [...expanded], matchedAuthorities };
}

/**
 * Groups manifestations/editions sharing `book.work_group_id` into FRBR Work clusters.
 */
export function clusterCatalogByWork(items: EnrichedBook[]): WorkCluster[] {
  const grouped = new Map<string, EnrichedBook[]>();
  const standaloneOrder: string[] = [];

  for (const item of items) {
    const wg = item.book.work_group_id?.trim() || item.book.id;
    const arr = grouped.get(wg);
    if (arr) {
      arr.push(item);
    } else {
      grouped.set(wg, [item]);
      standaloneOrder.push(wg);
    }
  }

  return standaloneOrder.map((wg) => {
    const manifestations = grouped.get(wg) ?? [];
    const sorted = [...manifestations].sort(
      (a, b) => b.availableCopies - a.availableCopies || b.book.pub_year - a.book.pub_year
    );
    return {
      workGroupId: wg,
      primary: sorted[0]!,
      manifestations: sorted,
      totalAvailableAcrossWork: sorted.reduce((acc, m) => acc + m.availableCopies, 0),
    };
  });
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
  private readonly authorityTerms: AuthorityTerm[];
  private readonly fuse: Fuse<EnrichedBook>;

  constructor(db: LibraryDatabase) {
    this.enriched = enrichCatalog(db);
    this.authorityTerms = db.authority_terms ?? [];
    this.fuse = new Fuse(this.enriched, {
      keys: [
        { name: 'book.title', weight: 0.42 },
        { name: 'book.authors', weight: 0.25 },
        { name: 'book.translit_search', weight: 0.2 },
        { name: 'book.isbn_13', weight: 0.14 },
        { name: 'book.isbn_10', weight: 0.1 },
        { name: 'book.tags', weight: 0.12 },
        { name: 'book.genres', weight: 0.1 },
        { name: 'book.exam_tracks', weight: 0.1 },
        { name: 'book.mood_tags', weight: 0.08 },
        { name: 'book.synopsis', weight: 0.08 },
        { name: 'book.call_number', weight: 0.05 },
      ],
      threshold: 0.36,
      ignoreLocation: true,
      includeScore: true,
      minMatchCharLength: 2,
    });
    // Pre-warm Fuse Bitap matcher so the first user query stays sub-15ms
    if (this.enriched.length > 0) {
      this.fuse.search('aa');
    }
  }

  getAll(): EnrichedBook[] {
    return this.enriched;
  }

  getFacetOptions() {
    const genres = new Set<string>();
    const languages = new Set<string>();
    const formats = new Set<BookFormat>();
    const branches = new Set<string>();
    const moods = new Set<string>();
    const examTracks = new Set<string>();
    const seriesNames = new Set<string>();
    const tkLabels = new Set<string>();
    let minYear = Infinity;
    let maxYear = -Infinity;

    for (const item of this.enriched) {
      if (item.book.is_archived) continue;
      item.book.genres.forEach((g) => genres.add(g));
      item.book.mood_tags?.forEach((m) => moods.add(m));
      item.book.exam_tracks?.forEach((t) => examTracks.add(t));
      if (item.book.series_name?.trim()) seriesNames.add(item.book.series_name.trim());
      item.book.tk_labels?.forEach((lbl) => tkLabels.add(lbl));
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
      moods: [...moods].sort((a, b) => a.localeCompare(b)),
      examTracks: [...examTracks].sort((a, b) => a.localeCompare(b)),
      seriesNames: [...seriesNames].sort((a, b) => a.localeCompare(b)),
      tkLabels: [...tkLabels].sort((a, b) => a.localeCompare(b)),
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
    matchedAuthorities?: AuthorityTerm[];
  } {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const trimmedQuery = filters.query.trim();
    const crossScriptVariants = expandCrossScriptQueries(trimmedQuery);
    const { expandedTerms, matchedAuthorities } = expandQueryWithAuthority(
      trimmedQuery,
      this.authorityTerms
    );
    const seenLower = new Set<string>();
    const mergedTerms: string[] = [];
    for (const term of [...expandedTerms, ...crossScriptVariants]) {
      const key = term.toLowerCase();
      if (!seenLower.has(key)) {
        seenLower.add(key);
        mergedTerms.push(term);
      }
    }

    const runLexicalWithAliases = () => {
      const bestById = new Map<string, { item: EnrichedBook; score: number }>();
      const termsToQuery = mergedTerms.length > 0 ? mergedTerms.slice(0, 10) : [trimmedQuery];
      for (const term of termsToQuery) {
        for (const r of this.fuse.search(term)) {
          const score = r.score ?? 1;
          const prev = bestById.get(r.item.book.id);
          if (!prev || score < prev.score) {
            bestById.set(r.item.book.id, { item: r.item, score });
          }
        }
      }
      return [...bestById.values()].sort((a, b) => a.score - b.score);
    };

    let results: Array<{ item: EnrichedBook; score: number }>;
    if (trimmedQuery.length > 0 && filters.hybridMode) {
      const lexicalHits = runLexicalWithAliases();
      const semanticHits = rankCatalogSemantically(
        expandedTerms.join(' ') || trimmedQuery,
        this.enriched,
        100,
        0.04
      );
      const rrfMap = fuseReciprocalRank(
        lexicalHits.map((h) => h.item.book.id),
        semanticHits.map((h) => h.summary.book.id)
      );
      const semanticLookup = new Map(semanticHits.map((s) => [s.summary.book.id, s]));
      const byId = new Map<string, EnrichedBook>();
      for (const h of lexicalHits) byId.set(h.item.book.id, h.item);
      for (const s of semanticHits) byId.set(s.summary.book.id, s.summary);

      results = [...rrfMap.entries()]
        .map(([id, rrf]) => {
          const base = byId.get(id)!;
          const sem = semanticLookup.get(id);
          return {
            item: {
              ...base,
              rrfScore: Math.round(rrf * 1000) / 1000,
              semanticScore: sem?.score,
              matchedConcepts: sem?.matchedConcepts,
            },
            score: 1 - rrf,
          };
        })
        .sort((a, b) => a.score - b.score);
    } else if (trimmedQuery.length > 0 && filters.semanticMode) {
      const semanticHits = rankCatalogSemantically(trimmedQuery, this.enriched, 100, 0.04);
      results = semanticHits.map((hit) => ({
        item: {
          ...hit.summary,
          semanticScore: hit.score,
          matchedConcepts: hit.matchedConcepts,
        },
        score: 1 - hit.score,
      }));
    } else if (trimmedQuery.length > 0) {
      results = runLexicalWithAliases();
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
      if (filters.mood && filters.mood !== 'all' && !(book.mood_tags ?? []).includes(filters.mood)) {
        return false;
      }
      if (filters.pace && filters.pace !== 'all' && book.pace !== filters.pace) {
        return false;
      }
      if (
        filters.examTrack &&
        filters.examTrack !== 'all' &&
        !(book.exam_tracks ?? []).includes(filters.examTrack)
      ) {
        return false;
      }
      if (filters.accessibilityFeature && filters.accessibilityFeature !== 'all') {
        const legacyTags = book.accessibility_features ?? [];
        const schemaFeats = book.a11y_schema?.accessibilityFeature ?? [];
        if (![...legacyTags, ...schemaFeats].includes(filters.accessibilityFeature)) {
          return false;
        }
      }
      if (filters.hazardFreeOnly) {
        const hazards = book.a11y_schema?.accessibilityHazard ?? ['none'];
        if (!hazards.every((h) => h === 'none' || h.startsWith('no'))) {
          return false;
        }
      }
      if (
        filters.seriesName &&
        filters.seriesName !== 'all' &&
        (book.series_name ?? '').trim() !== filters.seriesName
      ) {
        return false;
      }
      if (
        filters.tkLabel &&
        filters.tkLabel !== 'all' &&
        !(book.tk_labels ?? []).includes(filters.tkLabel)
      ) {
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
    const sortedItems = filtered.map((r) => r.item);
    const allItems =
      filters.serendipityWeight && filters.serendipityWeight > 0
        ? rerankWithSerendipityILD(sortedItems, filters.serendipityWeight)
        : sortedItems;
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
      matchedAuthorities,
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
