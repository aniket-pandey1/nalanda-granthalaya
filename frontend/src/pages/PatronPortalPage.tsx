import { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  BookOpen,
  Clock,
  Download,
  RefreshCw,
  User,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type { Member } from '../schemas/index.ts';
import { checkRenewEligibility, getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import { diffDays, toISODate } from '../domain/dateUtils.ts';
import { StatusBadge, loanStatusTone } from '../components/StatusBadge.tsx';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface PatronPortalPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  onOpenAuth: () => void;
  onRenewLoan: (loanId: string) => Promise<void>;
  onCancelHold: (reservationId: string) => Promise<void>;
  onToggleBookmark: (bookId: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onUpdateProfile: (updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
  }) => Promise<void>;
}

export function PatronPortalPage({
  snapshot,
  currentMember,
  onOpenAuth,
  onRenewLoan,
  onCancelHold,
  onToggleBookmark,
  onMarkNotificationRead,
  onUpdateProfile,
}: PatronPortalPageProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (currentMember) {
      setFullName(currentMember.full_name);
      setPhone(currentMember.phone);
      setNotifyEmail(currentMember.notify_email);
    }
  }, [currentMember]);

  if (!currentMember) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <User className="mx-auto h-10 w-10 text-emerald-800" aria-hidden="true" />
        <h1 className="mt-3 font-serif-display text-2xl font-bold text-stone-900">
          Mera Granthalaya (Pathak Kaksh)
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Apni chalu pustakein, navikaran, pratiksha suchi aur sampark vivaran dekhne ke liye pravesh karein.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800"
        >
          Pravesh / Bhoomika Chunein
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
  const myFines = snapshot.fines.filter((f) => f.member_id === currentMember.id);
  const unpaidTotal = getMemberUnpaidFineTotal(currentMember.id, myFines);
  const myNotifications = snapshot.notifications.filter(
    (n) => n.member_id === currentMember.id
  );
  const myBookmarks = snapshot.reading_lists
    .filter((r) => r.member_id === currentMember.id)
    .map((r) => bookMap.get(r.book_id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const maxLoans =
    currentMember.max_loans_override ?? snapshot.library_settings.max_active_loans;
  const today = toISODate(new Date());

  // Build local database view for eligibility checking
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-2xl font-bold text-stone-900">
            Mera Granthalaya
          </h1>
          <p className="text-sm text-stone-600">
            Pathak: <strong>{currentMember.full_name}</strong> ·{' '}
            <span className="font-mono text-xs">{currentMember.member_code}</span> · Sthiti:{' '}
            <StatusBadge tone={currentMember.status === 'Active' ? 'emerald' : 'rose'}>
              {currentMember.status}
            </StatusBadge>
          </p>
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Chalu Pustakein & Aavedan</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {openLoans.length} <span className="text-sm font-normal text-stone-500">/ {maxLoans}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Pratiksha & Aarakshan</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{myReservations.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Bakaya Shulk</p>
          <p className={`mt-1 text-2xl font-bold ${unpaidTotal > 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
            {snapshot.library_settings.currency} {unpaidTotal.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">Pathan Suchi</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{myBookmarks.length}</p>
        </div>
      </div>

      {/* Active & Pending Loans */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
          <BookOpen className="h-4 w-4 text-emerald-800" aria-hidden="true" />
          Chalu Adhyayan & Pustak Aavedan
        </h2>
        {openLoans.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">Abhi koi chalu pustak ya aavedan nahi hai.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-2.5">Pustak</th>
                  <th className="px-3 py-2.5">Prati</th>
                  <th className="px-3 py-2.5">Wapasi Tithi</th>
                  <th className="px-3 py-2.5">Navikaran</th>
                  <th className="px-3 py-2.5">Sthiti</th>
                  <th className="px-3 py-2.5 text-right">Karya</th>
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
                        {copy?.copy_code ?? 'Pratiksharat'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-stone-800">
                        {loan.due_date ?? '—'}
                        {daysLeft !== null && (
                          <span className="ml-1.5 text-[11px] text-stone-500">
                            ({daysLeft < 0 ? `${Math.abs(daysLeft)} din vilamb` : `${daysLeft} din shesh`})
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
                          <span className="text-[11px] text-stone-500">Granthpal sweekriti shesh</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!renewCheck.eligible || busyId === loan.id}
                            title={renewCheck.reasons.join(' ')}
                            onClick={() =>
                              runAction(
                                loan.id,
                                () => onRenewLoan(loan.id),
                                `"${book?.title ?? 'Pustak'}" ka navikaran safal raha.`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            Navikaran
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
            Pratiksha & Aarakshan Suchi
          </h2>
          {myReservations.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">Koi chalu pratiksha aarakshan nahi hai.</p>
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
                          ? `Sangrah ke liye taiyar: ${res.expires_at?.slice(0, 16).replace('T', ' ')}`
                          : `Pratiksha kramank: #${pos > 0 ? pos : 1}`}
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
                            'Aarakshan radd kiya gaya.'
                          )
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      >
                        Radd Karein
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
            Suchnaein (Notifications)
          </h2>
          {myNotifications.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">Abhi koi nayi suchna nahi hai.</p>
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
                      Padh Liya
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Reading List & Profile Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Bookmark className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Meri Pathan Suchi
            </h2>
            {myBookmarks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    'meri-pathan-suchi.json',
                    JSON.stringify(myBookmarks, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Niryat (Export)
              </button>
            )}
          </div>
          {myBookmarks.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">
              Pustak Suchi mein kisi bhi granth par bookmark dabakar yahan surakshit karein.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {myBookmarks.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-stone-900">{b.title}</p>
                    <p className="text-stone-600">{b.authors.join(', ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(b.id)}
                    className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-stone-700 hover:bg-stone-100"
                  >
                    Hataein
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-stone-900">
            Sampark Vivaran & Suchna Niyam
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Pathak apna sampark vivaran surakshit roop se badal sakte hain (<code className="font-mono">auth.uid() = id</code>).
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
                  }),
                'Sampark vivaran surakshit ho gaya.'
              );
            }}
            className="mt-4 space-y-3"
          >
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-stone-700">
                Poora Naam
              </label>
              <input
                id="prof-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-stone-700">
                Doorbhash (Phone)
              </label>
              <input
                id="prof-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-stone-800">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300"
              />
              Wapasi tithi smaran, aarakshan aur vilambit suchnaein prapt karein
            </label>
            <button
              type="submit"
              disabled={busyId === 'profile'}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Vivaran Surakshit Karein
            </button>
          </form>
        </section>
      </div>

      {/* Borrowing & Fine History */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-stone-900">
          Purana Adhyayan Itihas & Shulk Khata
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Pichli Pustakein ({loanHistory.length})
            </h3>
            {loanHistory.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">Abhi koi purana adhyayan itihas nahi hai.</p>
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

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Shulk Khata ({myFines.length})
            </h3>
            {myFines.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">Swachh khata — koi shulk bakaya nahi.</p>
            ) : (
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
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
