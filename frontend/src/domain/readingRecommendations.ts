import type { EnrichedBook } from '../domain/catalogQuery.ts';
import type {
  Book,
  BookReview,
  Loan,
  Member,
  PatronBookNote,
  ReadingListItem,
  Reservation,
} from '../schemas/index.ts';

export interface RecommendedBook {
  item: EnrichedBook;
  score: number;
  reason: string;
}

export interface ReadingCertificateStats {
  year: number;
  memberName: string;
  memberCode: string;
  booksCompleted: number;
  totalPagesRead: number;
  reviewsWritten: number;
  topGenre: string;
  completedTitles: string[];
}

export function buildPersonalizedRecommendations(input: {
  enrichedCatalog: EnrichedBook[];
  member: Member | null;
  loans: Loan[];
  reservations: Reservation[];
  readingLists: ReadingListItem[];
  reviews: BookReview[];
  patronNotes: PatronBookNote[];
  limit?: number;
}): RecommendedBook[] {
  const {
    enrichedCatalog,
    member,
    loans,
    reservations,
    readingLists,
    reviews,
    patronNotes,
    limit = 6,
  } = input;

  if (!enrichedCatalog.length) return [];

  const memberId = member?.id ?? null;
  const seenIds = new Set<string>();
  const genreWeights = new Map<string, number>();
  const authorWeights = new Map<string, number>();
  const tagWeights = new Map<string, number>();
  const langWeights = new Map<string, number>();

  const bumpWeight = (book: Book, weight: number) => {
    for (const genre of book.genres) {
      genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + weight);
    }
    langWeights.set(book.language, (langWeights.get(book.language) ?? 0) + weight * 0.5);
    for (const author of book.authors) {
      authorWeights.set(author, (authorWeights.get(author) ?? 0) + weight);
    }
    for (const tag of book.concept_tags ?? []) {
      const normalized = tag.toLowerCase();
      tagWeights.set(normalized, (tagWeights.get(normalized) ?? 0) + weight * 0.6);
    }
  };

  const bookById = new Map(enrichedCatalog.map((e) => [e.book.id, e.book]));

  if (memberId) {
    for (const l of loans) {
      if (l.member_id !== memberId) continue;
      seenIds.add(l.book_id);
      const book = bookById.get(l.book_id);
      if (book) bumpWeight(book, l.status === 'Returned' ? 3 : 2.5);
    }
    for (const r of reservations) {
      if (r.member_id !== memberId) continue;
      seenIds.add(r.book_id);
      const book = bookById.get(r.book_id);
      if (book) bumpWeight(book, 1.5);
    }
    for (const rl of readingLists) {
      if (rl.member_id !== memberId) continue;
      seenIds.add(rl.book_id);
      const book = bookById.get(rl.book_id);
      if (book) bumpWeight(book, rl.shelf === 'finished' ? 3 : 2);
    }
    for (const rev of reviews) {
      if (rev.member_id !== memberId || rev.rating < 4) continue;
      const book = bookById.get(rev.book_id);
      if (book) bumpWeight(book, 3);
    }
    for (const note of patronNotes) {
      if (note.member_id !== memberId) continue;
      const book = bookById.get(note.book_id);
      if (book && note.current_page > 10) bumpWeight(book, 1.5);
    }
  }

  const activeCandidates = enrichedCatalog.filter(
    (item) => !item.book.is_archived && !seenIds.has(item.book.id)
  );
  const pool =
    activeCandidates.length > 0
      ? activeCandidates
      : enrichedCatalog.filter((item) => !item.book.is_archived);

  const scored = pool.map((item) => {
    const { book } = item;
    let score = 0;
    const reasons: string[] = [];

    for (const g of book.genres) {
      const gWeight = genreWeights.get(g) ?? 0;
      if (gWeight > 0) {
        score += gWeight * 2.2;
        if (reasons.length === 0) reasons.push(`Genre affinity: ${g}`);
      }
    }

    const matchedAuthors = book.authors.filter((a) => (authorWeights.get(a) ?? 0) > 0);
    if (matchedAuthors.length > 0) {
      score += matchedAuthors.reduce((acc, a) => acc + (authorWeights.get(a) ?? 0) * 2.8, 0);
      reasons.unshift(`By ${matchedAuthors[0]}`);
    }

    const matchedTags = (book.concept_tags ?? []).filter(
      (tag) => (tagWeights.get(tag.toLowerCase()) ?? 0) > 0
    );
    if (matchedTags.length > 0) {
      score += matchedTags.length * 1.8;
      reasons.push(`Topic: ${matchedTags.slice(0, 2).join(', ')}`);
    }

    const ratingVal = item.averageRating ?? 0;
    score += (langWeights.get(book.language) ?? 0) * 0.7;
    score += ratingVal * 0.65;
    if (item.availableCopies > 0) score += 1.2;
    score += Math.min(2, item.totalBorrowCount * 0.25);

    const primaryGenre = book.genres[0] ?? 'General';
    const reason =
      reasons[0] ??
      (ratingVal >= 4
        ? `Top-rated in ${primaryGenre}`
        : `Popular in ${primaryGenre}`);

    return {
      item,
      score: Math.round(score * 100) / 100,
      reason,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (b.item.averageRating ?? 0) - (a.item.averageRating ?? 0) ||
      b.item.totalBorrowCount - a.item.totalBorrowCount ||
      a.item.book.title.localeCompare(b.item.book.title)
  );

  return scored.slice(0, limit);
}

export function computeReadingCertificateStats(input: {
  member: Member;
  loans: Loan[];
  books: Book[];
  patronNotes: PatronBookNote[];
  reviews: BookReview[];
  year?: number;
}): ReadingCertificateStats {
  const year = input.year ?? new Date().getFullYear();
  const bookById = new Map(input.books.map((b) => [b.id, b]));
  const returnedLoans = input.loans.filter(
    (l) => l.member_id === input.member.id && l.status === 'Returned'
  );
  const completedNoteBookIds = new Set(
    input.patronNotes
      .filter((n) => n.member_id === input.member.id && n.current_page > 0 && n.current_page >= n.total_pages)
      .map((n) => n.book_id)
  );

  const uniqueCompletedBookIds = new Set<string>([
    ...returnedLoans.map((l) => l.book_id),
    ...completedNoteBookIds,
  ]);

  const completedTitles: string[] = [];
  const genreCounts = new Map<string, number>();
  for (const id of uniqueCompletedBookIds) {
    const book = bookById.get(id);
    if (book) {
      completedTitles.push(book.title);
      for (const g of book.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }
  }

  let topGenre = 'General Commons';
  let bestCount = -1;
  for (const [g, count] of genreCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      topGenre = g;
    }
  }

  const loggedPages = input.patronNotes
    .filter((n) => n.member_id === input.member.id)
    .reduce((sum, n) => sum + Math.max(0, n.current_page), 0);
  const estimatedLoanPages = uniqueCompletedBookIds.size * 220;
  const totalPagesRead = Math.max(loggedPages, estimatedLoanPages);

  const reviewsWritten = input.reviews.filter(
    (r) => r.member_id === input.member.id
  ).length;

  return {
    year,
    memberName: input.member.full_name,
    memberCode: input.member.member_code,
    booksCompleted: uniqueCompletedBookIds.size,
    totalPagesRead,
    reviewsWritten,
    topGenre,
    completedTitles,
  };
}
