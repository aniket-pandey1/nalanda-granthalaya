import type {
  AnonymousCirculationStat,
  BookReview,
  Copy,
  CrewWeedingCandidate,
  KAnonymousCohort,
  Loan,
  Reservation,
} from '../schemas/index.ts';
import type { Book } from '../schemas/book.ts';

export interface TurnoverDemandItem {
  bookId: string;
  title: string;
  totalCopies: number;
  totalCheckouts: number;
  activeWaitlist: number;
  turnoverRatio: number;
  holdToCopyRatio: number;
  recommendation: 'AcquireMoreCopies' | 'Optimal' | 'PromoteOrWeed';
}

export interface PersonalStoryGraphSummary {
  totalLoans: number;
  booksCompleted: number;
  genreBreakdown: Array<{ label: string; count: number; pct: number }>;
  formatBreakdown: Array<{ label: string; count: number; pct: number }>;
  moodBreakdown: Array<{ label: string; count: number; pct: number }>;
  paceBreakdown: Array<{ label: string; count: number; pct: number }>;
  monthlyActivity: Array<{ month: string; count: number }>;
}

/**
 * Computes CREW / MUSTIE weeding candidates client-side (mirrors SQL RPC `get_crew_weeding_candidates`).
 * CREW evaluates age + low circulation; MUSTIE adds digital/open-access replacement suggestion.
 */
export function computeCrewWeedingCandidates(
  books: Book[],
  copies: Copy[],
  loans: Loan[],
  currentYear = new Date().getFullYear()
): CrewWeedingCandidate[] {
  const copiesByBook = new Map<string, Copy[]>();
  for (const c of copies) {
    const arr = copiesByBook.get(c.book_id) ?? [];
    arr.push(c);
    copiesByBook.set(c.book_id, arr);
  }

  const checkoutsByBook = new Map<string, number>();
  for (const l of loans) {
    checkoutsByBook.set(l.book_id, (checkoutsByBook.get(l.book_id) ?? 0) + 1);
  }

  const rows: CrewWeedingCandidate[] = [];
  for (const b of books) {
    if (b.is_archived) continue;
    const bookCopies = copiesByBook.get(b.id) ?? [];
    const totalCopies = bookCopies.length;
    const damagedCopies = bookCopies.filter((c) => c.condition === 'Damaged').length;
    const totalBorrows = checkoutsByBook.get(b.id) ?? 0;
    const age = Math.max(0, currentYear - b.pub_year);

    const lastCheckoutDate =
      loans
        .filter((l) => l.book_id === b.id && l.checkout_date)
        .map((l) => l.checkout_date!)
        .sort()
        .pop() ?? null;

    const flags: string[] = [];
    if (age >= 12 && totalBorrows <= 1) flags.push('Superseded/LowUse (CREW Age)');
    if (damagedCopies > 0) flags.push('Ugly/Worn (MUSTIE-U)');
    if (b.digital_url && totalCopies > 1 && totalBorrows <= 1) flags.push('Elsewhere Digital (MUSTIE-E)');
    if (age >= 5 && totalBorrows <= 2 && totalCopies >= 2) flags.push('Trivial/Duplicate Idle');

    const turnoverRatio = Math.round((totalBorrows / Math.max(1, totalCopies)) * 100) / 100;

    rows.push({
      book_id: b.id,
      title: b.title,
      genre: b.genres[0] ?? 'General',
      pub_year: b.pub_year,
      total_copies: totalCopies,
      total_borrows: totalBorrows,
      last_checkout_date: lastCheckoutDate,
      damaged_copies: damagedCopies,
      mustie_flags: flags,
      turnover_ratio: turnoverRatio,
    });
  }

  return rows.sort(
    (a, b) =>
      b.mustie_flags.length - a.mustie_flags.length ||
      a.turnover_ratio - b.turnover_ratio ||
      a.pub_year - b.pub_year
  );
}

/**
 * Forecasts acquisition & weed signals using Turnover Ratio (checkouts / copies)
 * and Waitlist Hold-to-Copy Ratio (>= 2.0 holds per copy signals urgent copy purchase).
 */
export function computeTurnoverDemandForecast(
  books: Book[],
  copies: Copy[],
  loans: Loan[],
  reservations: Reservation[]
): TurnoverDemandItem[] {
  const copyCountByBook = new Map<string, number>();
  for (const c of copies) {
    copyCountByBook.set(c.book_id, (copyCountByBook.get(c.book_id) ?? 0) + 1);
  }
  const loanCountByBook = new Map<string, number>();
  for (const l of loans) {
    loanCountByBook.set(l.book_id, (loanCountByBook.get(l.book_id) ?? 0) + 1);
  }
  const waitlistByBook = new Map<string, number>();
  for (const r of reservations) {
    if (r.status === 'Queued' || r.status === 'ReadyForPickup') {
      waitlistByBook.set(r.book_id, (waitlistByBook.get(r.book_id) ?? 0) + 1);
    }
  }

  return books
    .filter((b) => !b.is_archived)
    .map((b) => {
      const totalCopies = Math.max(1, copyCountByBook.get(b.id) ?? 0);
      const totalCheckouts = loanCountByBook.get(b.id) ?? 0;
      const activeWaitlist = waitlistByBook.get(b.id) ?? 0;
      const turnoverRatio = Math.round((totalCheckouts / totalCopies) * 100) / 100;
      const holdToCopyRatio = Math.round((activeWaitlist / totalCopies) * 100) / 100;

      const recommendation: TurnoverDemandItem['recommendation'] =
        holdToCopyRatio >= 1 || turnoverRatio >= 2.5
          ? 'AcquireMoreCopies'
          : totalCheckouts === 0
            ? 'PromoteOrWeed'
            : 'Optimal';

      return {
        bookId: b.id,
        title: b.title,
        totalCopies: copyCountByBook.get(b.id) ?? 0,
        totalCheckouts,
        activeWaitlist,
        turnoverRatio,
        holdToCopyRatio,
        recommendation,
      };
    })
    .sort((a, b) => b.holdToCopyRatio - a.holdToCopyRatio || b.turnoverRatio - a.turnoverRatio);
}

/**
 * Enforces k-anonymity (default k = 5) over anonymous subject/branch circulation counters,
 * suppressing small-cohort counts so patrons cannot be re-identified via niche intersection attacks.
 */
export function buildKAnonymousCohorts(
  stats: AnonymousCirculationStat[],
  minCohortSize = 5
): KAnonymousCohort[] {
  const byGenre = new Map<string, number>();
  for (const s of stats) {
    byGenre.set(s.genre, (byGenre.get(s.genre) ?? 0) + s.borrow_count);
  }
  return [...byGenre.entries()]
    .map(([genre, total]) => ({
      cohort_label: total >= minCohortSize ? genre : `${genre} (Suppressed k<${minCohortSize})`,
      borrow_total: total >= minCohortSize ? total : 0,
      suppressed: total < minCohortSize,
    }))
    .sort((a, b) => b.borrow_total - a.borrow_total || a.cohort_label.localeCompare(b.cohort_label));
}

/**
 * Aggregates StoryGraph-style personal charts (genre/format/mood/pace/monthly cadence) for a patron.
 */
export function buildPersonalStoryGraph(
  memberId: string,
  books: Book[],
  loans: Loan[],
  reviews: BookReview[]
): PersonalStoryGraphSummary {
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const myLoans = loans.filter((l) => l.member_id === memberId);
  const myReviews = reviews.filter((r) => r.member_id === memberId);
  const completedCount = myLoans.filter((l) => l.status === 'Returned').length;

  const tally = (entries: string[]) => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      if (!e) continue;
      counts.set(e, (counts.get(e) ?? 0) + 1);
    }
    const total = Math.max(1, [...counts.values()].reduce((acc, n) => acc + n, 0));
    return [...counts.entries()]
      .map(([label, count]) => ({
        label,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  };

  const genres: string[] = [];
  const formats: string[] = [];
  const moods: string[] = [];
  const paces: string[] = [];
  const monthsMap = new Map<string, number>();

  for (const loan of myLoans) {
    const book = bookMap.get(loan.book_id);
    if (!book) continue;
    genres.push(...book.genres);
    formats.push(book.format);
    if (book.mood_tags?.length) moods.push(...book.mood_tags);
    if (book.pace) paces.push(book.pace);
    const month = (loan.checkout_date ?? loan.created_at ?? '').slice(0, 7);
    if (month.length === 7) {
      monthsMap.set(month, (monthsMap.get(month) ?? 0) + 1);
    }
  }

  for (const rev of myReviews) {
    if (rev.mood_tags?.length) moods.push(...rev.mood_tags);
    if (rev.pace) paces.push(rev.pace);
  }

  return {
    totalLoans: myLoans.length,
    booksCompleted: completedCount,
    genreBreakdown: tally(genres).slice(0, 6),
    formatBreakdown: tally(formats),
    moodBreakdown: tally(moods).slice(0, 6),
    paceBreakdown: tally(paces),
    monthlyActivity: [...monthsMap.entries()]
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => a.month.localeCompare(b.month)),
  };
}
