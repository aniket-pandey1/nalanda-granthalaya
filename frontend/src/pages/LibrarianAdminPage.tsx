import { lazy, Suspense, useState } from 'react';
import {
  ArrowLeftRight,
  BookPlus,
  Check,
  Coins,
  Layers,
  Play,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  Book,
  Copy,
  CopyCondition,
  CopyStatus,
  Member,
  MemberRole,
} from '../schemas/index.ts';
import { checkBorrowEligibility, getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import { StatusBadge, copyStatusTone } from '../components/StatusBadge.tsx';

const BarcodeScannerModal = lazy(() =>
  import('../components/BarcodeScannerModal.tsx').then((m) => ({
    default: m.BarcodeScannerModal,
  }))
);

interface LibrarianAdminPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  onOpenBookForm: (book: Book | null) => void;
  onSaveBook: (book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }) => Promise<void>;
  onSaveCopy: (copy: Omit<Copy, 'id' | 'created_at'> & { id?: string }) => Promise<void>;
  onDeleteCopy: (copyId: string) => Promise<void>;
  onCheckout: (input: { copyId?: string; bookId?: string; memberId: string }) => Promise<void>;
  onReturn: (copyId: string) => Promise<{ assignedHoldMemberId?: string }>;
  onApproveRequest: (loanId: string) => Promise<void>;
  onRejectRequest: (loanId: string, reason: string) => Promise<void>;
  onUpdateMember: (
    memberId: string,
    updates: Partial<Pick<Member, 'status' | 'role' | 'max_loans_override'>>
  ) => Promise<void>;
  onRecordPayment: (fineId: string, amount: number, notes: string) => Promise<void>;
  onWaiveFine: (fineId: string, notes: string) => Promise<void>;
  onRunOverdueScan: () => Promise<{ newlyOverdue: number; finesUpdated: number; expiredHolds: number }>;
  onOpenAdminLogin?: () => void;
}

export function LibrarianAdminPage({
  snapshot,
  currentMember,
  onOpenBookForm,
  onSaveBook,
  onSaveCopy,
  onDeleteCopy,
  onCheckout,
  onReturn,
  onApproveRequest,
  onRejectRequest,
  onUpdateMember,
  onRecordPayment,
  onWaiveFine,
  onRunOverdueScan,
  onOpenAdminLogin,
}: LibrarianAdminPageProps) {
  const [subTab, setSubTab] = useState<'desk' | 'inventory' | 'members' | 'fines'>('desk');
  const [scannerTarget, setScannerTarget] = useState<'checkout' | 'return' | null>(null);

  const [checkoutCopyId, setCheckoutCopyId] = useState('');
  const [checkoutMemberId, setCheckoutMemberId] = useState('');
  const [returnCopyId, setReturnCopyId] = useState('');

  const [selectedBookForCopies, setSelectedBookForCopies] = useState<string | null>(null);
  const [newCopyCode, setNewCopyCode] = useState('');
  const [newBarcode, setNewBarcode] = useState('');
  const [newShelf, setNewShelf] = useState('Floor 1 · General · A1');
  const [newCondition, setNewCondition] = useState<CopyCondition>('New');

  const [memberSearch, setMemberSearch] = useState('');
  const [fineFilter, setFineFilter] = useState<'all' | 'Unpaid' | 'Paid' | 'Waived'>('Unpaid');
  const [fineAmounts, setFineAmounts] = useState<Record<string, string>>({});
  const [fineNotes, setFineNotes] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  if (
    !currentMember ||
    (currentMember.role !== 'librarian' && currentMember.role !== 'admin')
  ) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-700" aria-hidden="true" />
        <h1 className="mt-3 font-serif-display text-2xl font-bold text-stone-900">
          Librarian Access Required
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          This workspace requires <code className="font-mono">librarian</code> or{' '}
          <code className="font-mono">admin</code> privileges enforced by PostgreSQL Row-Level Security.
        </p>
        {onOpenAdminLogin && (
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="mt-5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800"
          >
            Go to Admin Login
          </button>
        )}
      </div>
    );
  }

  const isAdmin = currentMember.role === 'admin';
  const bookMap = new Map(snapshot.books.map((b) => [b.id, b]));
  const copyMap = new Map(snapshot.copies.map((c) => [c.id, c]));
  const memberMap = new Map(snapshot.members.map((m) => [m.id, m]));

  const issuableCopies = snapshot.copies.filter(
    (c) => c.status === 'Available' || c.status === 'Reserved'
  );
  const checkedOutCopies = snapshot.copies.filter((c) => c.status === 'CheckedOut');
  const pendingRequests = snapshot.loans.filter((l) => l.status === 'Pending');

  const pseudoDb = {
    ...snapshot,
    audit_logs: snapshot.audit_logs,
  };

  const selectedCheckoutCopy = copyMap.get(checkoutCopyId);
  const checkoutEligibility =
    selectedCheckoutCopy && checkoutMemberId
      ? checkBorrowEligibility(
          pseudoDb,
          checkoutMemberId,
          selectedCheckoutCopy.book_id,
          selectedCheckoutCopy.id
        )
      : null;

  const handleAction = async (fn: () => Promise<void>, okMessage: string) => {
    setBusy(true);
    setBanner(null);
    try {
      await fn();
      setBanner({ tone: 'ok', text: okMessage });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBarcodeScan = (code: string) => {
    const normalized = code.trim().toLowerCase();
    const matchedCopy = snapshot.copies.find(
      (c) =>
        c.barcode.toLowerCase() === normalized ||
        c.copy_code.toLowerCase() === normalized
    );
    if (!matchedCopy) {
      setBanner({ tone: 'err', text: `No copy matches barcode "${code}".` });
      return;
    }
    if (scannerTarget === 'checkout') {
      setCheckoutCopyId(matchedCopy.id);
    } else if (scannerTarget === 'return') {
      setReturnCopyId(matchedCopy.id);
    }
    setBanner({
      tone: 'ok',
      text: `Scanned ${matchedCopy.copy_code} (${bookMap.get(matchedCopy.book_id)?.title ?? ''}).`,
    });
  };

  const filteredMembers = snapshot.members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
    );
  });

  const filteredFines = snapshot.fines.filter((f) =>
    fineFilter === 'all' ? true : f.status === fineFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif-display text-2xl font-bold text-stone-900">
            Librarian Operations Desk
          </h1>
          <p className="text-sm text-stone-600">
            Atomic PostgreSQL RPC circulation, multi-copy inventory, patron directory, and fine ledger.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['desk', 'Checkout & Requests', ArrowLeftRight],
              ['inventory', 'Catalog & Copies', Layers],
              ['members', 'Members', Users],
              ['fines', 'Fines Ledger', Coins],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                subTab === id
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
              {id === 'desk' && pendingRequests.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {pendingRequests.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-sm font-medium ${
            banner.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {banner.text}
        </div>
      )}

      {subTab === 'desk' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Direct Checkout */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900">
                  Direct Desk Checkout (<code className="font-mono text-xs">checkout_copy</code>)
                </h2>
                <button
                  type="button"
                  onClick={() => setScannerTarget('checkout')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Scan Barcode
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAction(async () => {
                    await onCheckout({
                      copyId: checkoutCopyId,
                      memberId: checkoutMemberId,
                    });
                    setCheckoutCopyId('');
                  }, 'Copy checked out atomically.');
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label htmlFor="co-copy" className="block text-xs font-medium text-stone-700">
                    Copy to Issue (Available / Reserved)
                  </label>
                  <select
                    id="co-copy"
                    required
                    value={checkoutCopyId}
                    onChange={(e) => setCheckoutCopyId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select copy...</option>
                    {issuableCopies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.copy_code} · {bookMap.get(c.book_id)?.title ?? c.book_id} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="co-member" className="block text-xs font-medium text-stone-700">
                    Patron Member
                  </label>
                  <select
                    id="co-member"
                    required
                    value={checkoutMemberId}
                    onChange={(e) => setCheckoutMemberId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select member...</option>
                    {snapshot.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.member_code} · {m.full_name} ({m.status})
                      </option>
                    ))}
                  </select>
                </div>

                {checkoutEligibility && !checkoutEligibility.eligible && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">
                    {checkoutEligibility.reasons.join(' ')}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    !checkoutCopyId ||
                    !checkoutMemberId ||
                    Boolean(checkoutEligibility && !checkoutEligibility.eligible)
                  }
                  className="w-full rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Issue Copy
                </button>
              </form>
            </section>

            {/* Direct Return */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900">
                  Return Copy (<code className="font-mono text-xs">return_copy</code>)
                </h2>
                <button
                  type="button"
                  onClick={() => setScannerTarget('return')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Scan Barcode
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAction(async () => {
                    const res = await onReturn(returnCopyId);
                    setReturnCopyId('');
                    if (res.assignedHoldMemberId) {
                      const holder = memberMap.get(res.assignedHoldMemberId);
                      setBanner({
                        tone: 'ok',
                        text: `Copy returned & automatically held for queued patron ${holder?.full_name ?? res.assignedHoldMemberId}!`,
                      });
                    }
                  }, 'Copy returned to inventory.');
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label htmlFor="ret-copy" className="block text-xs font-medium text-stone-700">
                    Checked-Out Copy
                  </label>
                  <select
                    id="ret-copy"
                    required
                    value={returnCopyId}
                    onChange={(e) => setReturnCopyId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select checked-out copy...</option>
                    {checkedOutCopies.map((c) => {
                      const activeLoan = snapshot.loans.find(
                        (l) =>
                          l.copy_id === c.id &&
                          (l.status === 'Active' || l.status === 'Overdue')
                      );
                      const borrower = activeLoan
                        ? memberMap.get(activeLoan.member_id)
                        : undefined;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.copy_code} · {bookMap.get(c.book_id)?.title ?? ''} —{' '}
                          {borrower?.full_name ?? ''} ({activeLoan?.status ?? 'CheckedOut'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <p className="text-xs text-stone-600">
                  Returning a copy automatically assigns it to the next FIFO waitlist patron (48h hold window) or marks it Available.
                </p>

                <button
                  type="submit"
                  disabled={busy || !returnCopyId}
                  className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Process Return
                </button>
              </form>
            </section>
          </div>

          {/* Pending Borrow Requests Queue */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">
              Patron Borrow Requests Queue ({pendingRequests.length})
            </h2>
            {pendingRequests.length === 0 ? (
              <p className="mt-2 text-sm text-stone-600">
                All patron borrow requests have been processed.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                  <thead className="bg-stone-50 font-semibold text-stone-700">
                    <tr>
                      <th className="px-3 py-2">Patron</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Note</th>
                      <th className="px-3 py-2">Requested</th>
                      <th className="px-3 py-2 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {pendingRequests.map((req) => {
                      const patron = memberMap.get(req.member_id);
                      const book = bookMap.get(req.book_id);
                      return (
                        <tr key={req.id}>
                          <td className="px-3 py-2.5 font-medium text-stone-900">
                            {patron?.full_name ?? req.member_id}{' '}
                            <span className="font-mono text-stone-500">
                              ({patron?.member_code})
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-stone-800">
                            {book?.title ?? req.book_id}
                          </td>
                          <td className="px-3 py-2.5 text-stone-600">
                            {req.request_notes || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-stone-600">
                            {req.created_at?.slice(0, 10)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () => onApproveRequest(req.id),
                                    `Approved borrow request for ${patron?.full_name}.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () =>
                                      onRejectRequest(
                                        req.id,
                                        'Declined by librarian desk.'
                                      ),
                                    'Request declined.'
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Decline
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900">
              Catalog & Multi-Copy Inventory ({snapshot.books.length} titles · {snapshot.copies.length} copies)
            </h2>
            <button
              type="button"
              onClick={() => onOpenBookForm(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <BookPlus className="h-4 w-4" aria-hidden="true" />
              Add Book Title
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-4 py-3">Title & Authors</th>
                  <th className="px-4 py-3">Call # / ISBN</th>
                  <th className="px-4 py-3">Copies</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {snapshot.books.map((book) => {
                  const bookCopies = snapshot.copies.filter((c) => c.book_id === book.id);
                  const avail = bookCopies.filter((c) => c.status === 'Available').length;
                  const expanded = selectedBookForCopies === book.id;

                  return (
                    <>
                      <tr key={book.id} className={book.is_archived ? 'bg-stone-50/70 opacity-75' : ''}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-stone-900">{book.title}</p>
                          <p className="text-stone-600">{book.authors.join(', ')}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-stone-700">
                          <div>{book.call_number}</div>
                          <div className="text-[11px] text-stone-500">{book.isbn_13 || '—'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={avail > 0 ? 'emerald' : 'amber'}>
                            {avail}/{bookCopies.length} available
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={book.is_archived ? 'rose' : 'slate'}>
                            {book.is_archived ? 'Archived' : 'Active'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedBookForCopies(expanded ? null : book.id)
                              }
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                            >
                              {expanded ? 'Hide Copies' : `Copies (${bookCopies.length})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenBookForm(book)}
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(
                                  () =>
                                    onSaveBook({
                                      ...book,
                                      is_archived: !book.is_archived,
                                    }),
                                  book.is_archived ? 'Title restored.' : 'Title soft-archived.'
                                )
                              }
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-50"
                            >
                              {book.is_archived ? 'Restore' : 'Archive'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr key={`${book.id}-copies`} className="bg-stone-50">
                          <td colSpan={5} className="p-4">
                            <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
                              <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-700">
                                Manage Copies for "{book.title}"
                              </h3>
                              <div className="space-y-2">
                                {bookCopies.map((c) => (
                                  <div
                                    key={c.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2"
                                  >
                                    <div className="flex flex-wrap items-center gap-3">
                                      <span className="font-mono font-semibold text-stone-900">
                                        {c.copy_code}
                                      </span>
                                      <span className="font-mono text-stone-600">{c.barcode}</span>
                                      <span className="text-stone-700">{c.shelf_location}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <select
                                        aria-label={`Condition for ${c.copy_code}`}
                                        value={c.condition}
                                        onChange={(e) =>
                                          handleAction(
                                            () =>
                                              onSaveCopy({
                                                ...c,
                                                condition: e.target.value as CopyCondition,
                                              }),
                                            `Updated condition for ${c.copy_code}.`
                                          )
                                        }
                                        className="rounded border border-stone-300 px-2 py-1 text-xs"
                                      >
                                        {(['New', 'Good', 'Fair', 'Damaged'] as const).map(
                                          (cond) => (
                                            <option key={cond} value={cond}>
                                              {cond}
                                            </option>
                                          )
                                        )}
                                      </select>
                                      <select
                                        aria-label={`Status for ${c.copy_code}`}
                                        value={c.status}
                                        disabled={c.status === 'CheckedOut'}
                                        onChange={(e) =>
                                          handleAction(
                                            () =>
                                              onSaveCopy({
                                                ...c,
                                                status: e.target.value as CopyStatus,
                                              }),
                                            `Updated status for ${c.copy_code}.`
                                          )
                                        }
                                        className="rounded border border-stone-300 px-2 py-1 text-xs disabled:bg-stone-100"
                                      >
                                        {(
                                          [
                                            'Available',
                                            'CheckedOut',
                                            'Reserved',
                                            'Lost',
                                            'Maintenance',
                                          ] as const
                                        ).map((st) => (
                                          <option key={st} value={st}>
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                      <StatusBadge tone={copyStatusTone(c.status)}>
                                        {c.status}
                                      </StatusBadge>
                                      {c.status !== 'CheckedOut' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleAction(
                                              () => onDeleteCopy(c.id),
                                              `Removed ${c.copy_code}.`
                                            )
                                          }
                                          aria-label={`Delete ${c.copy_code}`}
                                          className="rounded p-1 text-rose-700 hover:bg-rose-50"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const nextNum = snapshot.copies.length + 1001;
                                  const code = newCopyCode.trim() || `COPY-${nextNum}`;
                                  const bar =
                                    newBarcode.trim() ||
                                    `${book.isbn_13 || '999000'}-${String(bookCopies.length + 1).padStart(2, '0')}`;
                                  handleAction(async () => {
                                    await onSaveCopy({
                                      copy_code: code,
                                      book_id: book.id,
                                      barcode: bar,
                                      shelf_location: newShelf.trim(),
                                      condition: newCondition,
                                      status: 'Available',
                                      acquired_at: new Date().toISOString().slice(0, 10),
                                      notes: '',
                                    });
                                    setNewCopyCode('');
                                    setNewBarcode('');
                                  }, `Added copy ${code}.`);
                                }}
                                className="grid grid-cols-1 gap-2 border-t border-stone-200 pt-3 sm:grid-cols-5"
                              >
                                <input
                                  placeholder="Copy code (auto)"
                                  value={newCopyCode}
                                  onChange={(e) => setNewCopyCode(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                                />
                                <input
                                  placeholder="Barcode (auto)"
                                  value={newBarcode}
                                  onChange={(e) => setNewBarcode(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                                />
                                <input
                                  placeholder="Shelf location"
                                  required
                                  value={newShelf}
                                  onChange={(e) => setNewShelf(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                                />
                                <select
                                  value={newCondition}
                                  onChange={(e) =>
                                    setNewCondition(e.target.value as CopyCondition)
                                  }
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                                >
                                  <option value="New">New</option>
                                  <option value="Good">Good</option>
                                  <option value="Fair">Fair</option>
                                  <option value="Damaged">Damaged</option>
                                </select>
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Add Copy
                                </button>
                              </form>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-stone-900">
              Member Directory ({filteredMembers.length})
            </h2>
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Filter members by name, code, or email..."
              className="w-72 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Active Loans</th>
                  <th className="px-4 py-3">Unpaid Fines</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredMembers.map((m) => {
                  const activeLoanCount = snapshot.loans.filter(
                    (l) =>
                      l.member_id === m.id &&
                      (l.status === 'Active' || l.status === 'Overdue')
                  ).length;
                  const unpaid = getMemberUnpaidFineTotal(m.id, snapshot.fines);

                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-stone-900">
                          {m.full_name}{' '}
                          <span className="font-mono text-stone-500">
                            ({m.member_code})
                          </span>
                        </p>
                        <p className="text-stone-600">{m.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            aria-label={`Role for ${m.full_name}`}
                            value={m.role}
                            onChange={(e) =>
                              handleAction(
                                () =>
                                  onUpdateMember(m.id, {
                                    role: e.target.value as MemberRole,
                                  }),
                                `Updated role for ${m.full_name}.`
                              )
                            }
                            className="rounded border border-stone-300 px-2 py-1 text-xs"
                          >
                            <option value="patron">patron</option>
                            <option value="librarian">librarian</option>
                            <option value="admin">admin</option>
                          </select>
                        ) : (
                          <StatusBadge tone="slate">{m.role}</StatusBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {activeLoanCount} /{' '}
                        {m.max_loans_override ?? snapshot.library_settings.max_active_loans}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className={unpaid > 0 ? 'font-semibold text-rose-700' : 'text-stone-600'}>
                          {snapshot.library_settings.currency} {unpaid.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={m.status === 'Active' ? 'emerald' : 'rose'}>
                          {m.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              () =>
                                onUpdateMember(m.id, {
                                  status: m.status === 'Active' ? 'Suspended' : 'Active',
                                }),
                              `${m.full_name} is now ${m.status === 'Active' ? 'Suspended' : 'Active'}.`
                            )
                          }
                          className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          {m.status === 'Active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'fines' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-stone-900">
                Fine Ledger & Overdue Assessment
              </h2>
              <select
                aria-label="Filter fines by status"
                value={fineFilter}
                onChange={(e) =>
                  setFineFilter(e.target.value as typeof fineFilter)
                }
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Fines</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Paid">Paid</option>
                <option value="Waived">Waived</option>
              </select>
            </div>

            {isAdmin && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleAction(async () => {
                    const res = await onRunOverdueScan();
                    setBanner({
                      tone: 'ok',
                      text: `Overdue cron completed: ${res.newlyOverdue} newly overdue, ${res.finesUpdated} fine(s) updated, ${res.expiredHolds} expired hold(s).`,
                    });
                  }, 'Daily overdue scan completed.')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run Overdue Scan Now
              </button>
            )}
          </div>

          {filteredFines.length === 0 ? (
            <p className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
              No fines match the selected filter.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredFines.map((fine) => {
                const member = memberMap.get(fine.member_id);
                const remaining = Math.max(0, fine.amount - fine.paid_amount);
                const payVal = fineAmounts[fine.id] ?? remaining.toFixed(2);
                const noteVal = fineNotes[fine.id] ?? '';

                return (
                  <div
                    key={fine.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          {member?.full_name ?? fine.member_id}{' '}
                          <span className="font-mono text-xs text-stone-500">
                            ({member?.member_code})
                          </span>
                        </p>
                        <p className="mt-1 whitespace-pre-line text-xs text-stone-600">
                          {fine.notes || 'Overdue assessment'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-bold text-stone-900">
                          {fine.currency} {fine.amount.toFixed(2)}
                        </p>
                        <p className="text-xs text-stone-500">
                          Paid: {fine.paid_amount.toFixed(2)} · Remaining:{' '}
                          <strong>{remaining.toFixed(2)}</strong>
                        </p>
                        <div className="mt-1">
                          <StatusBadge
                            tone={
                              fine.status === 'Paid'
                                ? 'emerald'
                                : fine.status === 'Waived'
                                  ? 'slate'
                                  : 'rose'
                            }
                          >
                            {fine.status}
                          </StatusBadge>
                        </div>
                      </div>
                    </div>

                    {fine.status === 'Unpaid' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={remaining}
                          aria-label="Payment amount"
                          value={payVal}
                          onChange={(e) =>
                            setFineAmounts((prev) => ({
                              ...prev,
                              [fine.id]: e.target.value,
                            }))
                          }
                          className="w-28 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          aria-label="Mandatory payment or waiver reason note"
                          placeholder="Mandatory reason / receipt note..."
                          value={noteVal}
                          onChange={(e) =>
                            setFineNotes((prev) => ({
                              ...prev,
                              [fine.id]: e.target.value,
                            }))
                          }
                          className="min-w-52 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAction(
                              () =>
                                onRecordPayment(
                                  fine.id,
                                  Number(payVal),
                                  noteVal
                                ),
                              'Payment recorded.'
                            )
                          }
                          className="rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          Record Payment
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAction(
                              () => onWaiveFine(fine.id, noteVal),
                              'Fine waived.'
                            )
                          }
                          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          Waive Fine
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {scannerTarget !== null && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            isOpen
            onClose={() => setScannerTarget(null)}
            onScan={handleBarcodeScan}
          />
        </Suspense>
      )}
    </div>
  );
}
