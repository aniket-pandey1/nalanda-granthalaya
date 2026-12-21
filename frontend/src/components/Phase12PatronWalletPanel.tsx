import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  CreditCard,
  Mail,
  MessageSquare,
  Users,
} from 'lucide-react';
import type {
  Book,
  BookReview,
  CirculationEmailReceipt,
  Fine,
  Loan,
  Member,
  Reservation,
} from '../schemas/index.ts';
import {
  calculatePatronPersonalValueSavings,
  computeHouseholdOverdueSummary,
  evaluateEcardSelfRenewalEligibility,
} from '../domain/index.ts';
import { getMemberUnpaidFineTotal } from '../domain/eligibility.ts';

interface Phase12PatronWalletPanelProps {
  currentMember: Member;
  allMembers: Member[];
  books: Book[];
  loans: Loan[];
  reservations: Reservation[];
  fines: Fine[];
  reviews: BookReview[];
  emailReceipts: CirculationEmailReceipt[];
  onSelfRenewEcard: () => Promise<void>;
  onSetReservationExpiry: (reservationId: string, expiresAt: string | null) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
}

export const Phase12PatronWalletPanel: React.FC<Phase12PatronWalletPanelProps> = ({
  currentMember,
  allMembers,
  books,
  loans,
  reservations,
  fines,
  reviews,
  emailReceipts,
  onSelfRenewEcard,
  onSetReservationExpiry,
  onDeleteReview,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [holdExpiryDrafts, setHoldExpiryDrafts] = useState<Record<string, string>>({});

  const myLoans = useMemo(
    () => loans.filter((l) => l.member_id === currentMember.id),
    [loans, currentMember.id]
  );
  const myActiveHolds = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.member_id === currentMember.id &&
          (r.status === 'Queued' || r.status === 'ReadyForPickup')
      ),
    [reservations, currentMember.id]
  );
  const myReviews = useMemo(
    () => reviews.filter((r) => r.member_id === currentMember.id),
    [reviews, currentMember.id]
  );
  const myReceipts = useMemo(
    () => emailReceipts.filter((e) => e.member_id === currentMember.id),
    [emailReceipts, currentMember.id]
  );

  const personalSavings = useMemo(
    () => calculatePatronPersonalValueSavings(myLoans, books),
    [myLoans, books]
  );
  const householdOverdue = useMemo(
    () => computeHouseholdOverdueSummary(currentMember, allMembers, loans),
    [currentMember, allMembers, loans]
  );
  const unpaidTotal = getMemberUnpaidFineTotal(
    currentMember.id,
    fines.filter((f) => f.member_id === currentMember.id)
  );
  const ecardCheck = evaluateEcardSelfRenewalEligibility(currentMember, unpaidTotal);
  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const notify = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(null), 4000);
  };

  return (
    <section
      aria-label="Patron Value Wallet, eRENEW, Hold Expiry & Reviews Moderation"
      className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3">
        <div>
          <h2 className="font-serif-display text-lg font-bold text-stone-900">
            Patron Value Wallet · eCard eRENEW · Hold Expirations &amp; Review Console
          </h2>
          <p className="text-xs text-stone-600">
            ALA Library Value Calculator · Quipu eRENEW Self-Extension · Evergreen 3.17 Hold Expiry &amp; Household Overdues · VuFind 11 Reviews &amp; Email Receipts
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      {/* Household Overdue Rollup Banner */}
      {householdOverdue.householdOverdueCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-950">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Users className="h-4 w-4 text-rose-700" /> Household Overdue Alert: {householdOverdue.householdOverdueCount}{' '}
            overdue item(s) across {householdOverdue.householdMemberCount} linked family member(s)
          </span>
          <span className="font-mono text-[10px]">{householdOverdue.memberLabels.join(' · ')}</span>
        </div>
      )}

      {/* Savings Value + Quipu eRENEW */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 text-xs space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950">
            <Coins className="h-4 w-4 text-emerald-700" /> Personal Library Borrowing Savings
          </span>
          <p className="font-serif-display text-2xl font-bold text-emerald-900">
            INR {personalSavings.estimatedRetailSavedInr.toLocaleString('en-IN')} Saved
          </p>
          <p className="text-stone-700">{personalSavings.valueReceiptHeadline}</p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-sky-950">
              <CreditCard className="h-4 w-4 text-sky-700" /> Quipu eCard / eRENEW Verification
            </span>
            <span className="font-mono text-[10px] text-sky-900">
              Exp: {currentMember.membership_expires_at || currentMember.virtual_card_expires_at || 'Rolling'}
            </span>
          </div>
          <p className="text-stone-700">{ecardCheck.reason}</p>
          <button
            type="button"
            disabled={!ecardCheck.eligible || busyId === 'ecard'}
            onClick={async () => {
              setBusyId('ecard');
              try {
                await onSelfRenewEcard();
                notify('Self-service eCard extended by +365 days!');
              } finally {
                setBusyId(null);
              }
            }}
            className="rounded-lg bg-sky-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
          >
            {busyId === 'ecard' ? 'Extending…' : 'Self-Renew eCard (+1 Year)'}
          </button>
        </div>
      </div>

      {/* Hold Expiration Set + Reviews + Receipts */}
      <div className="grid gap-4 lg:grid-cols-3 text-xs">
        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
            <Calendar className="h-4 w-4 text-amber-700" /> Patron-Set Hold Expirations ({myActiveHolds.length})
          </span>
          {myActiveHolds.length === 0 ? (
            <p className="text-[11px] text-stone-500">No active holds awaiting expiration.</p>
          ) : (
            myActiveHolds.slice(0, 3).map((hold) => (
              <div key={hold.id} className="rounded-xl border border-stone-200 bg-white p-2 space-y-1">
                <p className="truncate font-semibold text-stone-900">
                  {bookMap.get(hold.book_id)?.title ?? hold.book_id}
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    aria-label="Custom hold expiration date"
                    value={holdExpiryDrafts[hold.id] ?? hold.patron_expires_at ?? ''}
                    onChange={(e) =>
                      setHoldExpiryDrafts((prev) => ({ ...prev, [hold.id]: e.target.value }))
                    }
                    className="rounded border border-stone-300 px-1.5 py-0.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const nextDate = holdExpiryDrafts[hold.id] || null;
                      await onSetReservationExpiry(hold.id, nextDate);
                      notify('Updated custom hold expiration date.');
                    }}
                    className="rounded bg-stone-900 px-2 py-0.5 text-[10px] font-semibold text-white"
                  >
                    Set Expiry
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
            <MessageSquare className="h-4 w-4 text-indigo-700" /> My Reviews &amp; Ratings ({myReviews.length})
          </span>
          {myReviews.length === 0 ? (
            <p className="text-[11px] text-stone-500">You have not posted reviews yet.</p>
          ) : (
            myReviews.slice(0, 3).map((rev) => (
              <div key={rev.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-stone-900">
                    {bookMap.get(rev.book_id)?.title ?? 'Catalog Title'} ({rev.rating}/5)
                  </p>
                  <p className="truncate text-[10px] text-stone-500">{rev.review_text}</p>
                </div>
                {onDeleteReview && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteReview(rev.id);
                      notify('Removed your book review.');
                    }}
                    className="shrink-0 rounded border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-800 hover:bg-rose-50"
                  >
                    Delete
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
            <Mail className="h-4 w-4 text-emerald-700" /> Circulation Email Receipts ({myReceipts.length})
          </span>
          {myReceipts.length === 0 ? (
            <p className="text-[11px] text-stone-500">No transaction email receipts recorded yet.</p>
          ) : (
            myReceipts.slice(0, 3).map((rcpt) => (
              <div key={rcpt.id} className="rounded-xl border border-stone-200 bg-white p-2 text-[11px]">
                <p className="font-semibold text-stone-900">
                  {rcpt.action_type} · {rcpt.book_title}
                </p>
                <p className="text-[10px] text-stone-500">
                  Sent {rcpt.sent_at.slice(0, 10)} {rcpt.due_date ? `· Due ${rcpt.due_date}` : ''}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
