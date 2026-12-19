import type {
  Book,
  BookDonation,
  BookReview,
  EventRsvp,
  Loan,
  PatronBookNote,
  ReadingListItem,
  SpaceBooking,
} from '../schemas';

export interface ReadingBadge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  progressLabel: string;
  accent: 'emerald' | 'amber' | 'sky' | 'rose' | 'slate';
}

export interface ReadingAchievementsSummary {
  earnedCount: number;
  totalBadges: number;
  onTimeStreak: number;
  distinctGenresRead: number;
  totalQuotesSaved: number;
  badges: ReadingBadge[];
}

export function computeReadingAchievements(params: {
  memberId: string;
  readingGoalYearly: number;
  loans: Loan[];
  readingList: ReadingListItem[];
  reviews: BookReview[];
  books: Book[];
  notes?: PatronBookNote[];
  donations?: BookDonation[];
  rsvps?: EventRsvp[];
  spaceBookings?: SpaceBooking[];
}): ReadingAchievementsSummary {
  const {
    memberId,
    readingGoalYearly,
    loans,
    readingList,
    reviews,
    books,
    notes = [],
    donations = [],
    rsvps = [],
    spaceBookings = [],
  } = params;

  const bookMap = new Map(books.map((b) => [b.id, b]));
  const memberLoans = loans
    .filter((l) => l.member_id === memberId)
    .sort((a, b) => (a.checkout_date ?? '').localeCompare(b.checkout_date ?? ''));
  const finishedLoans = memberLoans.filter((l) => l.status === 'Returned');
  const memberList = readingList.filter((e) => e.member_id === memberId);
  const finishedShelfCount = memberList.filter((e) => e.shelf === 'finished').length;
  const memberReviews = reviews.filter((r) => r.member_id === memberId);
  const memberNotes = notes.filter((n) => n.member_id === memberId && n.quotes_notes.trim().length > 0);

  const uniqueReadBookIds = new Set<string>([
    ...finishedLoans.map((l) => l.book_id),
    ...memberList.filter((e) => e.shelf === 'finished').map((e) => e.book_id),
  ]);

  const distinctGenres = new Set<string>();
  let heritageCount = 0;
  for (const bookId of uniqueReadBookIds) {
    const book = bookMap.get(bookId);
    if (!book) continue;
    for (const genre of book.genres) {
      distinctGenres.add(genre);
    }
    if (
      book.genres.some((g) => ['Philosophy', 'History', 'Poetry'].includes(g)) ||
      book.language === 'Hindi' ||
      book.language === 'Bengali'
    ) {
      heritageCount += 1;
    }
  }

  // On-time return streak: count trailing returned loans where returned_date <= due_date
  let currentStreak = 0;
  for (let i = finishedLoans.length - 1; i >= 0; i -= 1) {
    const loan = finishedLoans[i];
    if (loan?.returned_date && loan.due_date && loan.returned_date.slice(0, 10) <= loan.due_date) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  const completedCount = Math.max(uniqueReadBookIds.size, finishedShelfCount);
  const communityActions =
    donations.filter((d) => d.donor_id === memberId).length +
    rsvps.filter((r) => r.member_id === memberId && r.status !== 'Cancelled').length +
    spaceBookings.filter((b) => b.member_id === memberId && b.status !== 'Cancelled').length;

  const badges: ReadingBadge[] = [
    {
      id: 'first-read',
      title: 'First Chapter Completed',
      description: 'Return your first library loan or finish a shelved title.',
      earned: completedCount >= 1,
      progressLabel: `${Math.min(completedCount, 1)}/1 finished`,
      accent: 'emerald',
    },
    {
      id: 'punctual-scholar',
      title: 'Punctual Return Streak',
      description: 'Return 2 or more consecutive books on or before their due date.',
      earned: currentStreak >= 2,
      progressLabel: `${currentStreak}/2 on-time streak`,
      accent: 'sky',
    },
    {
      id: 'genre-explorer',
      title: 'Genre Explorer',
      description: 'Complete titles across at least 3 distinct genres.',
      earned: distinctGenres.size >= 3,
      progressLabel: `${distinctGenres.size}/3 genres`,
      accent: 'amber',
    },
    {
      id: 'critics-quill',
      title: 'Community Reviewer',
      description: 'Publish a verified book rating and review for fellow readers.',
      earned: memberReviews.length >= 1,
      progressLabel: `${memberReviews.length}/1 reviews`,
      accent: 'amber',
    },
    {
      id: 'heritage-keeper',
      title: 'Nalanda Heritage Reader',
      description: 'Read a Philosophy, History, Poetry, or regional Indian classic.',
      earned: heritageCount >= 1,
      progressLabel: `${heritageCount}/1 heritage titles`,
      accent: 'rose',
    },
    {
      id: 'notes-archivist',
      title: 'Margin & Quote Collector',
      description: 'Save reading progress or personal quotes in the Digital Reader.',
      earned: memberNotes.length >= 1,
      progressLabel: `${memberNotes.length}/1 annotated books`,
      accent: 'sky',
    },
    {
      id: 'commons-patron',
      title: 'Library Commons Champion',
      description: 'Book a study pod, RSVP to an event, or donate a volume.',
      earned: communityActions >= 1,
      progressLabel: `${communityActions}/1 commons actions`,
      accent: 'emerald',
    },
    {
      id: 'yearly-goal',
      title: 'Annual Goal Achiever',
      description: `Reach your personal yearly reading goal (${readingGoalYearly} books).`,
      earned: completedCount >= readingGoalYearly,
      progressLabel: `${completedCount}/${readingGoalYearly} yearly goal`,
      accent: 'amber',
    },
  ];

  return {
    earnedCount: badges.filter((b) => b.earned).length,
    totalBadges: badges.length,
    onTimeStreak: currentStreak,
    distinctGenresRead: distinctGenres.size,
    totalQuotesSaved: memberNotes.length,
    badges,
  };
}
