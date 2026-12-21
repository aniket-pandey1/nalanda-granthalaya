import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Calendar,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  Flame,
  Lightbulb,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  ThumbsUp,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type { Book, Member, ReadingShelf } from '../schemas/index.ts';
import { checkRenewEligibility, getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import { computeReadingAchievements } from '../domain/readingBadges.ts';
import { buildPersonalStoryGraph } from '../domain/collectionAnalytics.ts';
import {
  buildPersonalizedRecommendations,
  computeReadingCertificateStats,
} from '../domain/readingRecommendations.ts';
import { diffDays, toISODate } from '../domain/dateUtils.ts';
import { StatusBadge, loanStatusTone } from '../components/StatusBadge.tsx';
import { DigitalReaderModal } from '../components/DigitalReaderModal.tsx';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import {
  exportCollectionToBibTeXBundle,
  exportCollectionToZoteroCsl,
} from '../services/fairAndArchiveApis.ts';
import { buildPatronConsentDefaults } from '../domain/phase9Governance.ts';
import { buildPatronDataTakeoutJson } from '../services/phase9StandardsApis.ts';
import {
  evaluateAutomatedPatronBlocks,
  isProxyAuthorizationActive,
} from '../domain/phase10Governance.ts';
import { buildUpiPaymentUri, generateQrDataUrl } from '../services/barcodePrint.ts';
import { lookupBookByIsbn } from '../services/isbnLookup.ts';
import { parseGoodreadsExportCsv, type GoodreadsImportPreview } from '../services/goodreadsImport.ts';
import {
  listOfflineCachedBooks,
  removeBookFromOpfsCabinet,
  type OfflineCachedBookMeta,
} from '../services/opfsOfflineCabinet.ts';
import {
  enrollBrowserPasskey,
  isWebAuthnSupported,
} from '../services/hardwareAndAuthApis.ts';
import {
  disableBrowserAlerts,
  downloadIcsEvent,
  enableBrowserAlerts,
  getBrowserAlertsOptIn,
  notifyBrowserIfOptedIn,
} from '../services/calendarExport.ts';
import { UI_LANGUAGE_OPTIONS, useI18n } from '../i18n/translations.ts';

const Phase11PatronServicesPanel = lazy(() =>
  import('../components/Phase11PatronServicesPanel.tsx').then((m) => ({
    default: m.Phase11PatronServicesPanel,
  }))
);

const Phase12PatronWalletPanel = lazy(() =>
  import('../components/Phase12PatronWalletPanel.tsx').then((m) => ({
    default: m.Phase12PatronWalletPanel,
  }))
);

const Phase13CartAndPrivacyPanel = lazy(() =>
  import('../components/Phase13CartAndPrivacyPanel.tsx').then((m) => ({
    default: m.Phase13CartAndPrivacyPanel,
  }))
);

interface PatronPortalPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  onOpenAuth: () => void;
  onSelectBook?: (bookId: string) => void;
  onRenewLoan: (loanId: string) => Promise<void>;
  onCancelHold: (reservationId: string) => Promise<void>;
  onToggleHoldFreeze?: (
    reservationId: string,
    freeze: boolean,
    frozenUntil?: string | null
  ) => Promise<unknown>;
  onDeleteSearchAlert?: (id: string) => Promise<void>;
  onAskLibrarian?: (input: { subject: string; question: string }) => Promise<unknown>;
  onSetReadingShelf: (bookId: string, shelf: ReadingShelf | null) => Promise<void>;
  onSaveBookReview: (bookId: string, rating: number, reviewText: string) => Promise<void>;
  onSavePatronNote: (input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks?: number[];
  }) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onSubmitFineUpiReference?: (fineId: string, upiReference: string) => Promise<void>;
  onUpdateProfile: (updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
    reading_goal_yearly?: number;
    auto_purge_loan_history?: boolean;
    public_profile_enabled?: boolean;
  }) => Promise<void>;
  onToggleChallengeSlot?: (challengeId: string, promptId: string, bookId?: string | null) => Promise<void>;
  onSubmitSuggestion: (input: {
    isbn: string;
    title: string;
    authors: string;
    notes: string;
  }) => Promise<void>;
  onToggleSuggestionUpvote: (suggestionId: string) => Promise<void>;
  onLogReadingSession?: (input: {
    bookId?: string | null;
    minutesRead: number;
    pagesRead: number;
    notes?: string;
  }) => Promise<unknown>;
  onLinkHouseholdMember?: (memberCode: string, role?: 'Adult' | 'Youth' | 'Minor') => Promise<unknown>;
  onRequestHomebound?: (input: { bookTitle: string; routeName?: string; notes?: string }) => Promise<unknown>;
  onRegisterPasskey?: (credId: string, rpId: string, deviceLabel: string) => Promise<unknown>;
  onStageHoldFulfillment?: (
    reservationId: string,
    mode: 'Desk' | 'SmartLocker' | 'Curbside',
    lockerCode?: string,
    curbsideBay?: string
  ) => Promise<unknown>;
  onMarkCurbsideArrived?: (reservationId: string, bay?: string) => Promise<unknown>;
  onSaveConsent?: (
    purpose: 'email_alerts' | 'reading_history' | 'personalized_recs' | 'community_directory',
    granted: boolean
  ) => Promise<unknown>;
  onExecuteDpdpErasure?: () => Promise<{ erasedLoans: number; erasedNotes: number }>;
  onUpdateLoanClaimStatus?: (
    loanId: string,
    action: 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'FoundInLibrary' | 'PaidReplacement',
    replacementFee?: number
  ) => Promise<unknown>;
  onCreateProxyAuthorization?: (input: {
    proxyMemberId: string;
    proxyName: string;
    canCheckout: boolean;
    canPickupHolds: boolean;
    expiresAt: string;
  }) => Promise<unknown>;
  onRevokeProxyAuthorization?: (id: string) => Promise<unknown>;
  onIssueVirtualCard?: () => Promise<unknown>;
  onSaveNoticePrefs?: (prefs: Record<string, unknown>) => Promise<void>;
  onPlaceBatchHoldGroup?: (bookIds: string[]) => Promise<unknown>;
  onBookMemoryLab?: (input: Omit<import('../schemas/index.ts').DiyMemoryLabBooking, 'id' | 'member_id' | 'member_name' | 'status' | 'created_at'>) => Promise<unknown>;
  onRequestAltFormat?: (input: {
    bookId: string;
    requestedFormat: import('../schemas/index.ts').AlternativeFormatRequest['requested_format'];
  }) => Promise<unknown>;
  onSelfRenewEcard?: () => Promise<unknown>;
  onSetReservationExpiry?: (reservationId: string, expiresAt: string | null) => Promise<unknown>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onRemoveFromCart?: (bookId: string) => Promise<void>;
  onToggleHidePatronName?: (hide: boolean) => Promise<void>;
}

const SHELF_META: Record<ReadingShelf, string> = {
  want_to_read: 'Want to Read',
  reading: 'Currently Reading',
  finished: 'Finished',
};

export function PatronPortalPage({
  snapshot,
  currentMember,
  onOpenAuth,
  onSelectBook,
  onRenewLoan,
  onCancelHold,
  onToggleHoldFreeze,
  onDeleteSearchAlert,
  onAskLibrarian,
  onSetReadingShelf,
  onSaveBookReview,
  onSavePatronNote,
  onMarkNotificationRead,
  onSubmitFineUpiReference,
  onUpdateProfile,
  onToggleChallengeSlot,
  onSubmitSuggestion,
  onToggleSuggestionUpvote,
  onLogReadingSession,
  onLinkHouseholdMember,
  onRequestHomebound,
  onRegisterPasskey,
  onStageHoldFulfillment,
  onMarkCurbsideArrived,
  onSaveConsent,
  onExecuteDpdpErasure,
  onUpdateLoanClaimStatus,
  onCreateProxyAuthorization,
  onRevokeProxyAuthorization,
  onIssueVirtualCard,
  onSaveNoticePrefs,
  onPlaceBatchHoldGroup,
  onBookMemoryLab,
  onRequestAltFormat,
  onSelfRenewEcard,
  onSetReservationExpiry,
  onDeleteReview,
  onRemoveFromCart,
  onToggleHidePatronName,
}: PatronPortalPageProps) {
  const [proxyNameDraft, setProxyNameDraft] = useState('');
  const [proxyMemberIdDraft, setProxyMemberIdDraft] = useState('');
  const { t, l, lang, setLang } = useI18n();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [readingGoal, setReadingGoal] = useState(12);
  const [autoPurge, setAutoPurge] = useState(false);
  const [publicProfile, setPublicProfile] = useState(false);
  const [shelfFilter, setShelfFilter] = useState<'all' | ReadingShelf>('all');
  const [goodreadsPreview, setGoodreadsPreview] = useState<GoodreadsImportPreview | null>(null);
  const [readerBook, setReaderBook] = useState<Book | null>(null);

  const [showCardModal, setShowCardModal] = useState(false);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [memberQrUrl, setMemberQrUrl] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [upiDrafts, setUpiDrafts] = useState<Record<string, string>>({});
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => getBrowserAlertsOptIn());

  // Book suggestion form
  const [sugIsbn, setSugIsbn] = useState('');
  const [sugTitle, setSugTitle] = useState('');
  const [sugAuthors, setSugAuthors] = useState('');
  const [sugNotes, setSugNotes] = useState('');
  const [sugLookupBusy, setSugLookupBusy] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [logMinutes, setLogMinutes] = useState(25);
  const [logPages, setLogPages] = useState(18);
  const [logNotes, setLogNotes] = useState('');
  const [householdMemberCode, setHouseholdMemberCode] = useState('MEM-006');
  const [homeboundTitle, setHomeboundTitle] = useState('');
  const [homeboundRoute, setHomeboundRoute] = useState('Senior Outreach South Loop');
  const [refSubj, setRefSubj] = useState('');
  const [refQ, setRefQ] = useState('');
  const [offlineCabinet, setOfflineCabinet] = useState<OfflineCachedBookMeta[]>(() =>
    listOfflineCachedBooks()
  );

  useEffect(() => {
    if (currentMember) {
      setFullName(currentMember.full_name);
      setPhone(currentMember.phone);
      setNotifyEmail(currentMember.notify_email);
      setReadingGoal(currentMember.reading_goal_yearly ?? 12);
      setAutoPurge(Boolean(currentMember.auto_purge_loan_history));
      setPublicProfile(Boolean(currentMember.public_profile_enabled));
    }
  }, [currentMember]);

  useEffect(() => {
    if (!currentMember || !showCardModal) return;
    let active = true;
    generateQrDataUrl(currentMember.member_code, 200)
      .then((url) => {
        if (active) setMemberQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentMember, showCardModal]);

  const myFines = currentMember
    ? snapshot.fines.filter((f) => f.member_id === currentMember.id)
    : [];
  const unpaidTotal = currentMember
    ? getMemberUnpaidFineTotal(currentMember.id, myFines)
    : 0;

  useEffect(() => {
    const upi = snapshot.library_settings.upi_id?.trim();
    if (!currentMember || !upi || unpaidTotal <= 0) {
      setUpiQrUrl('');
      return;
    }
    let active = true;
    const uri = buildUpiPaymentUri({
      upiId: upi,
      payeeName: snapshot.library_settings.library_name,
      amount: unpaidTotal,
      note: `Library Fine ${currentMember.member_code}`,
    });
    generateQrDataUrl(uri, 160)
      .then((url) => {
        if (active) setUpiQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentMember, snapshot.library_settings.upi_id, snapshot.library_settings.library_name, unpaidTotal]);

  if (!currentMember) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <User className="mx-auto h-10 w-10 text-emerald-800" aria-hidden="true" />
        <h1 className="mt-3 font-serif-display text-2xl font-bold text-stone-900">
          {l('Patron Self-Service Portal', 'पाठक स्व-सेवा पोर्टल')}
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          {l(
            'Sign in with your Supabase account, GitHub OAuth, or switch to a Demo Patron account to view active loans, digital library card, reading shelves, holds, and book suggestions.',
            'सक्रिय ऋण, डिजिटल पुस्तकालय कार्ड, पठन सूची, होल्ड व अनुशंसाएँ देखने के लिए लॉगिन करें।'
          )}
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800"
        >
          {l('Sign In / Switch Account', 'लॉगिन / खाता बदलें')}
        </button>
      </div>
    );
  }

  const bookMap = new Map(snapshot.books.map((b) => [b.id, b]));
  const copyMap = new Map(snapshot.copies.map((c) => [c.id, c]));

  const myLoans = snapshot.loans.filter((l) => l.member_id === currentMember.id);
  const openLoans = myLoans.filter(
    (l) => l.status === 'Active' || l.status === 'Overdue' || l.status === 'Pending'
  );
  const loanHistory = myLoans.filter(
    (l) => l.status === 'Returned' || l.status === 'Rejected'
  );
  const myReservations = snapshot.reservations.filter(
    (r) =>
      r.member_id === currentMember.id &&
      (r.status === 'Queued' || r.status === 'ReadyForPickup')
  );
  const myNotifications = snapshot.notifications.filter(
    (n) => n.member_id === currentMember.id
  );

  const myShelfRows = snapshot.reading_lists
    .filter((r) => r.member_id === currentMember.id)
    .map((r) => ({
      item: r,
      shelf: (r.shelf ?? 'want_to_read') as ReadingShelf,
      book: bookMap.get(r.book_id),
    }))
    .filter((x): x is { item: typeof x.item; shelf: ReadingShelf; book: NonNullable<typeof x.book> } =>
      Boolean(x.book)
    );

  const filteredShelves =
    shelfFilter === 'all'
      ? myShelfRows
      : myShelfRows.filter((row) => row.shelf === shelfFilter);

  const finishedCount = Math.max(
    myShelfRows.filter((r) => r.shelf === 'finished').length,
    myLoans.filter((l) => l.status === 'Returned').length
  );
  const goalTarget = currentMember.reading_goal_yearly ?? 12;
  const goalPct = Math.min(100, Math.round((finishedCount / Math.max(1, goalTarget)) * 100));

  const recommendations = useMemo(
    () =>
      buildPersonalizedRecommendations({
        enrichedCatalog: snapshot.enrichedCatalog,
        member: currentMember,
        loans: snapshot.loans,
        reservations: snapshot.reservations,
        readingLists: snapshot.reading_lists,
        reviews: snapshot.book_reviews ?? [],
        patronNotes: snapshot.patron_book_notes ?? [],
        limit: 4,
      }),
    [
      currentMember,
      snapshot.book_reviews,
      snapshot.enrichedCatalog,
      snapshot.loans,
      snapshot.patron_book_notes,
      snapshot.reading_lists,
      snapshot.reservations,
    ]
  );

  const certificateStats = useMemo(
    () =>
      computeReadingCertificateStats({
        member: currentMember,
        loans: snapshot.loans,
        books: snapshot.books,
        patronNotes: snapshot.patron_book_notes ?? [],
        reviews: snapshot.book_reviews ?? [],
      }),
    [currentMember, snapshot.book_reviews, snapshot.books, snapshot.loans, snapshot.patron_book_notes]
  );

  const maxLoans =
    currentMember.max_loans_override ?? snapshot.library_settings.max_active_loans;
  const today = toISODate(new Date());

  const pseudoDb = {
    books: snapshot.books,
    copies: snapshot.copies,
    members: [currentMember],
    loans: myLoans,
    reservations: snapshot.reservations,
    fines: myFines,
    reading_lists: snapshot.reading_lists,
    notifications: myNotifications,
    library_settings: snapshot.library_settings,
    audit_logs: [],
  };

  const runAction = async (id: string, fn: () => Promise<void>, okText: string) => {
    setBusyId(id);
    setMessage(null);
    try {
      await fn();
      setMessage({ tone: 'ok', text: okText });
    } catch (err) {
      setMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSuggestionIsbnLookup = async () => {
    if (!sugIsbn.trim()) return;
    setSugLookupBusy(true);
    setMessage(null);
    try {
      const meta = await lookupBookByIsbn(sugIsbn);
      setSugTitle(meta.title);
      setSugAuthors(meta.authors.join(', '));
      if (meta.isbn_13) setSugIsbn(meta.isbn_13);
      setMessage({ tone: 'ok', text: `Auto-filled "${meta.title}" from ${meta.source}.` });
    } catch (err) {
      setMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'ISBN lookup failed.',
      });
    } finally {
      setSugLookupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div>
          <h1 className="font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            {t('navPatron')}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {l('Signed in as', 'लॉग इन:')} <strong>{currentMember.full_name}</strong> ·{' '}
            <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs">{currentMember.member_code}</span> · {l('Status', 'स्थिति')}:{' '}
            <StatusBadge tone={currentMember.status === 'Active' ? 'emerald' : 'rose'}>
              {currentMember.status}
            </StatusBadge>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCertificateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
          >
            <Award className="h-4 w-4 text-amber-700" aria-hidden="true" />
            {t('printCertificate')}
          </button>
          <button
            type="button"
            onClick={() => setShowCardModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-900 to-teal-800 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
          >
            <CreditCard className="h-4 w-4 text-amber-300" aria-hidden="true" />
            {l('Digital Library Card (QR)', 'डिजिटल लाइब्रेरी कार्ड (QR)')}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border p-3.5 text-sm font-medium ${
            message.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Summary KPIs + Annual Reading Goal */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-emerald-700 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">
            {l('Active & Pending Loans', 'सक्रिय व लंबित ऋण')}
          </p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">
            {openLoans.length} <span className="font-sans text-sm font-normal text-stone-500">/ {maxLoans}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-amber-500 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">
            {l('Waitlist & Ready Holds', 'प्रतीक्षा सूची व होल्ड')}
          </p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">{myReservations.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-rose-500 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">{l('Unpaid Fines', 'बकाया जुर्माना')}</p>
          <p className={`mt-1.5 font-serif-display text-2xl font-bold tabular-nums ${unpaidTotal > 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
            {snapshot.library_settings.currency} {unpaidTotal.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-sky-600 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">{l('Saved on Shelves', 'पठन शेल्फ में')}</p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">{myShelfRows.length}</p>
        </div>
        <div className="col-span-2 rounded-2xl border border-stone-200/90 border-t-4 border-t-emerald-900 bg-white p-4 shadow-2xs lg:col-span-1">
          <p className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span className="inline-flex items-center gap-1">
              <Target className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
              {l('Reading Goal', 'पठन लक्ष्य')}
            </span>
            <span className="font-mono font-semibold text-stone-800">
              {finishedCount} / {goalTarget}
            </span>
          </p>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-emerald-800 transition-all"
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-stone-500">
            {goalPct}% {l('of yearly target', 'वार्षिक लक्ष्य का')}
          </p>
        </div>
      </div>

      {/* Phase 10: Automated Patron Block Rules Status (FOLIO mod-patron-blocks) */}
      {(() => {
        const blockEval = evaluateAutomatedPatronBlocks(currentMember, myLoans, myFines);
        if (!blockEval.blocked) return null;
        return (
          <div className="rounded-xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-xs text-rose-950">
            <p className="font-bold">
              Automated Circulation Block Active (FOLIO Block Rules):
            </p>
            <p className="mt-0.5 text-[11px]">{blockEval.reasons.join(' · ')}</p>
          </div>
        );
      })()}

      {/* Active & Pending Loans */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
          <BookOpen className="h-4 w-4 text-emerald-800" aria-hidden="true" />
          {l('Current Loans & Borrow Requests', 'वर्तमान ऋण व अनुरोध')}
        </h2>
        {openLoans.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">
            {l('You have no active loans or pending requests.', 'आपका कोई सक्रिय ऋण या अनुरोध नहीं है।')}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-2.5">{l('Title', 'शीर्षक')}</th>
                  <th className="px-3 py-2.5">{l('Copy', 'प्रति')}</th>
                  <th className="px-3 py-2.5">{l('Due Date', 'देय तिथि')}</th>
                  <th className="px-3 py-2.5">{l('Renewals', 'नवीनीकरण')}</th>
                  <th className="px-3 py-2.5">{l('Status', 'स्थिति')}</th>
                  <th className="px-3 py-2.5 text-right">{l('Action', 'कार्रवाई')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {openLoans.map((loan) => {
                  const book = bookMap.get(loan.book_id);
                  const copy = loan.copy_id ? copyMap.get(loan.copy_id) : undefined;
                  const renewCheck = checkRenewEligibility(pseudoDb, loan.id);
                  const daysLeft = loan.due_date ? diffDays(loan.due_date, today) : null;

                  return (
                    <tr key={loan.id}>
                      <td className="px-3 py-2.5 font-medium text-stone-900">
                        {book?.title ?? loan.book_id}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-stone-700">
                        {copy?.copy_code ?? 'Pending assignment'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-stone-800">
                        {loan.due_date ?? '—'}
                        {daysLeft !== null && (
                          <span className="ml-1.5 text-[11px] text-stone-500">
                            ({daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {loan.renewal_count} / {snapshot.library_settings.max_renewals}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge tone={loanStatusTone(loan.status)}>
                            {loan.status}
                          </StatusBadge>
                          {loan.recalled_at && (
                            <StatusBadge tone="rose">RECALLED</StatusBadge>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {loan.status === 'Pending' ? (
                          <span className="text-[11px] text-stone-500">
                            {l('Awaiting librarian', 'लाइब्रेरियन की प्रतीक्षा')}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {loan.due_date && (
                              <button
                                type="button"
                                title={t('downloadIcs')}
                                onClick={() => {
                                  const due = new Date(`${loan.due_date}T10:00:00`);
                                  const end = new Date(`${loan.due_date}T11:00:00`);
                                  downloadIcsEvent({
                                    uid: `loan-due-${loan.id}`,
                                    title: `Return Book: ${book?.title ?? 'Library Book'}`,
                                    description: `Copy ${copy?.copy_code ?? ''} due at ${snapshot.library_settings.library_name}.`,
                                    location: snapshot.library_settings.library_name,
                                    startDate: due,
                                    endDate: end,
                                    filename: `due-${copy?.copy_code ?? loan.id}.ics`,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                              >
                                <Calendar className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                                .ics
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!renewCheck.eligible || Boolean(loan.recalled_at) || busyId === loan.id}
                              title={loan.recalled_at ? 'Renewal blocked: priority recall active.' : renewCheck.reasons.join(' ')}
                              onClick={() =>
                                runAction(
                                  loan.id,
                                  () => onRenewLoan(loan.id),
                                  `Renewed "${book?.title ?? 'book'}" successfully.`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              {l('Renew', 'नवीनीकरण')}
                            </button>
                            {onUpdateLoanClaimStatus && (!loan.claim_status || loan.claim_status === 'None') && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === loan.id}
                                  onClick={() =>
                                    void runAction(
                                      loan.id,
                                      async () => {
                                        await onUpdateLoanClaimStatus(loan.id, 'ClaimsReturned');
                                      },
                                      'Recorded Claims Returned on your loan; fine accruals paused during shelf check.'
                                    )
                                  }
                                  className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                                >
                                  Claims Returned
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === loan.id}
                                  onClick={() =>
                                    void runAction(
                                      loan.id,
                                      async () => {
                                        await onUpdateLoanClaimStatus(loan.id, 'DeclaredLost');
                                      },
                                      'Reported item Declared Lost; replacement fee posted to fines ledger.'
                                    )
                                  }
                                  className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                                >
                                  Report Lost
                                </button>
                              </>
                            )}
                            {loan.claim_status && loan.claim_status !== 'None' && (
                              <StatusBadge tone="amber">{loan.claim_status}</StatusBadge>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Personalized Recommendations Carousel (F2) */}
      {recommendations.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Sparkles className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              {t('recommendedForYou')}
            </h2>
            <span className="text-xs text-stone-500">
              {l('Based on your reading history & shelves', 'आपके पठन इतिहास व शेल्फ पर आधारित')}
            </span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map(({ item, reason }) => (
              <div
                key={item.book.id}
                className="flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs"
              >
                <div>
                  <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                    {reason}
                  </span>
                  <p className="mt-2 line-clamp-2 font-serif-display text-sm font-bold text-stone-900">
                    {item.book.title}
                  </p>
                  <p className="mt-0.5 truncate text-stone-600">
                    {item.book.authors.join(', ')}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-stone-200/80 pt-2">
                  <span className="text-[11px] font-medium text-emerald-800">
                    {item.availableCopies}/{item.totalCopies} {l('Available', 'उपलब्ध')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectBook
                        ? onSelectBook(item.book.id)
                        : setReaderBook(item.book)
                    }
                    className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 shadow-2xs hover:bg-emerald-50"
                  >
                    {l('Explore', 'देखें')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Waitlist Holds */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
            <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Reservations &amp; Waitlist Queue
          </h2>
          {myReservations.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">No active waitlist holds.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {myReservations.map((res) => {
                const book = bookMap.get(res.book_id);
                const queueList = snapshot.reservations
                  .filter((r) => r.book_id === res.book_id && r.status === 'Queued')
                  .sort((a, b) => a.requested_at.localeCompare(b.requested_at));
                const pos = queueList.findIndex((r) => r.id === res.id) + 1;

                return (
                  <li
                    key={res.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {book?.title ?? res.book_id}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-600">
                        {res.status === 'ReadyForPickup'
                          ? `Ready for pickup (${res.fulfillment_mode ?? 'Desk'}) until ${res.expires_at?.slice(0, 16).replace('T', ' ')}`
                          : res.is_frozen
                            ? `Vacation Hold Paused (Position #${pos > 0 ? pos : 1} preserved)`
                            : `Waitlist position: #${pos > 0 ? pos : 1}`}
                      </p>
                      {res.fulfillment_mode === 'SmartLocker' && res.pickup_pin && (
                        <p className="mt-1 inline-flex items-center gap-1.5 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                          Locker {res.locker_code ?? 'LKR-A04'} · OTP PIN: {res.pickup_pin}
                        </p>
                      )}
                      {res.fulfillment_mode === 'Curbside' && (
                        <p className="mt-1 text-[11px] font-semibold text-sky-900">
                          Curbside {res.curbside_bay ?? 'Bay #1'}{' '}
                          {res.curbside_arrived_at ? '· Patron Arrived (Staff Pulling)' : '· Ready for arrival ping'}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {res.status === 'ReadyForPickup' && onStageHoldFulfillment && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                `locker-${res.id}`,
                                async () => {
                                  await onStageHoldFulfillment(res.id, 'SmartLocker', 'LKR-A04');
                                },
                                'Assigned 24/7 Smart Pickup Locker with OTP PIN!'
                              )
                            }
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                          >
                            Route to Smart Locker
                          </button>
                          {onMarkCurbsideArrived && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `curbside-${res.id}`,
                                  async () => {
                                    await onMarkCurbsideArrived(res.id, 'Bay #1');
                                  },
                                  'Curbside Bay #1 arrival ping sent to desk!'
                                )
                              }
                              className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                            >
                              Curbside: I Arrived
                            </button>
                          )}
                        </>
                      )}
                      {res.is_frozen && <StatusBadge tone="slate">Frozen</StatusBadge>}
                      <StatusBadge tone={res.status === 'ReadyForPickup' ? 'emerald' : 'amber'}>
                        {res.status}
                      </StatusBadge>
                      {res.status === 'Queued' && onToggleHoldFreeze && (
                        <button
                          type="button"
                          disabled={busyId === res.id}
                          onClick={() =>
                            runAction(
                              res.id,
                              async () => {
                                await onToggleHoldFreeze(res.id, !res.is_frozen);
                              },
                              res.is_frozen
                                ? 'Hold thawed and returned to queue!'
                                : 'Hold paused (Vacation Freeze) while keeping queue rank.'
                            )
                          }
                          className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 hover:bg-sky-100"
                        >
                          {res.is_frozen ? 'Thaw Hold' : 'Freeze Hold'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() =>
                          runAction(
                            res.id,
                            () => onCancelHold(res.id),
                            'Reservation cancelled.'
                          )
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Notifications */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
            <Bell className="h-4 w-4 text-emerald-800" aria-hidden="true" />
            Notifications
          </h2>
          {myNotifications.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">No notifications right now.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {myNotifications.slice(0, 6).map((n) => (
                <li
                  key={n.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs ${
                    n.is_read
                      ? 'border-stone-200 bg-white text-stone-600'
                      : 'border-emerald-200 bg-emerald-50/60 text-stone-900'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(n.id)}
                      className="shrink-0 rounded-md border border-emerald-300 bg-white px-2 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50"
                    >
                      Mark Read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Reading Shelves & Profile Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Bookmark className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Reading Shelves ({myShelfRows.length})
            </h2>
            {myShelfRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'my-reading-shelves.json',
                      JSON.stringify(myShelfRows, null, 2),
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'my-zotero-shelf.bib',
                      exportCollectionToBibTeXBundle(myShelfRows.map((x) => x.book)),
                      'application/x-bibtex'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
                >
                  BibTeX (.bib)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'my-zotero-shelf.csl.json',
                      exportCollectionToZoteroCsl(myShelfRows.map((x) => x.book)),
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  Zotero CSL
                </button>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['want_to_read', 'Want to Read'],
                ['reading', 'Currently Reading'],
                ['finished', 'Finished'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setShelfFilter(key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  shelfFilter === key
                    ? 'bg-emerald-900 text-white'
                    : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredShelves.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">
              Add books from the Catalog to organize your Want to Read, Currently Reading, and Finished shelves.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {filteredShelves.map(({ item, shelf, book }) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-stone-900">{book.title}</p>
                    <p className="text-stone-600">
                      {book.authors.join(', ')} · <span className="font-medium">{SHELF_META[shelf]}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Shelf for ${book.title}`}
                      value={shelf}
                      disabled={busyId === item.id}
                      onChange={(e) =>
                        runAction(
                          item.id,
                          () => onSetReadingShelf(book.id, e.target.value as ReadingShelf),
                          `Moved "${book.title}" to ${SHELF_META[e.target.value as ReadingShelf]}.`
                        )
                      }
                      className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="want_to_read">Want to Read</option>
                      <option value="reading">Currently Reading</option>
                      <option value="finished">Finished</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          item.id,
                          () => onSetReadingShelf(book.id, null),
                          `Removed "${book.title}" from shelves.`
                        )
                      }
                      className="rounded-md border border-stone-300 bg-white px-2 py-1 text-stone-700 hover:bg-stone-100"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-stone-900">
            Profile, Reading Goal &amp; Notification Preferences
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Patrons can update their own contact details and yearly goal under PostgreSQL RLS (<code className="font-mono">auth.uid() = id</code>).
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                'profile',
                () =>
                  onUpdateProfile({
                    full_name: fullName,
                    phone,
                    notify_email: notifyEmail,
                    reading_goal_yearly: readingGoal,
                    auto_purge_loan_history: autoPurge,
                    public_profile_enabled: publicProfile,
                  }),
                'Profile preferences saved.'
              );
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-stone-700">
                Full Name
              </label>
              <input
                id="prof-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-stone-700">
                  Phone Number
                </label>
                <input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-goal" className="block text-xs font-medium text-stone-700">
                  Yearly Reading Goal (Books)
                </label>
                <input
                  id="prof-goal"
                  type="number"
                  min={1}
                  max={200}
                  value={readingGoal}
                  onChange={(e) => setReadingGoal(Math.max(1, Number(e.target.value) || 12))}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-stone-800">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300"
              />
              {l(
                'Receive due-date reminders, hold alerts, and overdue notices',
                'देय तिथि अनुस्मारक, होल्ड अलर्ट व अतिदेय सूचनाएँ प्राप्त करें'
              )}
            </label>
            <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3">
              <label className="flex items-start gap-2 text-xs text-stone-800">
                <input
                  type="checkbox"
                  checked={autoPurge}
                  onChange={(e) => setAutoPurge(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-stone-300"
                />
                <span>
                  <strong>{t('privacyModeLabel')}</strong> —{' '}
                  {l(
                    'Cryptographically anonymize your member identity on returned loans once fines are settled.',
                    'पुस्तक लौटाने के बाद आपकी ऋण पहचान स्वतः गुमनाम कर दी जाती है।'
                  )}
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs text-stone-800">
                <input
                  type="checkbox"
                  checked={publicProfile}
                  onChange={(e) => setPublicProfile(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-stone-300"
                />
                <span>
                  {l(
                    'Enable federated RSS / ActivityPub reading shelf sharing link',
                    'सार्वजनिक RSS / ActivityPub पठन सूची लिंक सक्षम करें'
                  )}
                </span>
              </label>
              {publicProfile && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] text-stone-600">
                  <span className="font-mono truncate">
                    activitypub:@{currentMember.member_code.toLowerCase()}@nalanda.library
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const items = snapshot.reading_lists
                        .filter((r) => r.member_id === currentMember.id)
                        .map((r) => {
                          const b = snapshot.books.find((x) => x.id === r.book_id);
                          return `<item><title>${b?.title ?? r.book_id}</title><description>Shelf: ${r.shelf ?? 'saved'}</description></item>`;
                        })
                        .join('');
                      triggerFileDownload(
                        `<?xml version="1.0"?><rss version="2.0"><channel><title>${currentMember.full_name} Reading Shelf</title>${items}</channel></rss>`,
                        `shelf-${currentMember.member_code.toLowerCase()}.rss.xml`,
                        'application/rss+xml'
                      );
                    }}
                    className="rounded bg-stone-100 px-2 py-0.5 font-semibold text-stone-800 hover:bg-stone-200"
                  >
                    Export RSS Shelf
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-stone-700">Interface Script:</span>
                {UI_LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLang(opt.code)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                      lang === opt.code
                        ? 'bg-emerald-900 text-white'
                        : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {opt.native}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busyId === 'profile'}
                className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {l('Save Contact Preferences', 'संपर्क प्राथमिकताएँ सहेजें')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (alertsEnabled) {
                    disableBrowserAlerts();
                    setAlertsEnabled(false);
                    setMessage({ tone: 'ok', text: l('Browser due-date alerts paused.', 'ब्राउज़र अलर्ट बंद किए गए।') });
                    return;
                  }
                  const res = await enableBrowserAlerts();
                  if (res === 'granted') {
                    setAlertsEnabled(true);
                    notifyBrowserIfOptedIn(
                      snapshot.library_settings.library_name,
                      openLoans.length > 0
                        ? `Monitoring ${openLoans.length} active loan(s) for due-date alerts.`
                        : 'Due-date browser notifications are now active.'
                    );
                    setMessage({ tone: 'ok', text: t('browserAlertsEnabled') });
                  } else {
                    setMessage({
                      tone: 'err',
                      text: l(
                        'Browser notifications blocked or unsupported in this browser context.',
                        'इस ब्राउज़र में सूचना अनुमति अवरुद्ध या असमर्थित है।'
                      ),
                    });
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  alertsEnabled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <BellRing className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                {alertsEnabled ? t('browserAlertsEnabled') : t('browserAlertsEnable')}
              </button>
            </div>

            {/* Phase 9: India DPDP Act §8(7) & GDPR Art. 17/20 Patron Data Sovereignty Vault */}
            <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-indigo-950">
                  India DPDP Act §8(7) &amp; GDPR Art. 17/20 Privacy Sovereignty Vault
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `nalanda-takeout-${currentMember.member_code.toLowerCase()}.json`,
                        buildPatronDataTakeoutJson(currentMember, snapshot),
                        'application/json'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-50"
                  >
                    <Download className="h-3 w-3" /> Download Data Takeout (.json)
                  </button>
                  {onExecuteDpdpErasure && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          'dpdp-erasure',
                          async () => {
                            await onExecuteDpdpErasure();
                          },
                          'Executed DPDP §8(7) right-to-erasure: closed loans anonymized & reading notes purged.'
                        )
                      }
                      className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                    >
                      Erase Reading History (DPDP §8(7))
                    </button>
                  )}
                </div>
              </div>
              {onSaveConsent && (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {buildPatronConsentDefaults(currentMember).map((def) => {
                    const saved = (snapshot.patron_consent_records ?? []).find(
                      (c) => c.member_id === currentMember.id && c.purpose === def.purpose
                    );
                    const granted = saved ? saved.granted : def.granted;
                    return (
                      <label key={def.purpose} className="flex items-center gap-2 rounded-lg border border-indigo-200/70 bg-white px-2.5 py-1.5 text-[11px]">
                        <input
                          type="checkbox"
                          checked={granted}
                          onChange={(e) => void onSaveConsent(def.purpose, e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-stone-300"
                        />
                        <span className="text-stone-800">{def.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Phase 10: Proxy Borrower Wallet & Chapter/Article Scan-on-Demand Requests */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                <p className="font-bold text-emerald-950">
                  Authorized Proxy Borrowers &amp; Hold Pickup Tokens ({(snapshot.proxy_authorizations ?? []).filter((p) => p.patron_id === currentMember.id).length})
                </p>
                {(snapshot.proxy_authorizations ?? [])
                  .filter((p) => p.patron_id === currentMember.id)
                  .slice(0, 3)
                  .map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white p-2">
                      <div>
                        <p className="font-semibold text-stone-900">{p.proxy_name}</p>
                        <p className="font-mono text-[10px] text-emerald-900">
                          Token: {p.pickup_token} · {isProxyAuthorizationActive(p) ? `Valid until ${p.expires_at}` : 'Revoked/Expired'}
                        </p>
                      </div>
                      {p.is_active && onRevokeProxyAuthorization && (
                        <button
                          type="button"
                          onClick={() => void onRevokeProxyAuthorization(p.id)}
                          className="rounded border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-800"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                {onCreateProxyAuthorization && (
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      value={proxyNameDraft}
                      onChange={(e) => setProxyNameDraft(e.target.value)}
                      placeholder="Proxy full name (e.g. Research Asst.)"
                      className="min-w-36 flex-1 rounded border border-emerald-300 bg-white px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!proxyNameDraft.trim()) return;
                        void runAction(
                          'proxy-create',
                          async () => {
                            await onCreateProxyAuthorization({
                              proxyMemberId: proxyMemberIdDraft || currentMember.id,
                              proxyName: proxyNameDraft.trim(),
                              canCheckout: true,
                              canPickupHolds: true,
                              expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10),
                            });
                            setProxyNameDraft('');
                            setProxyMemberIdDraft('');
                          },
                          'Issued Authorized Proxy Pickup Token!'
                        );
                      }}
                      className="rounded bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Authorize Proxy
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3 space-y-2">
                <p className="font-bold text-sky-950">
                  Chapter / Article Scan-on-Demand ({(snapshot.article_requests ?? []).filter((a) => a.member_id === currentMember.id).length})
                </p>
                {(snapshot.article_requests ?? []).filter((a) => a.member_id === currentMember.id).length === 0 ? (
                  <p className="text-[11px] text-stone-600">
                    Request partial chapter scans inside any book detail modal (Fair Use 20% cap).
                  </p>
                ) : (
                  (snapshot.article_requests ?? [])
                    .filter((a) => a.member_id === currentMember.id)
                    .slice(0, 4)
                    .map((ar) => (
                      <div key={ar.id} className="rounded-lg border border-sky-200 bg-white p-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-stone-900">{ar.chapter_or_article}</span>
                          <StatusBadge tone={ar.status === 'Ready' ? 'emerald' : 'amber'}>{ar.status}</StatusBadge>
                        </div>
                        <p className="text-[10px] text-stone-600">{ar.page_range} · Expires {ar.expires_at ?? 'N/A'}</p>
                        {ar.status === 'Ready' && ar.scan_url && (
                          <a href={ar.scan_url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-semibold text-sky-800 underline">
                            Open Expiring PDF Scan ↗
                          </a>
                        )}
                      </div>
                    ))
                )}
              </div>
            </div>
          </form>
        </section>
      </div>

      {/* Personal Reading Badges, Streaks & Margin Notes (#4, #7) */}
      {(() => {
        const achievements = computeReadingAchievements({
          memberId: currentMember.id,
          readingGoalYearly: currentMember.reading_goal_yearly ?? 12,
          loans: snapshot.loans,
          readingList: snapshot.reading_lists,
          reviews: snapshot.book_reviews ?? [],
          books: snapshot.books,
          notes: snapshot.patron_book_notes ?? [],
          donations: snapshot.book_donations ?? [],
          rsvps: snapshot.event_rsvps ?? [],
          spaceBookings: snapshot.space_bookings ?? [],
        });
        const myNotes = (snapshot.patron_book_notes ?? []).filter(
          (n) => n.member_id === currentMember.id
        );

        const handleGoodreadsUpload = async (file: File) => {
          const text = await file.text();
          const preview = parseGoodreadsExportCsv(text, snapshot.books);
          setGoodreadsPreview(preview);
          setMessage({
            tone: 'ok',
            text: `Parsed Goodreads export (${preview.totalRows} titles: ${preview.matched.length} matched in catalog, ${preview.unmatched.length} missing).`,
          });
        };

        return (
          <div className="space-y-6">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
                    <Award className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    Reading Streaks &amp; Achievement Badges ({achievements.earnedCount}/{achievements.totalBadges})
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-600">
                    Deterministic milestones earned from completed loans, shelves, reviews, margin notes, and commons participation.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  {achievements.onTimeStreak}-Book On-Time Return Streak · {achievements.distinctGenresRead} Genres
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {achievements.badges.map((badge) => (
                  <div
                    key={badge.id}
                    className={`rounded-xl border p-3.5 text-xs transition ${
                      badge.earned
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : 'border-stone-200 bg-stone-50/70 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-stone-900">{badge.title}</p>
                      <StatusBadge tone={badge.earned ? badge.accent : 'slate'}>
                        {badge.earned ? 'Earned' : badge.progressLabel}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-stone-600">{badge.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* StoryGraph Personal Charts & Reading Bingo (#18, #19, #38) */}
            {(() => {
              const story = buildPersonalStoryGraph(
                currentMember.id,
                snapshot.books,
                snapshot.loans,
                snapshot.book_reviews ?? []
              );
              const activeChallenge = (snapshot.reading_challenges ?? []).find((c) => c.is_active) ?? null;
              const myCompletedSlots = new Set(
                (snapshot.challenge_entries ?? [])
                  .filter(
                    (e) =>
                      e.member_id === currentMember.id &&
                      (!activeChallenge || e.challenge_id === activeChallenge.id)
                  )
                  .map((e) => e.prompt_id)
              );

              return (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-6">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
                      <Sparkles className="h-4 w-4 text-purple-700" aria-hidden="true" />
                      {l('StoryGraph Personal Reading Profile', 'व्यक्तिगत पठन विश्लेषण (StoryGraph)')}
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-600">
                      Genres, formats, reading moods, and pace across your library history ({story.totalLoans} checkouts).
                    </p>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2 text-xs">
                      <div className="space-y-2">
                        <p className="font-semibold text-stone-700">Top Moods &amp; Tone</p>
                        {story.moodBreakdown.length === 0 ? (
                          <p className="text-stone-400">Borrow or review titles to populate mood charts.</p>
                        ) : (
                          story.moodBreakdown.map((m) => (
                            <div key={m.label}>
                              <div className="flex justify-between text-[11px]">
                                <span>{m.label}</span>
                                <span className="font-mono text-stone-500">{m.pct}%</span>
                              </div>
                              <div className="mt-0.5 h-2 rounded-full bg-purple-100">
                                <div className="h-2 rounded-full bg-purple-700" style={{ width: `${m.pct}%` }} />
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="space-y-2">
                        <p className="font-semibold text-stone-700">Genre &amp; Pace Mix</p>
                        {story.genreBreakdown.length === 0 ? (
                          <p className="text-stone-400">No completed genres logged yet.</p>
                        ) : (
                          story.genreBreakdown.map((g) => (
                            <div key={g.label}>
                              <div className="flex justify-between text-[11px]">
                                <span>{g.label}</span>
                                <span className="font-mono text-stone-500">{g.count}</span>
                              </div>
                              <div className="mt-0.5 h-2 rounded-full bg-emerald-100">
                                <div className="h-2 rounded-full bg-emerald-800" style={{ width: `${g.pct}%` }} />
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-6">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
                          <Target className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                          {activeChallenge?.title ?? t('readingBingoHeading')}
                        </h2>
                        <p className="mt-0.5 text-xs text-stone-600">
                          {activeChallenge?.description ?? 'Click tiles to mark completed reading prompts.'}
                        </p>
                      </div>
                      {activeChallenge && (
                        <StatusBadge tone="emerald">
                          {myCompletedSlots.size}/{activeChallenge.prompts.length} Done
                        </StatusBadge>
                      )}
                    </div>
                    {activeChallenge ? (
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {activeChallenge.prompts.map((p) => {
                          const done = myCompletedSlots.has(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              disabled={!onToggleChallengeSlot || busyId === `bingo-${p.id}`}
                              onClick={() => {
                                if (!onToggleChallengeSlot) return;
                                void runAction(
                                  `bingo-${p.id}`,
                                  () => onToggleChallengeSlot(activeChallenge.id, p.id),
                                  done
                                    ? `Unmarked prompt ${p.id}.`
                                    : `Bingo tile ${p.id} marked complete!`
                                );
                              }}
                              className={`rounded-xl border p-2.5 text-left text-[11px] transition ${
                                done
                                  ? 'border-emerald-700 bg-emerald-800 text-white shadow-xs'
                                  : 'border-stone-200 bg-stone-50 text-stone-800 hover:border-emerald-500'
                              }`}
                            >
                              <p className="font-mono text-[10px] uppercase opacity-75">{p.id}</p>
                              <p className="mt-0.5 font-semibold leading-snug">{p.label}</p>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-stone-500">No active reading bingo challenge right now.</p>
                    )}
                  </section>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Goodreads CSV Importer (#6) */}
              <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Goodreads CSV Shelf Importer
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Upload your <code className="font-mono">goodreads_library_export.csv</code> to match ISBNs &amp; titles against the catalog, import shelves/ratings, or suggest missing titles.
                </p>

                <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 text-xs font-semibold text-stone-700 hover:border-emerald-600 hover:bg-emerald-50/40">
                  <Upload className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Choose Goodreads CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleGoodreadsUpload(f);
                    }}
                  />
                </label>

                {goodreadsPreview && (
                  <div className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900">
                        {goodreadsPreview.matched.length} matched · {goodreadsPreview.unmatched.length} not in catalog
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {goodreadsPreview.matched.length > 0 && (
                          <button
                            type="button"
                            disabled={busyId === 'gr-sync'}
                            onClick={() =>
                              void runAction(
                                'gr-sync',
                                async () => {
                                  for (const row of goodreadsPreview.matched) {
                                    await onSetReadingShelf(row.book.id, row.shelf);
                                    if (row.rating) {
                                      await onSaveBookReview(
                                        row.book.id,
                                        row.rating,
                                        row.reviewText
                                      );
                                    }
                                  }
                                },
                                `Synced ${goodreadsPreview.matched.length} matched Goodreads titles & ratings!`
                              )
                            }
                            className="rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                          >
                            Sync Matched Shelves &amp; Ratings
                          </button>
                        )}
                        {goodreadsPreview.unmatched.length > 0 && (
                          <button
                            type="button"
                            disabled={busyId === 'gr-suggest'}
                            onClick={() =>
                              void runAction(
                                'gr-suggest',
                                async () => {
                                  for (const row of goodreadsPreview.unmatched.slice(0, 10)) {
                                    await onSubmitSuggestion({
                                      isbn: row.isbn,
                                      title: row.title,
                                      authors: row.author,
                                      notes: `Imported from Goodreads shelf (${row.shelf})`,
                                    });
                                  }
                                },
                                `Submitted ${Math.min(10, goodreadsPreview.unmatched.length)} unmatched books as acquisition suggestions!`
                              )
                            }
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            Suggest Unmatched Titles
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Personal Reader Progress & Saved Quotes (#4) */}
              <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
                  <BookOpen className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Personal Quotes &amp; Reading Progress ({myNotes.length})
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Stored privately under your account. Open any book card to continue reading or annotate.
                </p>
                {myNotes.length === 0 ? (
                  <p className="mt-3 text-sm text-stone-500">
                    Open &ldquo;Digital Reader &amp; Notes&rdquo; from any book in the catalog to bookmark pages and store personal quotes.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {myNotes.map((note) => {
                      const b = bookMap.get(note.book_id);
                      if (!b) return null;
                      const pct =
                        note.total_pages > 0
                          ? Math.min(100, Math.round((note.current_page / note.total_pages) * 100))
                          : 0;
                      return (
                        <li
                          key={note.id}
                          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-stone-900">{b.title}</p>
                            <p className="text-stone-500">
                              Page {note.current_page} / {note.total_pages || '—'} ({pct}%)
                            </p>
                            {note.quotes_notes && (
                              <p className="mt-1 line-clamp-2 italic text-stone-700">
                                {note.quotes_notes}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setReaderBook(b)}
                            className="rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-white hover:bg-slate-800"
                          >
                            Resume
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        );
      })()}

      {/* Suggest a Book / Acquisition Requests */}
      <section id="suggest-book-section" className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
              Suggest a Book to Acquire
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Request titles missing from the catalog. Other patrons can upvote requests so librarians prioritize high-demand books.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  'suggest',
                  async () => {
                    await onSubmitSuggestion({
                      isbn: sugIsbn,
                      title: sugTitle,
                      authors: sugAuthors,
                      notes: sugNotes,
                    });
                    setSugIsbn('');
                    setSugTitle('');
                    setSugAuthors('');
                    setSugNotes('');
                  },
                  'Book suggestion submitted to library acquisitions!'
                );
              }}
              className="mt-3 space-y-2.5"
            >
              <div className="flex gap-2">
                <input
                  value={sugIsbn}
                  onChange={(e) => setSugIsbn(e.target.value)}
                  placeholder="Optional ISBN (10/13 digits)"
                  aria-label="Suggested book ISBN"
                  className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={sugLookupBusy || !sugIsbn.trim()}
                  onClick={handleSuggestionIsbnLookup}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  {sugLookupBusy ? '...' : 'Auto-Fill'}
                </button>
              </div>
              <input
                required
                value={sugTitle}
                onChange={(e) => setSugTitle(e.target.value)}
                placeholder="Book Title *"
                aria-label="Suggested book title"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <input
                value={sugAuthors}
                onChange={(e) => setSugAuthors(e.target.value)}
                placeholder="Author(s)"
                aria-label="Suggested book author"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={sugNotes}
                onChange={(e) => setSugNotes(e.target.value)}
                placeholder="Optional reason or edition preference..."
                aria-label="Suggestion notes"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busyId === 'suggest'}
                className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Submit Book Request
              </button>
            </form>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
              Community Book Requests ({snapshot.book_suggestions.length})
            </h3>
            {snapshot.book_suggestions.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">No acquisition requests yet.</p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {snapshot.book_suggestions.map((sug) => {
                  const votes = snapshot.suggestion_upvotes.filter(
                    (u) => u.suggestion_id === sug.id
                  );
                  const upvoted = votes.some((u) => u.member_id === currentMember.id);
                  return (
                    <li
                      key={sug.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-stone-900">{sug.title}</span>
                          <StatusBadge
                            tone={
                              sug.status === 'Added' || sug.status === 'Approved'
                                ? 'emerald'
                                : sug.status === 'Rejected'
                                  ? 'rose'
                                  : 'amber'
                            }
                          >
                            {sug.status}
                          </StatusBadge>
                        </div>
                        <p className="mt-0.5 text-stone-600">
                          {sug.authors || 'Unknown author'} · Suggested by {sug.requester_name}
                          {sug.isbn ? ` · ISBN ${sug.isbn}` : ''}
                        </p>
                        {sug.notes && <p className="mt-1 text-stone-700">{sug.notes}</p>}
                        {sug.staff_notes && (
                          <p className="mt-1 font-medium text-emerald-900">
                            Librarian note: {sug.staff_notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busyId === sug.id}
                        onClick={() =>
                          runAction(
                            sug.id,
                            () => onToggleSuggestionUpvote(sug.id),
                            upvoted ? 'Removed upvote.' : 'Upvoted suggestion!'
                          )
                        }
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          upvoted
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        {votes.length}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Borrowing & Fine History (+ Optional UPI QR) */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-stone-900">
          Borrowing &amp; Fine History
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Past Loans ({loanHistory.length})
            </h3>
            {loanHistory.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">No returned loans yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {loanHistory.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-stone-900">
                        {bookMap.get(l.book_id)?.title ?? l.book_id}
                      </p>
                      <p className="text-stone-500">
                        {l.checkout_date ?? l.created_at?.slice(0, 10)} → {l.returned_date ?? l.status}
                      </p>
                    </div>
                    <StatusBadge tone={loanStatusTone(l.status)}>{l.status}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              {l('Fine Ledger', 'जुर्माना खाता')} ({myFines.length})
            </h3>
            {myFines.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">
                {l('Clean record — no fines assessed.', 'स्वच्छ रिकॉर्ड — कोई जुर्माना नहीं।')}
              </p>
            ) : (
              <>
                <ul className="mt-2 space-y-2">
                  {myFines.map((f) => {
                    const utiVal = upiDrafts[f.id] ?? f.upi_reference ?? '';
                    return (
                      <li
                        key={f.id}
                        className="space-y-2 rounded-lg border border-stone-200 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-stone-900">
                              {f.currency} {f.amount.toFixed(2)} ({l('Paid', 'भुगतान')}: {f.paid_amount.toFixed(2)})
                            </p>
                            <p className="text-stone-500">{f.notes}</p>
                            {f.upi_reference && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                                {t('upiSubmittedBadge')}: {f.upi_reference}
                              </p>
                            )}
                          </div>
                          <StatusBadge
                            tone={
                              f.status === 'Paid'
                                ? 'emerald'
                                : f.status === 'Waived'
                                  ? 'slate'
                                  : 'rose'
                            }
                          >
                            {f.status}
                          </StatusBadge>
                        </div>

                        {f.status === 'Unpaid' && onSubmitFineUpiReference && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!utiVal.trim()) return;
                              void runAction(
                                `upi-${f.id}`,
                                () => onSubmitFineUpiReference(f.id, utiVal.trim()),
                                l(
                                  'UPI UTR reference submitted for librarian verification.',
                                  'लाइब्रेरियन सत्यापन के लिए UPI UTR संदर्भ जमा किया गया।'
                                )
                              );
                            }}
                            className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2"
                          >
                            <input
                              type="text"
                              required
                              minLength={4}
                              maxLength={64}
                              value={utiVal}
                              onChange={(e) =>
                                setUpiDrafts((prev) => ({
                                  ...prev,
                                  [f.id]: e.target.value,
                                }))
                              }
                              placeholder={t('upiReferenceLabel')}
                              aria-label={t('upiReferenceLabel')}
                              className="min-w-44 flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono text-[11px]"
                            />
                            <button
                              type="submit"
                              disabled={busyId === `upi-${f.id}` || !utiVal.trim()}
                              className="rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {t('submitUpiBtn')}
                            </button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {unpaidTotal > 0 && snapshot.library_settings.upi_id && upiQrUrl && (
                  <div className="flex items-center gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                    <img
                      src={upiQrUrl}
                      alt="UPI Fine Payment QR"
                      className="h-24 w-24 rounded-lg border border-stone-200 bg-white p-1"
                    />
                    <div>
                      <p className="font-semibold text-stone-900">
                        {l('Pay', 'भुगतान करें')} {snapshot.library_settings.currency} {unpaidTotal.toFixed(2)} UPI
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-stone-700">
                        UPI ID: {snapshot.library_settings.upi_id}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-600">
                        {l(
                          'Scan & pay via UPI, then submit your 12-digit UTR above so a librarian can verify and settle your fine.',
                          'UPI से भुगतान कर ऊपर अपना 12-अंकीय UTR दर्ज करें।'
                        )}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Phase 4-6 Patron Suite: Reading Streaks (#22), Family Cards (#21), OPFS (#18), Marrakesh (#19), Homebound (#25) & Passkeys (#42) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
              <Flame className="h-4 w-4 text-amber-600" />
              Reading Streaks &amp; Session Log ({currentMember.age_tier ?? 'Adult'} Tier)
            </h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
              {currentMember.reading_streak_days ?? 0}-Day Streak
            </span>
          </div>
          {onLogReadingSession && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  'log-session',
                  async () => {
                    await onLogReadingSession({
                      minutesRead: logMinutes,
                      pagesRead: logPages,
                      notes: logNotes,
                    });
                    setLogNotes('');
                  },
                  'Reading session logged & streak updated!'
                );
              }}
              className="grid gap-2 text-xs sm:grid-cols-4"
            >
              <input
                type="number"
                min={1}
                value={logMinutes}
                onChange={(e) => setLogMinutes(Number(e.target.value))}
                aria-label="Minutes read"
                placeholder="Minutes"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                min={1}
                value={logPages}
                onChange={(e) => setLogPages(Number(e.target.value))}
                aria-label="Pages read"
                placeholder="Pages"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <input
                type="text"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="Book / chapter note"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={busyId === 'log-session'}
                className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                Log Minutes
              </button>
            </form>
          )}
          <div className="space-y-1 text-xs">
            {(snapshot.reading_logs ?? [])
              .filter((r) => r.member_id === currentMember.id)
              .slice(0, 4)
              .map((r) => (
                <div key={r.id} className="flex justify-between rounded-lg bg-stone-50 px-3 py-1.5">
                  <span className="text-stone-800">
                    {r.log_date} · <strong>{r.minutes_read}m</strong> / {r.pages_read} pages
                  </span>
                  <span className="truncate text-stone-500">{r.notes || 'Daily reading'}</span>
                </div>
              ))}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
              <User className="h-4 w-4 text-emerald-800" />
              Household Cards, Accessibility &amp; Offline Shelf
            </h2>
            {currentMember.marrakesh_verified && (
              <StatusBadge tone="emerald">Marrakesh Treaty Verified</StatusBadge>
            )}
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <p className="font-bold text-stone-900">Linked Family Cards</p>
              {snapshot.members
                .filter((m) => m.household_id === currentMember.id)
                .map((dep) => (
                  <p key={dep.id} className="text-[11px] text-stone-700">
                    {dep.full_name} ({dep.member_code} · {dep.household_role})
                    {dep.household_privacy_lock ? ' 🔒 Teen Privacy' : ''}
                  </p>
                ))}
              {onLinkHouseholdMember && (
                <div className="flex gap-1.5">
                  <input
                    value={householdMemberCode}
                    onChange={(e) => setHouseholdMemberCode(e.target.value)}
                    placeholder="MEM-006"
                    className="w-24 rounded border border-stone-300 bg-white px-2 py-1 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        'link-household',
                        async () => {
                          await onLinkHouseholdMember(householdMemberCode, 'Youth');
                        },
                        'Linked family card!'
                      )
                    }
                    className="rounded bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Link Card
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="flex items-center justify-between">
                <p className="font-bold text-stone-900">OPFS Offline Cabinet ({offlineCabinet.length})</p>
                {onRegisterPasskey && (
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        'enroll-passkey',
                        async () => {
                          const cred = await enrollBrowserPasskey(
                            currentMember.id,
                            currentMember.full_name,
                            currentMember.email
                          );
                          await onRegisterPasskey(cred.credentialId, cred.rpId, 'Browser Passkey');
                        },
                        'WebAuthn Passkey registered!'
                      )
                    }
                    className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-900"
                  >
                    Passkey ({isWebAuthnSupported() ? 'FIDO2' : 'HTTPS'})
                  </button>
                )}
              </div>
              {offlineCabinet.length === 0 ? (
                <p className="text-[11px] text-stone-500">
                  Save any ebook offline via Book Details → Save Offline (OPFS).
                </p>
              ) : (
                offlineCabinet.slice(0, 3).map((item) => (
                  <div key={item.bookId} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-medium text-stone-800">{item.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void removeBookFromOpfsCabinet(item.bookId).then(() =>
                          setOfflineCabinet(listOfflineCachedBooks())
                        )
                      }
                      className="text-rose-700 underline"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {onRequestHomebound && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!homeboundTitle.trim()) return;
                void runAction(
                  'homebound-req',
                  async () => {
                    await onRequestHomebound({
                      bookTitle: homeboundTitle,
                      routeName: homeboundRoute,
                    });
                    setHomeboundTitle('');
                  },
                  'Homebound mail-order delivery queued!'
                );
              }}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
            >
              <span className="font-semibold text-stone-800">Homebound Delivery:</span>
              <input
                value={homeboundTitle}
                onChange={(e) => setHomeboundTitle(e.target.value)}
                placeholder="Book title for doorstep dispatch"
                className="flex-1 rounded border border-stone-300 bg-white px-2.5 py-1"
              />
              <input
                value={homeboundRoute}
                onChange={(e) => setHomeboundRoute(e.target.value)}
                className="w-40 rounded border border-stone-300 bg-white px-2 py-1"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
              >
                Request Mail
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Phase 7: Saved Search Alerts & Virtual Reference Desk Tracker */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <BellRing className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Saved Search Alerts ({(snapshot.saved_searches ?? []).filter((s) => s.member_id === currentMember.id).length})
            </h2>
            <span className="text-[11px] text-stone-500">Create from Catalog search bar</span>
          </div>
          {(() => {
            const myAlerts = (snapshot.saved_searches ?? []).filter(
              (s) => s.member_id === currentMember.id
            );
            if (myAlerts.length === 0) {
              return (
                <p className="text-xs text-stone-600">
                  Filter or search in the Catalog and click <strong>Save Search Alert</strong> to track new arrivals.
                </p>
              );
            }
            return (
              <ul className="space-y-2 text-xs">
                {myAlerts.map((al) => (
                  <li
                    key={al.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">{al.label}</p>
                      <p className="text-[11px] text-stone-600">
                        Query: {al.query_text || 'All matching'} · {al.frequency} digest
                      </p>
                    </div>
                    {onDeleteSearchAlert && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            al.id,
                            () => onDeleteSearchAlert(al.id),
                            `Deleted saved search alert "${al.label}".`
                          )
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
            <Search className="h-4 w-4 text-sky-800" aria-hidden="true" />
            Ask a Librarian · My Reference Tickets
          </h2>
          {onAskLibrarian && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!refSubj.trim() || !refQ.trim()) return;
                void runAction(
                  'ref-ticket',
                  async () => {
                    await onAskLibrarian({ subject: refSubj.trim(), question: refQ.trim() });
                    setRefSubj('');
                    setRefQ('');
                  },
                  'Reference ticket auto-triaged and sent to library desk!'
                );
              }}
              className="grid gap-2 text-xs sm:grid-cols-5"
            >
              <input
                value={refSubj}
                onChange={(e) => setRefSubj(e.target.value)}
                placeholder="Subject / Topic"
                className="sm:col-span-2 rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <input
                value={refQ}
                onChange={(e) => setRefQ(e.target.value)}
                placeholder="Your question..."
                className="sm:col-span-2 rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-900 px-3 py-1.5 font-semibold text-white hover:bg-sky-800"
              >
                Ask Desk
              </button>
            </form>
          )}
          {(() => {
            const myTickets = (snapshot.reference_tickets ?? []).filter(
              (tk) => tk.member_id === currentMember.id || tk.member_name === currentMember.full_name
            );
            if (myTickets.length === 0) {
              return <p className="text-xs text-stone-600">No virtual reference questions submitted yet.</p>;
            }
            return (
              <ul className="space-y-2 text-xs">
                {myTickets.slice(0, 4).map((tk) => (
                  <li key={tk.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900">{tk.subject}</span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge tone={tk.priority === 'Urgent' ? 'rose' : 'slate'}>
                          {tk.category}
                        </StatusBadge>
                        <StatusBadge tone={tk.status === 'Answered' ? 'emerald' : 'amber'}>
                          {tk.status}
                        </StatusBadge>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-600">{tk.auto_triage_note}</p>
                    {tk.staff_reply && (
                      <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-[11px] text-emerald-950">
                        <strong>Librarian Reply:</strong> {tk.staff_reply}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>
      </div>

      {/* Annual Reading Certificate Printable Modal (F2) */}
      {showCertificateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="certificate-modal-title"
        >
          <div className="animate-modal-in w-full max-w-xl rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <h2 id="certificate-modal-title" className="text-base font-semibold text-stone-900">
                {t('certificateTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setShowCertificateModal(false)}
                aria-label="Close certificate"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border-4 border-double border-amber-500/70 bg-gradient-to-br from-[#fdfbf7] to-[#f4efe3] p-6 text-center text-stone-900">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-900">
                {snapshot.library_settings.library_name}
              </p>
              <Award className="mx-auto mt-2 h-9 w-9 text-amber-600" aria-hidden="true" />
              <h3 className="mt-2 font-serif-display text-2xl font-bold text-stone-900">
                {t('certificateTitle')} ({certificateStats.year})
              </h3>
              <p className="mt-2 text-xs text-stone-600">
                {l('Proudly presented to', 'सादर प्रदान किया गया')}
              </p>
              <p className="mt-1 font-serif-display text-2xl font-bold text-emerald-950">
                {certificateStats.memberName}
              </p>
              <p className="font-mono text-xs text-stone-500">{certificateStats.memberCode}</p>

              <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-amber-200/80 bg-white/80 p-3 text-xs">
                <div>
                  <p className="text-stone-500">{l('Books Finished', 'पूर्ण पुस्तकें')}</p>
                  <p className="mt-0.5 font-serif-display text-xl font-bold text-stone-900">
                    {certificateStats.booksCompleted}
                  </p>
                </div>
                <div>
                  <p className="text-stone-500">{l('Est. Pages Read', 'पढ़े गए पृष्ठ')}</p>
                  <p className="mt-0.5 font-serif-display text-xl font-bold text-stone-900">
                    {certificateStats.totalPagesRead}
                  </p>
                </div>
                <div>
                  <p className="text-stone-500">{l('Top Genre', 'प्रमुख विषय')}</p>
                  <p className="mt-0.5 truncate font-semibold text-emerald-900">
                    {certificateStats.topGenre}
                  </p>
                </div>
              </div>

              {certificateStats.completedTitles.length > 0 && (
                <p className="mt-3 text-[11px] text-stone-600">
                  Featured titles: {certificateStats.completedTitles.slice(0, 4).join(' · ')}
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                {t('printCertificate')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scannable Digital Library Card Modal */}
      {showCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-card-title"
        >
          <div className="animate-modal-in w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <h2 id="member-card-title" className="text-base font-semibold text-stone-900">
                Digital Library Member Card
              </h2>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                aria-label="Close library card"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mt-4 overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-br from-[#0d3b2b] via-[#134e3a] to-[#0a291f] p-5 text-white shadow-lg">
              <div
                className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-300/15 blur-2xl"
                aria-hidden="true"
              />
              <div className="relative flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                    {snapshot.library_settings.library_name}
                  </p>
                  <p className="mt-1 font-serif-display text-2xl font-bold tracking-tight text-white">
                    {currentMember.full_name}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-emerald-100/90">
                    {currentMember.member_code}
                  </p>
                </div>
                <StatusBadge tone={currentMember.status === 'Active' ? 'emerald' : 'rose'}>
                  {currentMember.status}
                </StatusBadge>
              </div>
              <div className="relative mt-4 flex items-center justify-between gap-4 border-t border-white/15 pt-4">
                <div className="space-y-1 text-xs text-emerald-50/90">
                  <p>
                    Role: <strong className="uppercase text-white">{currentMember.role}</strong>
                  </p>
                  <p>
                    Borrow Limit: <strong className="text-white">{maxLoans} books</strong>
                  </p>
                  <p className="text-[11px] text-emerald-100/75">
                    Scan QR at circulation desk for express checkout
                  </p>
                </div>
                {memberQrUrl && (
                  <img
                    src={memberQrUrl}
                    alt={`Member QR code for ${currentMember.member_code}`}
                    className="h-28 w-28 shrink-0 rounded-xl border border-amber-300/40 bg-white p-1.5 shadow-md"
                  />
                )}
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print Member Card
              </button>
            </div>
          </div>
        </div>
      )}
      <Suspense fallback={<div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white" />}>
        <Phase13CartAndPrivacyPanel
          currentMember={currentMember}
          books={snapshot.books}
          cartItems={snapshot.book_cart_items ?? []}
          armRecords={snapshot.accessibility_remediation_records ?? []}
          onRemoveFromCart={async (bookId) => {
            if (onRemoveFromCart) await onRemoveFromCart(bookId);
          }}
          onToggleHidePatronName={async (hide) => {
            if (onToggleHidePatronName) await onToggleHidePatronName(hide);
          }}
        />
        <Phase12PatronWalletPanel
          currentMember={currentMember}
          allMembers={snapshot.members}
          books={snapshot.books}
          loans={snapshot.loans}
          reservations={snapshot.reservations}
          fines={snapshot.fines}
          reviews={snapshot.book_reviews}
          emailReceipts={snapshot.circulation_email_receipts ?? []}
          onSelfRenewEcard={async () => {
            if (onSelfRenewEcard) await onSelfRenewEcard();
          }}
          onSetReservationExpiry={async (reservationId, expiresAt) => {
            if (onSetReservationExpiry) await onSetReservationExpiry(reservationId, expiresAt);
          }}
          onDeleteReview={onDeleteReview}
        />
        <Phase11PatronServicesPanel
          currentMember={currentMember}
          books={snapshot.books}
          loans={snapshot.loans}
          reservations={snapshot.reservations}
          studySpaces={snapshot.study_spaces}
          equipmentItems={snapshot.equipment_items ?? []}
          equipmentBundles={snapshot.equipment_bundles ?? []}
          memoryLabBookings={snapshot.diy_memory_lab_bookings ?? []}
          altFormatRequests={snapshot.alternative_format_requests ?? []}
          onIssueVirtualCard={async () => {
            if (onIssueVirtualCard) await onIssueVirtualCard();
          }}
          onSaveNoticePrefs={async (prefs) => {
            if (onSaveNoticePrefs) await onSaveNoticePrefs(prefs);
          }}
          onPlaceBatchHoldGroup={async (bookIds) => {
            if (onPlaceBatchHoldGroup) await onPlaceBatchHoldGroup(bookIds);
          }}
          onBookMemoryLab={async (input) => {
            if (onBookMemoryLab) await onBookMemoryLab(input);
          }}
          onRequestAltFormat={async (input) => {
            if (onRequestAltFormat) await onRequestAltFormat(input);
          }}
        />
      </Suspense>

      {readerBook && (
        <DigitalReaderModal
          book={readerBook}
          member={currentMember}
          existingNote={
            (snapshot.patron_book_notes ?? []).find(
              (n) => n.member_id === currentMember.id && n.book_id === readerBook.id
            ) ?? null
          }
          onSaveNote={onSavePatronNote}
          onOpenAuth={onOpenAuth}
          onClose={() => setReaderBook(null)}
        />
      )}
    </div>
  );
}
