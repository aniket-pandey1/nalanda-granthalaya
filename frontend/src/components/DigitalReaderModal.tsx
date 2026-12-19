import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type { Book, Member, PatronBookNote } from '../schemas/index.ts';

interface DigitalReaderModalProps {
  book: Book;
  member: Member | null;
  existingNote: PatronBookNote | null;
  onSaveNote: (input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks: number[];
  }) => Promise<void>;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const DigitalReaderModal: React.FC<DigitalReaderModalProps> = ({
  book,
  member,
  existingNote,
  onSaveNote,
  onOpenAuth,
  onClose,
}) => {
  const [currentPage, setCurrentPage] = useState<number>(existingNote?.current_page ?? 1);
  const [totalPages, setTotalPages] = useState<number>(existingNote?.total_pages || 240);
  const [quotesNotes, setQuotesNotes] = useState<string>(existingNote?.quotes_notes ?? '');
  const [bookmarks, setBookmarks] = useState<number[]>(existingNote?.bookmarks ?? []);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canEmbedPdf = useMemo(() => {
    const u = book.digital_url.trim().toLowerCase();
    return Boolean(u) && (u.endsWith('.pdf') || u.includes('/storage/v1/object/public/book-files/'));
  }, [book.digital_url]);

  const progressPct =
    totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;

  const toggleBookmarkPage = () => {
    setBookmarks((prev) =>
      prev.includes(currentPage)
        ? prev.filter((p) => p !== currentPage)
        : [...prev, currentPage].sort((a, b) => a - b)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) {
      onOpenAuth();
      return;
    }
    setSaving(true);
    setError(null);
    setSavedToast(null);
    try {
      await onSaveNote({
        bookId: book.id,
        currentPage,
        totalPages,
        quotesNotes,
        bookmarks,
      });
      setSavedToast('Progress & private notes saved to your library.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reader notes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Digital Reader for ${book.title}`}
    >
      <div className="animate-modal-in flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              <BookOpen className="h-4 w-4" /> In-App Digital Reader & Margin Notes
            </p>
            <h2 className="truncate text-lg font-bold text-slate-900">{book.title}</h2>
            <p className="truncate text-xs text-slate-500">
              {book.authors.join(', ')} · Call #{book.call_number}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {book.digital_url && (
              <a
                href={book.digital_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Full Reader Tab
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              aria-label="Close digital reader"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid flex-1 overflow-y-auto lg:grid-cols-12">
          {/* Left Reading Pane */}
          <div className="border-b border-slate-200 bg-amber-50/35 p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
            {canEmbedPdf ? (
              <div className="space-y-3">
                <iframe
                  title={`PDF Reader — ${book.title}`}
                  src={`${book.digital_url}#page=${Math.max(1, currentPage)}`}
                  className="h-[460px] w-full rounded-xl border border-slate-200 bg-white"
                />
                <p className="text-xs text-slate-500">
                  Direct cloud PDF preview served from Nalanda open-access vault (`book-files`).
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      <FileText className="h-3.5 w-3.5" />
                      Page {currentPage} of {totalPages}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{book.language}</span>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900">{book.title}</h3>
                  <p className="text-sm font-medium text-slate-600">
                    By {book.authors.join(', ')} ({book.pub_year})
                  </p>

                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Edition Companion & Chapter Excerpt
                    </p>
                    <p>{book.synopsis || 'Open this edition using the reader link above or log your chapter notes alongside physical reading.'}</p>
                    {book.concept_tags && book.concept_tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {book.concept_tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700"
                          >
                            <Sparkles className="h-2.5 w-2.5" /> {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Previous Page
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages || 5000, p + 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Next Page
                    </button>
                  </div>
                  {book.digital_url && (
                    <a
                      href={book.digital_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Launch External Full Edition
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Notes & Progress Pane */}
          <form onSubmit={handleSave} className="flex flex-col justify-between gap-4 p-6 lg:col-span-5">
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <span className="font-semibold">Private Reading Log:</span> Your page progress,
                bookmarks, and quotes are protected by owner-only RLS and visible only to you.
              </div>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}
              {savedToast && (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {savedToast}
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Reading Progress</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-slate-700">
                  Current Page
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={currentPage}
                    onChange={(e) => setCurrentPage(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Total Pages
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={totalPages}
                    onChange={(e) => setTotalPages(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Bookmarks</span>
                  <button
                    type="button"
                    onClick={toggleBookmarkPage}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Bookmark className="h-3 w-3 text-amber-500" />
                    {bookmarks.includes(currentPage)
                      ? `Remove p.${currentPage}`
                      : `Bookmark p.${currentPage}`}
                  </button>
                </div>
                {bookmarks.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {bookmarks.map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => setCurrentPage(pg)}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          pg === currentPage
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        p.{pg}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No pages bookmarked yet.</p>
                )}
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Favorite Quotes & Personal Notes
                <textarea
                  rows={6}
                  maxLength={10000}
                  value={quotesNotes}
                  onChange={(e) => setQuotesNotes(e.target.value)}
                  placeholder="Capture memorable quotes, key arguments, or personal reflections…"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {member
                  ? saving
                    ? 'Saving…'
                    : 'Save Progress & Notes'
                  : 'Sign In to Save Notes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
