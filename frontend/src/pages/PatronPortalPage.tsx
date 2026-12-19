import { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  Flame,
  Lightbulb,
  Printer,
  RefreshCw,
  Search,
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
import { diffDays, toISODate } from '../domain/dateUtils.ts';
import { StatusBadge, loanStatusTone } from '../components/StatusBadge.tsx';
import { DigitalReaderModal } from '../components/DigitalReaderModal.tsx';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import { buildUpiPaymentUri, generateQrDataUrl } from '../services/barcodePrint.ts';
import { lookupBookByIsbn } from '../services/isbnLookup.ts';
import { parseGoodreadsExportCsv, type GoodreadsImportPreview } from '../services/goodreadsImport.ts';

interface PatronPortalPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  onOpenAuth: () => void;
  onRenewLoan: (loanId: string) => Promise<void>;
  onCancelHold: (reservationId: string) => Promise<void>;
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
  onUpdateProfile: (updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
    reading_goal_yearly?: number;
  }) => Promise<void>;
  onSubmitSuggestion: (input: {
    isbn: string;
    title: string;
    authors: string;
    notes: string;
  }) => Promise<void>;
  onToggleSuggestionUpvote: (suggestionId: string) => Promise<void>;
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
  onRenewLoan,
  onCancelHold,
  onSetReadingShelf,
  onSaveBookReview,
  onSavePatronNote,
  onMarkNotificationRead,
  onUpdateProfile,
  onSubmitSuggestion,
  onToggleSuggestionUpvote,
}: PatronPortalPageProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [readingGoal, setReadingGoal] = useState(12);
  const [shelfFilter, setShelfFilter] = useState<'all' | ReadingShelf>('all');
  const [goodreadsPreview, setGoodreadsPreview] = useState<GoodreadsImportPreview | null>(null);
  const [readerBook, setReaderBook] = useState<Book | null>(null);

  const [showCardModal, setShowCardModal] = useState(false);
  const [memberQrUrl, setMemberQrUrl] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');

  // Book suggestion form
  const [sugIsbn, setSugIsbn] = useState('');
  const [sugTitle, setSugTitle] = useState('');
  const [sugAuthors, setSugAuthors] = useState('');
  const [sugNotes, setSugNotes] = useState('');
  const [sugLookupBusy, setSugLookupBusy] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (currentMember) {
      setFullName(currentMember.full_name);
      setPhone(currentMember.phone);
      setNotifyEmail(currentMember.notify_email);
      setReadingGoal(currentMember.reading_goal_yearly ?? 12);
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
          Patron Self-Service Portal
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Sign in with your Supabase account, GitHub OAuth, or switch to a Demo Patron account to view active loans, digital library card, reading shelves, holds, and book suggestions.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800"
        >
          Sign In / Switch Account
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
            My Library Portal
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Signed in as <strong>{currentMember.full_name}</strong> ·{' '}
            <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs">{currentMember.member_code}</span> · Status:{' '}
            <StatusBadge tone={currentMember.status === 'Active' ? 'emerald' : 'rose'}>
              {currentMember.status}
            </StatusBadge>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCardModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-900 to-teal-800 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
        >
          <CreditCard className="h-4 w-4 text-amber-300" aria-hidden="true" />
          Digital Library Card (QR)
        </button>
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
          <p className="text-xs font-medium text-stone-500">Active &amp; Pending Loans</p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">
            {openLoans.length} <span className="font-sans text-sm font-normal text-stone-500">/ {maxLoans}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-amber-500 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">Waitlist &amp; Ready Holds</p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">{myReservations.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-rose-500 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">Unpaid Fines</p>
          <p className={`mt-1.5 font-serif-display text-2xl font-bold tabular-nums ${unpaidTotal > 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
            {snapshot.library_settings.currency} {unpaidTotal.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-sky-600 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-stone-500">Saved on Shelves</p>
          <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">{myShelfRows.length}</p>
        </div>
        <div className="col-span-2 rounded-2xl border border-stone-200/90 border-t-4 border-t-emerald-900 bg-white p-4 shadow-2xs lg:col-span-1">
          <p className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span className="inline-flex items-center gap-1">
              <Target className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
              Reading Goal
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
          <p className="mt-1.5 text-[11px] text-stone-500">{goalPct}% of yearly target</p>
        </div>
      </div>

      {/* Active & Pending Loans */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
          <BookOpen className="h-4 w-4 text-emerald-800" aria-hidden="true" />
          Current Loans &amp; Borrow Requests
        </h2>
        {openLoans.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">You have no active loans or pending requests.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5">Copy</th>
                  <th className="px-3 py-2.5">Due Date</th>
                  <th className="px-3 py-2.5">Renewals</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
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
                        <StatusBadge tone={loanStatusTone(loan.status)}>
                          {loan.status}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {loan.status === 'Pending' ? (
                          <span className="text-[11px] text-stone-500">Awaiting librarian</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!renewCheck.eligible || busyId === loan.id}
                            title={renewCheck.reasons.join(' ')}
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
                            Renew
                          </button>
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
                          ? `Ready for pickup until ${res.expires_at?.slice(0, 16).replace('T', ' ')}`
                          : `Waitlist position: #${pos > 0 ? pos : 1}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={res.status === 'ReadyForPickup' ? 'emerald' : 'amber'}>
                        {res.status}
                      </StatusBadge>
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
              Receive due-date reminders, hold alerts, and overdue notices
            </label>
            <button
              type="submit"
              disabled={busyId === 'profile'}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Save Contact Preferences
            </button>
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
              Fine Ledger ({myFines.length})
            </h3>
            {myFines.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">Clean record — no fines assessed.</p>
            ) : (
              <>
                <ul className="mt-2 space-y-2">
                  {myFines.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-stone-900">
                          {f.currency} {f.amount.toFixed(2)} (Paid: {f.paid_amount.toFixed(2)})
                        </p>
                        <p className="text-stone-500">{f.notes}</p>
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
                    </li>
                  ))}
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
                        Pay {snapshot.library_settings.currency} {unpaidTotal.toFixed(2)} via UPI
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-stone-700">
                        UPI ID: {snapshot.library_settings.upi_id}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-600">
                        Show the transaction confirmation to the librarian at the desk to mark your fine settled.
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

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
