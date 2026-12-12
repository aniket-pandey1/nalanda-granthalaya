import { lazy, Suspense, useState } from 'react';
import {
  ArrowLeftRight,
  BookPlus,
  Check,
  Coins,
  Layers,
  Lightbulb,
  Play,
  Plus,
  Printer,
  QrCode,
  ShieldAlert,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  Book,
  BookSuggestion,
  Copy,
  CopyCondition,
  CopyStatus,
  Fine,
  Member,
  MemberRole,
  SuggestionStatus,
} from '../schemas/index.ts';
import { checkBorrowEligibility, getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import { StatusBadge, copyStatusTone } from '../components/StatusBadge.tsx';
import {
  buildUpiPaymentUri,
  generateCode128DataUrl,
  generateQrDataUrl,
} from '../services/barcodePrint.ts';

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
  onUpdateSuggestion?: (
    suggestionId: string,
    status: SuggestionStatus,
    staffNotes: string
  ) => Promise<void>;
  onCatalogSuggestion?: (suggestion: BookSuggestion) => void;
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
  onUpdateSuggestion,
  onCatalogSuggestion,
  onOpenAdminLogin,
}: LibrarianAdminPageProps) {
  const [subTab, setSubTab] = useState<'desk' | 'inventory' | 'suggestions' | 'members' | 'fines'>('desk');
  const [scannerTarget, setScannerTarget] = useState<'checkout-copy' | 'checkout-member' | 'return' | null>(null);

  const [checkoutCopyId, setCheckoutCopyId] = useState('');
  const [checkoutMemberId, setCheckoutMemberId] = useState('');
  const [returnCopyId, setReturnCopyId] = useState('');

  const [inventorySearch, setInventorySearch] = useState('');
  const [showArchivedInventory, setShowArchivedInventory] = useState(true);
  const [labelBookTarget, setLabelBookTarget] = useState<Book | null>(null);
  const [receiptFineTarget, setReceiptFineTarget] = useState<Fine | null>(null);
  const [upiPreviewFine, setUpiPreviewFine] = useState<{ fine: Fine; qrUrl: string } | null>(null);
  const [suggestionNotes, setSuggestionNotes] = useState<Record<string, string>>({});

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
    if (scannerTarget === 'checkout-member') {
      const matchedMember = snapshot.members.find(
        (m) =>
          m.member_code.toLowerCase() === normalized ||
          m.id.toLowerCase() === normalized
      );
      if (!matchedMember) {
        setBanner({ tone: 'err', text: `No member matches QR/code "${code}".` });
        return;
      }
      setCheckoutMemberId(matchedMember.id);
      setBanner({
        tone: 'ok',
        text: `Selected member ${matchedMember.full_name} (${matchedMember.member_code}).`,
      });
      return;
    }

    const matchedCopy = snapshot.copies.find(
      (c) =>
        c.barcode.toLowerCase() === normalized ||
        c.copy_code.toLowerCase() === normalized
    );
    if (!matchedCopy) {
      setBanner({ tone: 'err', text: `No copy matches barcode "${code}".` });
      return;
    }
    if (scannerTarget === 'checkout-copy') {
      setCheckoutCopyId(matchedCopy.id);
    } else if (scannerTarget === 'return') {
      setReturnCopyId(matchedCopy.id);
    }
    setBanner({
      tone: 'ok',
      text: `Scanned ${matchedCopy.copy_code} (${bookMap.get(matchedCopy.book_id)?.title ?? ''}).`,
    });
  };

  const filteredBooks = snapshot.books.filter((book) => {
    if (!showArchivedInventory && book.is_archived) return false;
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      book.title.toLowerCase().includes(q) ||
      book.authors.some((a) => a.toLowerCase().includes(q)) ||
      book.call_number.toLowerCase().includes(q) ||
      (book.isbn_13 && book.isbn_13.toLowerCase().includes(q))
    );
  });

  const pendingSuggestionsCount = snapshot.book_suggestions.filter(
    (s) => s.status === 'Pending'
  ).length;

  const sortedSuggestions = [...snapshot.book_suggestions].sort((a, b) => {
    const aVotes = snapshot.suggestion_upvotes.filter((u) => u.suggestion_id === a.id).length;
    const bVotes = snapshot.suggestion_upvotes.filter((u) => u.suggestion_id === b.id).length;
    if (aVotes !== bVotes) return bVotes - aVotes;
    return b.created_at.localeCompare(a.created_at);
  });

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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div>
          <h1 className="font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            Librarian Operations Desk
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Atomic PostgreSQL RPC circulation, multi-copy inventory, patron directory, and fine ledger.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-stone-200/80 bg-stone-100/90 p-1">
          {(
            [
              ['desk', 'Checkout & Requests', ArrowLeftRight],
              ['inventory', 'Catalog & Copies', Layers],
              ['suggestions', 'Book Requests', Lightbulb],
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
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
              {id === 'desk' && pendingRequests.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {pendingRequests.length}
                </span>
              )}
              {id === 'suggestions' && pendingSuggestionsCount > 0 && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {pendingSuggestionsCount}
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
                  onClick={() => setScannerTarget('checkout-copy')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Scan Copy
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
                  <div className="flex items-center justify-between">
                    <label htmlFor="co-member" className="block text-xs font-medium text-stone-700">
                      Patron Member
                    </label>
                    <button
                      type="button"
                      onClick={() => setScannerTarget('checkout-member')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline"
                    >
                      <QrCode className="h-3 w-3" aria-hidden="true" />
                      Scan Card QR
                    </button>
                  </div>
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Catalog &amp; Multi-Copy Inventory ({filteredBooks.length} of {snapshot.books.length} titles · {snapshot.copies.length} copies)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Search title, author, ISBN, call #..."
                aria-label="Filter catalog inventory"
                className="w-60 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={showArchivedInventory}
                  onChange={(e) => setShowArchivedInventory(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-stone-300"
                />
                Show archived
              </label>
              <button
                type="button"
                onClick={() => onOpenBookForm(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <BookPlus className="h-4 w-4" aria-hidden="true" />
                Add Book Title
              </button>
            </div>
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
                {filteredBooks.map((book) => {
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
                            {bookCopies.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setLabelBookTarget(book)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                                title="Print spine and barcode labels"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                                Labels
                              </button>
                            )}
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

      {subTab === 'suggestions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900">
              Patron Book Requests &amp; Acquisitions ({sortedSuggestions.length})
            </h2>
          </div>

          {sortedSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
              No patron book suggestions submitted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedSuggestions.map((sug) => {
                const voteCount = snapshot.suggestion_upvotes.filter(
                  (u) => u.suggestion_id === sug.id
                ).length;
                const staffNote = suggestionNotes[sug.id] ?? sug.staff_notes ?? '';

                return (
                  <div
                    key={sug.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-stone-900">{sug.title}</span>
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
                          <StatusBadge tone="slate">{voteCount} upvotes</StatusBadge>
                        </div>
                        <p className="mt-1 text-xs text-stone-600">
                          Author: {sug.authors || '—'} · ISBN: {sug.isbn || '—'} · Suggested by{' '}
                          {sug.requester_name}
                        </p>
                        {sug.notes && (
                          <p className="mt-1 text-xs text-stone-700">{sug.notes}</p>
                        )}
                      </div>

                      {onCatalogSuggestion && sug.status !== 'Added' && (
                        <button
                          type="button"
                          onClick={() => onCatalogSuggestion(sug)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Catalog This Book
                        </button>
                      )}
                    </div>

                    {onUpdateSuggestion && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                        <input
                          type="text"
                          value={staffNote}
                          onChange={(e) =>
                            setSuggestionNotes((prev) => ({ ...prev, [sug.id]: e.target.value }))
                          }
                          placeholder="Staff acquisition note..."
                          aria-label={`Staff note for ${sug.title}`}
                          className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                        />
                        {(['Approved', 'Ordered', 'Added', 'Rejected'] as const).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAction(
                                () => onUpdateSuggestion(sug.id, nextSt, staffNote),
                                `Marked "${sug.title}" as ${nextSt}.`
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                              nextSt === 'Rejected'
                                ? 'border-rose-200 text-rose-800 hover:bg-rose-50'
                                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                            }`}
                          >
                            {nextSt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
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
                        {snapshot.library_settings.upi_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const uri = buildUpiPaymentUri({
                                upiId: snapshot.library_settings.upi_id,
                                payeeName: snapshot.library_settings.library_name,
                                amount: remaining,
                                note: `Fine ${member?.member_code ?? fine.id.slice(0, 6)}`,
                              });
                              const qrUrl = await generateQrDataUrl(uri, 200);
                              setUpiPreviewFine({ fine, qrUrl });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            Show UPI QR
                          </button>
                        )}
                      </div>
                    )}

                    {(fine.status === 'Paid' || fine.status === 'Waived') && (
                      <div className="mt-3 flex justify-end border-t border-stone-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => setReceiptFineTarget(fine)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Print Receipt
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

      {/* Printable Spine & Code 128 Barcode Labels Modal */}
      {labelBookTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="labels-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <div>
                <h2 id="labels-modal-title" className="text-base font-semibold text-stone-900">
                  Spine &amp; Copy Barcode Labels — {labelBookTarget.title}
                </h2>
                <p className="text-xs text-stone-600">
                  Formatted for standard adhesive sticker sheets (Call # + Code 128B Barcode).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setLabelBookTarget(null)}
                  aria-label="Close label sheet"
                  className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {snapshot.copies
                .filter((c) => c.book_id === labelBookTarget.id)
                .map((copy) => (
                  <div
                    key={copy.id}
                    className="print-avoid-break flex items-center justify-between gap-3 rounded-xl border border-stone-300 bg-white p-3.5 text-stone-900"
                  >
                    <div className="flex h-full w-20 shrink-0 flex-col items-center justify-center rounded-lg border border-stone-300 bg-stone-50 p-2 text-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-stone-500">
                        SPINE
                      </span>
                      <span className="mt-1 font-mono text-xs font-bold leading-tight">
                        {labelBookTarget.call_number.split(' ').join('\n')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 text-center">
                      <p className="truncate text-[11px] font-semibold">{labelBookTarget.title}</p>
                      <img
                        src={generateCode128DataUrl(copy.barcode)}
                        alt={`Barcode ${copy.barcode}`}
                        className="mx-auto mt-1.5 h-10 max-w-full"
                      />
                      <p className="mt-1 font-mono text-[11px] font-medium">
                        {copy.copy_code} · {copy.barcode}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable Settled Fine Receipt Modal */}
      {receiptFineTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <h2 id="receipt-modal-title" className="text-base font-semibold text-stone-900">
                Library Fine Receipt
              </h2>
              <button
                type="button"
                onClick={() => setReceiptFineTarget(null)}
                aria-label="Close receipt"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 rounded-xl border border-stone-300 bg-white p-4 text-xs text-stone-900">
              <div className="border-b border-dashed border-stone-300 pb-2 text-center">
                <p className="font-serif-display text-lg font-bold">
                  {snapshot.library_settings.library_name}
                </p>
                <p className="font-mono text-[11px] text-stone-600">
                  RECEIPT #{receiptFineTarget.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div className="space-y-1">
                <p>
                  <strong>Member:</strong>{' '}
                  {memberMap.get(receiptFineTarget.member_id)?.full_name ?? receiptFineTarget.member_id} (
                  {memberMap.get(receiptFineTarget.member_id)?.member_code})
                </p>
                <p>
                  <strong>Assessed Amount:</strong> {receiptFineTarget.currency}{' '}
                  {receiptFineTarget.amount.toFixed(2)}
                </p>
                <p>
                  <strong>Paid Amount:</strong> {receiptFineTarget.currency}{' '}
                  {receiptFineTarget.paid_amount.toFixed(2)}
                </p>
                <p>
                  <strong>Status:</strong> {receiptFineTarget.status}
                </p>
                <p>
                  <strong>Settled Date:</strong>{' '}
                  {(receiptFineTarget.settled_at ?? receiptFineTarget.assessed_at).slice(0, 10)}
                </p>
                {receiptFineTarget.notes && (
                  <p>
                    <strong>Notes:</strong> {receiptFineTarget.notes}
                  </p>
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
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desk UPI QR Payment Modal */}
      {upiPreviewFine && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upi-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 id="upi-modal-title" className="text-base font-semibold text-stone-900">
                Scan to Pay Fine via UPI
              </h2>
              <button
                type="button"
                onClick={() => setUpiPreviewFine(null)}
                aria-label="Close UPI QR"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={upiPreviewFine.qrUrl}
              alt="UPI Payment QR"
              className="mx-auto mt-4 h-48 w-48 rounded-xl border border-stone-200 bg-white p-2"
            />
            <p className="mt-3 text-sm font-bold text-stone-900">
              {upiPreviewFine.fine.currency}{' '}
              {Math.max(0, upiPreviewFine.fine.amount - upiPreviewFine.fine.paid_amount).toFixed(2)}
            </p>
            <p className="font-mono text-xs text-stone-600">
              {snapshot.library_settings.upi_id}
            </p>
          </div>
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
