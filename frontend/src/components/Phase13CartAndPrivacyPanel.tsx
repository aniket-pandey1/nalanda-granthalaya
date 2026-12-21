import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  CheckCircle2,
  ClipboardList,
  Download,
  Lock,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  AccessibilityRemediationRecord,
  Book,
  BookCartItem,
  Member,
} from '../schemas/index.ts';
import {
  buildCartCallNumberPicklist,
  exportCartToBibtexBundle,
  maskPatronNameForSlip,
} from '../domain/index.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface Phase13CartAndPrivacyPanelProps {
  currentMember: Member;
  books: Book[];
  cartItems: BookCartItem[];
  armRecords: AccessibilityRemediationRecord[];
  onRemoveFromCart: (bookId: string) => Promise<void>;
  onToggleHidePatronName: (hide: boolean) => Promise<void>;
}

export const Phase13CartAndPrivacyPanel: React.FC<Phase13CartAndPrivacyPanelProps> = ({
  currentMember,
  books,
  cartItems,
  armRecords,
  onRemoveFromCart,
  onToggleHidePatronName,
}) => {
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const stagedBooks = useMemo(
    () =>
      cartItems
        .map((c) => bookMap.get(c.book_id))
        .filter((b): b is Book => Boolean(b)),
    [cartItems, bookMap]
  );

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const hideFlag = Boolean(currentMember.hide_patron_name_on_slips);

  return (
    <section
      aria-label="Research Book Bag, Hold Privacy & Accessibility Remediation Registry"
      className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div>
          <h2 className="font-serif-display text-lg font-bold text-stone-900">
            Research Book Bag · Hold Slip Privacy · NISO ARM Accessible Formats
          </h2>
          <p className="text-xs text-stone-600">
            Persistent OPAC Book Bag with 1-click BibTeX &amp; shelf picklist export, Koha HidePatronName privacy guard, and campus NISO ARM remediation availability.
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Book Bag / Cart */}
        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <ShoppingBag className="h-4 w-4 text-emerald-800" /> Research Book Bag ({stagedBooks.length})
            </span>
            {stagedBooks.length > 0 && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(exportCartToBibtexBundle(stagedBooks), 'nalanda-book-bag.bib', 'text/plain');
                    notify(`Exported ${stagedBooks.length} staged titles to BibTeX.`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  <Download className="h-3 w-3" /> Export .bib
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(buildCartCallNumberPicklist(stagedBooks), 'shelf-picklist.txt', 'text/plain');
                    notify('Downloaded Call Number Stack Picklist (.txt).');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <ClipboardList className="h-3 w-3" /> Picklist
                </button>
              </div>
            )}
          </div>
          {stagedBooks.length === 0 ? (
            <p className="text-[11px] text-stone-600">
              Your Research Book Bag is empty. Use &ldquo;Add to Bag&rdquo; on any Catalog card to batch citations or shelf call numbers.
            </p>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {stagedBooks.map((book) => (
                <div
                  key={book.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-stone-900">{book.title}</p>
                    <p className="text-[10px] text-stone-500">
                      [{book.call_number}] · {book.authors.join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === book.id}
                    onClick={async () => {
                      setBusyId(book.id);
                      try {
                        await onRemoveFromCart(book.id);
                        notify(`Removed ${book.title} from bag.`);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="rounded border border-rose-200 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Hold Slip Privacy Lock & NISO ARM Registry */}
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white p-3">
            <div>
              <p className="inline-flex items-center gap-1 font-bold text-indigo-950">
                <Lock className="h-3.5 w-3.5" /> Koha Hold-Slip Name Masking (HidePatronName)
              </p>
              <p className="text-[11px] text-stone-600">
                Hold shelf preview:{' '}
                <strong className="text-stone-900">
                  {maskPatronNameForSlip(currentMember.full_name, currentMember.member_code, hideFlag)}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await onToggleHidePatronName(!hideFlag);
                notify(!hideFlag ? 'Hold-slip privacy masking enabled.' : 'Hold-slip privacy masking disabled.');
              }}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                hideFlag
                  ? 'bg-emerald-900 text-white'
                  : 'border border-indigo-300 bg-indigo-50 text-indigo-950'
              }`}
            >
              {hideFlag ? 'Masked Active' : 'Enable Masking'}
            </button>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 space-y-1.5">
            <p className="inline-flex items-center gap-1 font-bold text-sky-950">
              <Accessibility className="h-3.5 w-3.5" /> NISO ARM Accessible Remediated Editions ({armRecords.length})
            </p>
            <div className="max-h-24 space-y-1 overflow-y-auto">
              {armRecords.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1 text-[11px]">
                  <span className="truncate font-semibold text-stone-900">
                    {rec.book_title} · {rec.remediation_type}
                  </span>
                  <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                    {rec.conformance_wcag}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
