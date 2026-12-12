import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Layers,
  X,
} from 'lucide-react';
import type { EnrichedBook } from '../domain/catalogQuery.ts';
import type { Member } from '../schemas/index.ts';
import { StatusBadge, copyStatusTone } from './StatusBadge.tsx';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';

interface BookDetailModalProps {
  item: EnrichedBook | null;
  relatedTitles: EnrichedBook[];
  currentMember: Member | null;
  isBookmarked: boolean;
  hasActiveLoan: boolean;
  hasPendingRequest: boolean;
  hasActiveHold: boolean;
  onClose: () => void;
  onSelectRelated: (item: EnrichedBook) => void;
  onToggleBookmark: (bookId: string) => Promise<void>;
  onSubmitBorrowRequest: (bookId: string, notes: string) => Promise<void>;
  onPlaceHold: (bookId: string) => Promise<void>;
  onEditBook?: (item: EnrichedBook) => void;
  onOpenAuth: () => void;
}

export function BookDetailModal({
  item,
  relatedTitles,
  currentMember,
  isBookmarked,
  hasActiveLoan,
  hasPendingRequest,
  hasActiveHold,
  onClose,
  onSelectRelated,
  onToggleBookmark,
  onSubmitBorrowRequest,
  onPlaceHold,
  onEditBook,
  onOpenAuth,
}: BookDetailModalProps) {
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setFeedback(null);
    setNotes('');
  }, [item?.book.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const { book, copies } = item;
  const coverSrc =
    book.cover_url ||
    makeFallbackCoverDataUrl(
      book.title,
      book.authors[0] ?? 'Author',
      book.genres[0] ?? 'General',
      book.call_number
    );
  const isStaff =
    currentMember?.role === 'librarian' || currentMember?.role === 'admin';

  const handleAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ tone: 'ok', text: successMessage });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-white/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-emerald-900">
              {book.call_number}
            </span>
            <span className="text-stone-300">•</span>
            <span className="text-xs text-stone-600">{book.format}</span>
          </div>
          <div className="flex items-center gap-2">
            {isStaff && onEditBook && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditBook(item);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Sampadan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Vivaran band karein"
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[200px_1fr]">
            <div>
              <img
                src={coverSrc}
                alt={`${book.title} aavaran`}
                className="aspect-[26/38] w-full max-w-[200px] rounded-xl border border-stone-200 object-cover shadow-md"
              />
              <button
                type="button"
                onClick={() =>
                  currentMember
                    ? handleAction(
                        () => onToggleBookmark(book.id),
                        isBookmarked
                          ? 'Pathan suchi se hata diya gaya.'
                          : 'Pathan suchi mein surakshit kiya gaya.'
                      )
                    : onOpenAuth()
                }
                disabled={busy}
                className="mt-3 flex w-full max-w-[200px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100"
              >
                {isBookmarked ? (
                  <>
                    <BookmarkCheck className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    Pathan Suchi Mein Hai
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    Pathan Suchi Mein Jodein
                  </>
                )}
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap gap-1.5">
                  {book.genres.map((g) => (
                    <StatusBadge key={g} tone="slate">
                      {g}
                    </StatusBadge>
                  ))}
                  {book.is_archived && <StatusBadge tone="rose">Sangrahit</StatusBadge>}
                </div>
                <h2
                  id="detail-modal-title"
                  className="mt-2 font-serif-display text-2xl font-bold text-stone-900 sm:text-3xl"
                >
                  {book.title}
                </h2>
                <p className="mt-1 text-base font-medium text-stone-700">
                  Lekhak: {book.authors.join(', ')}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-stone-500">Prakashak</dt>
                  <dd className="mt-0.5 font-medium text-stone-900">{book.publisher || '—'}</dd>
                </div>
                <div>
                  <dt className="text-stone-500">Varsh / Sanskaran</dt>
                  <dd className="mt-0.5 font-medium text-stone-900">
                    {book.pub_year} {book.edition ? `· ${book.edition}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">ISBN-13 / ISBN-10</dt>
                  <dd className="mt-0.5 font-mono font-medium text-stone-900">
                    {book.isbn_13 || book.isbn_10 || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Bhasha</dt>
                  <dd className="mt-0.5 font-medium text-stone-900">{book.language}</dd>
                </div>
              </dl>

              <p className="text-sm leading-relaxed text-stone-700">
                {book.synopsis || 'Is pustak ka parichay uplabdh nahi hai.'}
              </p>

              {/* Real-Time Circulation Status & Patron Action */}
              <div className="rounded-xl border border-stone-200 bg-[#faf8f5] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {item.availableCopies > 0 ? (
                        <StatusBadge tone="emerald">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.totalCopies} mein se {item.availableCopies} Uplabdh
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="amber">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          0/{item.totalCopies} Uplabdh ({item.waitlistCount} pratiksha mein)
                        </StatusBadge>
                      )}
                    </div>
                    {item.availableCopies === 0 && item.nextAvailableDate && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-stone-700">
                        <CalendarClock className="h-3.5 w-3.5 text-amber-800" aria-hidden="true" />
                        Anumanit agali uplabdh tithi:{' '}
                        <strong className="font-mono">{item.nextAvailableDate}</strong>
                      </p>
                    )}
                  </div>

                  {!currentMember ? (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                    >
                      Pustak Maangne ke Liye Pravesh Karein
                    </button>
                  ) : hasActiveLoan ? (
                    <StatusBadge tone="sky">Aapke Paas Chalu Hai</StatusBadge>
                  ) : hasPendingRequest ? (
                    <StatusBadge tone="amber">Aavedan Vicharadhin Hai</StatusBadge>
                  ) : hasActiveHold ? (
                    <StatusBadge tone="amber">Pratiksha Aarakshan Sakriya</StatusBadge>
                  ) : item.availableCopies > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Aavedan tippani (vaikalpik)..."
                        aria-label="Aavedan tippani"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || book.is_archived}
                        onClick={() =>
                          handleAction(
                            () => onSubmitBorrowRequest(book.id, notes),
                            'Pustak maang aavedan Granthpal sweekriti ke liye bhej diya gaya!'
                          )
                        }
                        className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Pustak Maang Bhejein
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || book.is_archived || item.checkedOutCopies + item.reservedCopies === 0}
                      onClick={() =>
                        handleAction(
                          () => onPlaceHold(book.id),
                          'Pratiksha suchi mein aapka naam darj ho gaya!'
                        )
                      }
                      className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      Pratiksha Suchi Mein Jodein
                    </button>
                  )}
                </div>

                {feedback && (
                  <p
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                      feedback.tone === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Copies Inventory Table */}
          <div className="mt-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <Layers className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Pustak Pratiyan ({copies.length})
            </h3>
            {copies.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">Abhi koi prati darj nahi hai.</p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-xl border border-stone-200">
                <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                  <thead className="bg-stone-50 font-semibold text-stone-700">
                    <tr>
                      <th className="px-3 py-2">Prati Sankhya</th>
                      <th className="px-3 py-2">Barcode</th>
                      <th className="px-3 py-2">Almari Sthaan</th>
                      <th className="px-3 py-2">Dashaa</th>
                      <th className="px-3 py-2">Sthiti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 bg-white">
                    {copies.map((copy) => (
                      <tr key={copy.id}>
                        <td className="px-3 py-2 font-mono font-medium text-stone-900">
                          {copy.copy_code}
                        </td>
                        <td className="px-3 py-2 font-mono text-stone-700">{copy.barcode}</td>
                        <td className="px-3 py-2 text-stone-700">{copy.shelf_location}</td>
                        <td className="px-3 py-2 text-stone-700">{copy.condition}</td>
                        <td className="px-3 py-2">
                          <StatusBadge tone={copyStatusTone(copy.status)}>
                            {copy.status}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Related Titles */}
          {relatedTitles.length > 0 && (
            <div className="mt-6 border-t border-stone-200 pt-5">
              <h3 className="text-sm font-semibold text-stone-900">Saman Pustakein</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {relatedTitles.map((rel) => (
                  <button
                    key={rel.book.id}
                    type="button"
                    onClick={() => onSelectRelated(rel)}
                    className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-left transition hover:border-emerald-700 hover:bg-white"
                  >
                    <p className="line-clamp-1 text-xs font-semibold text-stone-900">
                      {rel.book.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-stone-600">
                      {rel.book.authors.join(', ')}
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-emerald-800">
                      {rel.availableCopies}/{rel.totalCopies} uplabdh
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
