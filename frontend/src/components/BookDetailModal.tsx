import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Compass,
  Copy as CopyIcon,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  GitBranch,
  Layers,
  Lock,
  MapPin,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { EnrichedBook } from '../domain/catalogQuery.ts';
import type {
  BookReview,
  CdlLoan,
  Member,
  PatronBookNote,
  ReadingShelf,
  WebAnnotation,
} from '../schemas/index.ts';
import { StatusBadge, copyStatusTone } from './StatusBadge.tsx';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';
import { saveBookToOpfsCabinet } from '../services/opfsOfflineCabinet.ts';
import { formatCitation } from '../services/barcodePrint.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import {
  buildCoinsTitleAttr,
  exportBookToBibTeX,
  exportBookToBibframeJsonLd,
  exportBookToCslJson,
  exportBookToMarcXml,
  exportBookToRis,
} from '../services/bibliographicFormats.ts';
import { buildConsortiaLookupLinks } from '../services/scholarlyEnrichment.ts';
import {
  computeSeriesNeighbors,
  deriveShelfWayfindingLocation,
} from '../domain/phase7Discovery.ts';
import {
  LOCAL_CONTEXTS_LABELS,
  buildMementoArchiveUrl,
} from '../services/fairAndArchiveApis.ts';
import { buildBookAccessibilityJsonLd } from '../services/phase9StandardsApis.ts';
import {
  detectPreviousCheckout,
  evaluateCulturalAccessProtocol,
  exportArchivalToLinkedArtJsonLd,
  exportBookToOpenWemiJsonLd,
} from '../domain/phase10Governance.ts';
import {
  probeIiifAuthorization,
  resolveBookIiifManifestUrl,
} from '../services/phase10StandardsApis.ts';
import {
  buildIsbdmManifestationRecord,
  buildLibStaticArchivalHtml,
} from '../domain/index.ts';
import { DigitalReaderModal } from './DigitalReaderModal.tsx';
import { ShelfMapModal } from './ShelfMapModal.tsx';

interface BookDetailModalProps {
  item: EnrichedBook | null;
  relatedTitles: EnrichedBook[];
  allCatalog?: EnrichedBook[];
  workSiblings?: EnrichedBook[];
  iiifManifestEndpointUrl?: string;
  reviews: BookReview[];
  currentMember: Member | null;
  currentShelf: ReadingShelf | null;
  patronNote?: PatronBookNote | null;
  activeCdlLoan?: CdlLoan | null;
  hasActiveLoan: boolean;
  hasPendingRequest: boolean;
  hasActiveHold: boolean;
  onClose: () => void;
  onSelectRelated: (item: EnrichedBook) => void;
  onSetReadingShelf: (bookId: string, shelf: ReadingShelf | null) => Promise<void>;
  onSavePatronNote?: (input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks?: number[];
  }) => Promise<void>;
  onSaveReview: (
    bookId: string,
    rating: number,
    reviewText: string,
    extras?: { moodTags?: string[]; pace?: 'Slow' | 'Medium' | 'Fast' | null; contentWarning?: string }
  ) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onSubmitBorrowRequest: (bookId: string, notes: string) => Promise<void>;
  onPlaceHold: (bookId: string, patronExpiresAt?: string | null) => Promise<void>;
  onRecordInHouseUse?: (bookId: string) => Promise<number>;
  onAcquireCdlSeat?: (bookId: string) => Promise<void>;
  onReleaseCdlSeat?: (cdlLoanId: string) => Promise<void>;
  onRecordPdaPreview?: (bookId: string) => Promise<{
    pdaPreviewCount: number;
    pdaThreshold: number;
    autoPoTriggered: boolean;
  }>;
  webAnnotations?: WebAnnotation[];
  onSaveWebAnnotation?: (input: {
    bookId: string;
    motivation: WebAnnotation['motivation'];
    selector: WebAnnotation['target_selector'];
    bodyValue: string;
    visibility: 'Private' | 'Public';
  }) => Promise<WebAnnotation>;
  onOpenKnowledgeGraph?: (item: EnrichedBook) => void;
  onRequestReadingRoomCall?: (input: {
    bookId?: string | null;
    archivalNodeId?: string | null;
    callNumber: string;
    purpose: string;
    scheduledDate: string;
  }) => Promise<unknown>;
  onIssueItemRecall?: (loanId: string, reason: string) => Promise<unknown>;
  activeBookLoanId?: string | null;
  allLoans?: import('../schemas/index.ts').Loan[];
  onPlaceGroupHold?: (workGroupId: string, bookIds: string[]) => Promise<unknown>;
  onCreateArticleRequest?: (input: {
    bookId: string;
    chapterOrArticle: string;
    pageRange: string;
    purpose: string;
  }) => Promise<unknown>;
  onEditBook?: (item: EnrichedBook) => void;
  onOpenAuth: () => void;
}

const SHELF_LABELS: Record<ReadingShelf, string> = {
  want_to_read: 'Want to Read',
  reading: 'Currently Reading',
  finished: 'Finished',
};

function safeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|data:application\/pdf)/i.test(trimmed)) return trimmed;
  return null;
}

export function BookDetailModal({
  item,
  relatedTitles,
  allCatalog = relatedTitles,
  workSiblings = [],
  iiifManifestEndpointUrl,
  reviews,
  currentMember,
  currentShelf,
  patronNote = null,
  activeCdlLoan = null,
  hasActiveLoan,
  hasPendingRequest,
  hasActiveHold,
  onClose,
  onSelectRelated,
  onSetReadingShelf,
  onSavePatronNote,
  onSaveReview,
  onDeleteReview,
  onSubmitBorrowRequest,
  onPlaceHold,
  onRecordInHouseUse,
  onAcquireCdlSeat,
  onReleaseCdlSeat,
  onRecordPdaPreview,
  webAnnotations = [],
  onSaveWebAnnotation,
  onOpenKnowledgeGraph,
  onRequestReadingRoomCall,
  onIssueItemRecall,
  activeBookLoanId = null,
  allLoans = [],
  onPlaceGroupHold,
  onCreateArticleRequest,
  onEditBook,
  onOpenAuth,
}: BookDetailModalProps) {
  const [notes, setNotes] = useState('');
  const [holdExpiresDraft, setHoldExpiresDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [mapLocation, setMapLocation] = useState<string | null>(null);
  const [showContentWarnings, setShowContentWarnings] = useState(false);

  const ownReview =
    currentMember && item
      ? reviews.find((r) => r.member_id === currentMember.id && r.book_id === item.book.id) ?? null
      : null;

  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewMoodInput, setReviewMoodInput] = useState('');
  const [reviewPace, setReviewPace] = useState<'Slow' | 'Medium' | 'Fast' | ''>('');
  const [reviewWarningInput, setReviewWarningInput] = useState('');

  useEffect(() => {
    setFeedback(null);
    setCopiedNotice(null);
    setNotes('');
    setShowContentWarnings(false);
  }, [item?.book.id]);

  useEffect(() => {
    setReviewRating(ownReview?.rating ?? 5);
    setReviewText(ownReview?.review_text ?? '');
    setReviewMoodInput((ownReview?.mood_tags ?? []).join(', '));
    setReviewPace(ownReview?.pace ?? '');
    setReviewWarningInput(ownReview?.content_warning ?? '');
  }, [ownReview?.id, ownReview?.rating, ownReview?.review_text, ownReview?.mood_tags, ownReview?.pace, ownReview?.content_warning, item?.book.id]);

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
  const digitalHref = safeExternalUrl(book.digital_url ?? '');
  const bookReviews = reviews.filter((r) => r.book_id === book.id);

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

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedNotice(`${label} copied!`);
      setTimeout(() => setCopiedNotice(null), 2500);
    } catch {
      setFeedback({ tone: 'err', text: `Copy failed. Value: ${value}` });
    }
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#book/${book.id}`
      : `#book/${book.id}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
    >
      <div className="animate-modal-in max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-stone-200 bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-emerald-900">
              {book.call_number}
            </span>
            <span className="text-stone-300">•</span>
            <span className="text-xs text-stone-600">{book.format}</span>
            {item.averageRating !== null && (
              <>
                <span className="text-stone-300">•</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                  {item.averageRating} ({item.reviewCount})
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenKnowledgeGraph && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenKnowledgeGraph(item);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-900 hover:bg-purple-100"
              >
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                Knowledge Graph
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCopyText(shareUrl, 'Book link')}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Share
            </button>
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
                Edit Title
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close book detail"
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          {copiedNotice && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              {copiedNotice}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-[200px_1fr]">
            <div className="space-y-3">
              <img
                src={coverSrc}
                alt={`Cover of ${book.title}`}
                className="aspect-[26/38] w-full max-w-[200px] rounded-xl border border-stone-200 object-cover shadow-md"
              />

              {/* Reading Shelf Control */}
              <div className="max-w-[200px] space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                <label
                  htmlFor="reading-shelf-select"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700"
                >
                  <Bookmark className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Reading Shelf
                </label>
                {currentMember ? (
                  <select
                    id="reading-shelf-select"
                    disabled={busy}
                    value={currentShelf ?? ''}
                    onChange={(e) => {
                      const val = e.target.value as ReadingShelf | '';
                      void handleAction(
                        () => onSetReadingShelf(book.id, val ? val : null),
                        val
                          ? `Moved to "${SHELF_LABELS[val]}" shelf.`
                          : 'Removed from reading shelves.'
                      );
                    }}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-800"
                  >
                    <option value="">Not on a shelf</option>
                    <option value="want_to_read">Want to Read</option>
                    <option value="reading">Currently Reading</option>
                    <option value="finished">Finished</option>
                  </select>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
                  >
                    Sign in to track shelf
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setReaderOpen(true)}
                className="flex w-full max-w-[200px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                {patronNote && patronNote.current_page > 0
                  ? `Reader & Notes (p.${patronNote.current_page})`
                  : 'Digital Reader & Notes'}
              </button>

              {copies.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMapLocation(copies[0]!.shelf_location)}
                  className="flex w-full max-w-[200px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Locate on Shelf Map
                </button>
              )}

              {digitalHref && (
                <a
                  href={digitalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex max-w-[200px] items-center justify-center gap-1.5 rounded-xl bg-sky-800 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  External Digital Link
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap gap-1.5">
                  {book.genres.map((g) => (
                    <StatusBadge key={g} tone="slate">
                      {g}
                    </StatusBadge>
                  ))}
                  {book.is_archived && <StatusBadge tone="rose">Archived</StatusBadge>}
                </div>
                <h2
                  id="detail-modal-title"
                  className="mt-2 font-serif-display text-2xl font-bold text-stone-900 sm:text-3xl"
                >
                  {book.title}
                </h2>
                <p className="mt-1 text-base font-medium text-stone-700">
                  by {book.authors.join(', ')}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-stone-500">Publisher</dt>
                  <dd className="mt-0.5 font-medium text-stone-900">{book.publisher || '—'}</dd>
                </div>
                <div>
                  <dt className="text-stone-500">Year / Edition</dt>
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
                  <dt className="text-stone-500">Language</dt>
                  <dd className="mt-0.5 font-medium text-stone-900">{book.language}</dd>
                </div>
              </dl>

              <p className="text-sm leading-relaxed text-stone-700">
                {book.synopsis || 'No synopsis recorded for this title.'}
              </p>

              {/* StoryGraph Moods, Pace, Exam Tracks, Accessibility & Spoiler-Protected Content Warnings */}
              <div className="space-y-2 rounded-xl border border-stone-200 bg-white p-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {book.pace && <StatusBadge tone="amber">Pace: {book.pace}</StatusBadge>}
                  {book.reading_level && (
                    <StatusBadge tone="slate">{book.reading_level}</StatusBadge>
                  )}
                  {(book.mood_tags ?? []).map((mood) => (
                    <span
                      key={mood}
                      className="rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-900"
                    >
                      {mood}
                    </span>
                  ))}
                  {(book.exam_tracks ?? []).map((track) => (
                    <span
                      key={track}
                      className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900"
                    >
                      Exam: {track}
                    </span>
                  ))}
                </div>
                {(book.accessibility_features ?? []).length > 0 && (
                  <p className="text-[11px] text-stone-600">
                    <strong className="text-stone-800">EPUB / Format Accessibility:</strong>{' '}
                    {book.accessibility_features!.join(' · ')}
                  </p>
                )}
                {(book.content_warnings ?? []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowContentWarnings((v) => !v)}
                      className="inline-flex items-center gap-1 rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                    >
                      <Eye className="h-3 w-3" />
                      {showContentWarnings ? 'Hide content warnings' : 'Reveal content warnings'}
                    </button>
                    {showContentWarnings && (
                      <span className="text-[11px] font-medium text-rose-800">
                        {book.content_warnings!.join(' · ')}
                      </span>
                    )}
                  </div>
                )}
                {workSiblings.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="font-semibold text-stone-700">FRBR Work Editions:</span>
                    {workSiblings.map((sib) => (
                      <button
                        key={sib.book.id}
                        type="button"
                        onClick={() => onSelectRelated(sib)}
                        className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50"
                      >
                        {sib.book.format} ({sib.book.pub_year}) · {sib.availableCopies}/{sib.totalCopies}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* COinS Metadata Span for Zotero / Mendeley & Scholarly/ILS Standards Exports */}
              <span className="Z3988 hidden" title={buildCoinsTitleAttr(book)} aria-hidden="true" />
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-stone-600">Cite &amp; Standards:</span>
                {(['APA', 'MLA', 'BibTeX'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => handleCopyText(formatCitation(book, style), `${style} citation`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                  >
                    <CopyIcon className="h-3 w-3" aria-hidden="true" />
                    {style}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToRis(book),
                      `${book.call_number.replace(/[^a-z0-9]/gi, '_')}.ris`,
                      'application/x-research-info-systems'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                >
                  <Download className="h-3 w-3" /> .RIS
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToBibTeX(book),
                      `${book.call_number.replace(/[^a-z0-9]/gi, '_')}.bib`,
                      'application/x-bibtex'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                >
                  <Download className="h-3 w-3" /> .BIB
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToCslJson(book),
                      `${book.id.slice(0, 8)}.csl.json`,
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                >
                  CSL-JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToBibframeJsonLd(book),
                      `${book.id.slice(0, 8)}.bibframe.jsonld`,
                      'application/ld+json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                >
                  BIBFRAME
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToMarcXml(book),
                      `${book.id.slice(0, 8)}.marc.xml`,
                      'application/marcxml+xml'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                >
                  MARCXML
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportBookToOpenWemiJsonLd(book, copies),
                      `${book.id.slice(0, 8)}.openwemi.jsonld`,
                      'application/ld+json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  OpenWEMI
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportArchivalToLinkedArtJsonLd({
                        id: book.id,
                        title: book.title,
                        creator: book.authors[0],
                        dateLabel: String(book.pub_year),
                        callNumber: book.call_number,
                        iiifManifestUrl:
                          resolveBookIiifManifestUrl(book.id, book.iiif_manifest_url) ?? undefined,
                      }),
                      `${book.id.slice(0, 8)}.linkedart.jsonld`,
                      'application/ld+json'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                >
                  Linked Art
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void import('../domain/phase11StandardsDomain.ts').then((m) =>
                      triggerFileDownload(m.exportBookToEdmJsonLd(book), `${book.id.slice(0, 8)}.edm.jsonld`, 'application/ld+json')
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 text-[11px] font-semibold text-sky-950 hover:bg-sky-100"
                >
                  Europeana EDM
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void import('../domain/phase11StandardsDomain.ts').then((m) =>
                      triggerFileDownload(
                        m.exportArchivalToLidoXml({
                          id: book.id,
                          title: book.title,
                          creator: book.authors[0] ?? 'Unknown',
                          dateLabel: String(book.pub_year),
                        }),
                        `${book.id.slice(0, 8)}.lido.xml`,
                        'application/xml'
                      )
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 text-[11px] font-semibold text-sky-950 hover:bg-sky-100"
                >
                  LIDO v1.1
                </button>
              </div>
              {book.bookplate_donor && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-[11px] text-amber-950">
                  <strong>Bookplate (MARC 541):</strong> Donated by {book.bookplate_donor}
                  {book.bookplate_endowment ? ` · ${book.bookplate_endowment}` : ''}
                </div>
              )}
              {book.is_challenged && (
                <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-2.5 py-1.5 text-[11px] text-rose-950">
                  <strong>Intellectual Freedom Context:</strong> {book.challenge_context || 'Preserved with academic reconsideration record.'}
                </div>
              )}
              {(() => {
                const links = buildConsortiaLookupLinks(book.title, book.isbn_13);
                return (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
                    <span className="font-semibold">Indian Consortia Lookups:</span>
                    <a href={links.ndliUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline">
                      NDLI Search
                    </a>
                    <span>·</span>
                    <a href={links.indcatUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline">
                      INFLIBNET IndCat
                    </a>
                    <span>·</span>
                    <a href={links.shodhgangaUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline">
                      Shodhganga Theses
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const content = `${book.title}\nBy ${book.authors.join(', ')}\nCall #: ${book.call_number}\n\n${book.synopsis}`;
                          await saveBookToOpfsCabinet(
                            {
                              bookId: book.id,
                              title: book.title,
                              format: book.format,
                              sourceUrl: book.digital_url || window.location.href,
                            },
                            content
                          );
                          setFeedback({
                            tone: 'ok',
                            text: 'Saved offline inside your browser Origin Private File System (OPFS) cabinet!',
                          });
                        } catch (err) {
                          setFeedback({
                            tone: 'err',
                            text: err instanceof Error ? err.message : 'Failed to cache offline.',
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      Save Offline (OPFS)
                    </button>
                  </div>
                );
              })()}

              {/* EPUB Accessibility 1.1 & IFLA LRM Metadata Strip (#15, #28) */}
              {(book.a11y_schema || book.lrm_work_uri) && (
                <div className="grid gap-2 rounded-xl border border-stone-200 bg-stone-50/80 p-2.5 text-[11px] text-stone-700 sm:grid-cols-2">
                  {book.a11y_schema && (
                    <div>
                      <p className="font-bold text-stone-900">EPUB Accessibility 1.1 Compliance</p>
                      <p className="text-emerald-900">{book.a11y_schema.conformsTo ?? 'WCAG 2.1 AA'}</p>
                      <p className="text-[10px] text-stone-500">
                        Modes: {(book.a11y_schema.accessMode ?? ['textual']).join(', ')} · Hazards:{' '}
                        {(book.a11y_schema.accessibilityHazard ?? ['none']).join(', ')}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            `${book.id.slice(0, 8)}.a11y.jsonld`,
                            buildBookAccessibilityJsonLd(book),
                            'application/ld+json'
                          )
                        }
                        className="mt-1 inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50"
                      >
                        <Download className="h-2.5 w-2.5" /> A11y JSON-LD
                      </button>
                    </div>
                  )}
                  {book.lrm_work_uri && (
                    <div>
                      <p className="font-bold text-stone-900">IFLA LRM Work → Expression → Item</p>
                      <p className="truncate font-mono text-[10px] text-indigo-800">{book.lrm_work_uri}</p>
                      <p className="text-[10px] text-stone-500">
                        Role: {book.lrm_relator_role ?? 'author'} ·{' '}
                        {book.lrm_expression_notes || `${book.language} ${book.format}`}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Phase 7: Book Series Sequencer, Local Contexts TK/BC, BKFNDr Wayfinding & Memento URI-M */}
              {(() => {
                const seriesNeighbors = computeSeriesNeighbors(item, allCatalog);
                const wayfinding = deriveShelfWayfindingLocation(
                  book.call_number,
                  copies[0]?.shelf_location ?? '',
                  copies[0]?.branch
                );
                const tkCodes = book.tk_labels ?? [];
                const rawMemento =
                  book.memento_url ||
                  (book.digital_url ? buildMementoArchiveUrl(book.digital_url) : '');
                const safeMemento = rawMemento ? safeExternalUrl(rawMemento) : null;
                return (
                  <div className="space-y-2.5">
                    {(book.series_name || seriesNeighbors.length > 0) && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-bold text-indigo-950">
                            <Layers className="h-3.5 w-3.5 text-indigo-700" />
                            Series Sequence: {book.series_name}
                            {book.series_position ? ` · Book #${book.series_position}` : ''}
                          </span>
                          <span className="text-[10px] text-indigo-800">
                            {seriesNeighbors.length || 1} volume(s) in catalog
                          </span>
                        </div>
                        {seriesNeighbors.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {seriesNeighbors.map((sib) => {
                              const isCurrent = sib.book.id === book.id;
                              return (
                                <button
                                  key={sib.book.id}
                                  type="button"
                                  disabled={isCurrent}
                                  onClick={() => onSelectRelated(sib)}
                                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition ${
                                    isCurrent
                                      ? 'border-indigo-700 bg-indigo-800 text-white'
                                      : 'border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100'
                                  }`}
                                >
                                  #{sib.book.series_position ?? '?'} {sib.book.title}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {tkCodes.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 text-[11px]">
                        <p className="font-bold text-amber-950">
                          Local Contexts Traditional Knowledge (TK) &amp; Biocultural (BC) Governance
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {tkCodes.map((code) => {
                            const meta = LOCAL_CONTEXTS_LABELS[code];
                            return (
                              <span
                                key={code}
                                title={meta?.summary ?? code}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  meta?.badgeColor ?? 'bg-amber-900 text-amber-50'
                                }`}
                              >
                                {code} · {meta?.name ?? 'Community Protocol'}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 text-[11px] sm:grid-cols-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-950">
                            <Compass className="h-3.5 w-3.5 text-emerald-800" />
                            Stack Wayfinding · Bay {wayfinding.bayNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setMapLocation(copies[0]?.shelf_location || book.call_number)
                            }
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline"
                          >
                            <MapPin className="h-3 w-3" />
                            Floor Map
                          </button>
                        </div>
                        <p className="mt-0.5 text-[10px] font-semibold text-emerald-900">
                          {wayfinding.floorLabel} · {wayfinding.wingTitle}
                        </p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[10px] text-stone-700">
                          {wayfinding.stepByStep.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>

                      <div className="flex flex-col justify-between gap-1.5 border-t border-emerald-200/70 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                        <div>
                          <p className="font-bold text-stone-900">
                            Web Archive Link-Rot &amp; Memento URI-M
                          </p>
                          <p className="mt-0.5 text-[10px] text-stone-600">
                            Link Health:{' '}
                            <span
                              className={`font-bold ${
                                book.external_link_health === 'Broken'
                                  ? 'text-rose-700'
                                  : book.external_link_health === 'Redirected'
                                    ? 'text-amber-700'
                                    : 'text-emerald-800'
                              }`}
                            >
                              {book.external_link_health ?? 'Healthy'}
                            </span>
                          </p>
                        </div>
                        {safeMemento ? (
                          <a
                            href={safeMemento}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 self-start rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Open Memento / Wayback Snapshot
                          </a>
                        ) : (
                          <span className="text-[10px] text-stone-500">
                            Print &amp; local shelf edition (no external URL snapshot required)
                          </span>
                        )}
                        {iiifManifestEndpointUrl && (
                          <a
                            href={`${iiifManifestEndpointUrl}?id=${encodeURIComponent(book.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 self-start rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-indigo-900 hover:bg-indigo-50"
                          >
                            <ExternalLink className="h-3 w-3" />
                            IIIF Presentation v3.0 Manifest
                          </a>
                        )}
                        {(() => {
                          const isbdm = buildIsbdmManifestationRecord(book);
                          return (
                            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-white px-2.5 py-1.5 text-[10px]">
                              <span className="text-stone-700">
                                <strong>IFLA ISBDM:</strong> {isbdm.carrierCategory} ·{' '}
                                {isbdm.isbdmCompliant ? '4/4 Compliant' : `${isbdm.mandatoryElementsPresent}/4`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const htmlDoc = buildLibStaticArchivalHtml({
                                    title: book.title,
                                    authors: book.authors,
                                    year: book.pub_year,
                                    identifier: book.isbn_13 || book.call_number,
                                    summary: book.synopsis || book.title,
                                    citationLine: `${book.authors.join(', ')} (${book.pub_year}). ${book.title}.`,
                                  });
                                  triggerFileDownload(
                                    htmlDoc,
                                    `${book.id.slice(0, 8)}-libstatic.html`,
                                    'text/html'
                                  );
                                  setFeedback({
                                    tone: 'ok',
                                    text: 'Downloaded Lib-Static standalone archival HTML edition!',
                                  });
                                }}
                                className="ml-auto rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-950 hover:bg-emerald-100"
                              >
                                Lib-Static HTML
                              </button>
                            </div>
                          );
                        })()}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {onRequestReadingRoomCall && currentMember && (
                            <button
                              type="button"
                              onClick={() =>
                                void onRequestReadingRoomCall({
                                  bookId: book.id,
                                  callNumber: book.call_number,
                                  purpose: `Closed-stack consultation for ${book.title}`,
                                  scheduledDate: new Date().toISOString().slice(0, 10),
                                }).then(() =>
                                  setFeedback({
                                    tone: 'ok',
                                    text: 'Submitted Aeon/FOLIO Reading Room call slip!',
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-950 hover:bg-amber-50"
                            >
                              Request Reading Room Call Slip
                            </button>
                          )}
                          {onCreateArticleRequest && currentMember && (
                            <button
                              type="button"
                              onClick={() =>
                                void onCreateArticleRequest({
                                  bookId: book.id,
                                  chapterOrArticle: `Selected Chapter — ${book.title}`,
                                  pageRange: 'pp. 1-24',
                                  purpose: 'Fair-use academic scan-on-demand excerpt',
                                }).then(() =>
                                  setFeedback({
                                    tone: 'ok',
                                    text: 'Submitted Chapter / Article Scan-on-Demand request!',
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-950 hover:bg-indigo-100"
                            >
                              Request Chapter Scan
                            </button>
                          )}
                          {(() => {
                            const gate = evaluateCulturalAccessProtocol(
                              book.cultural_protocol ?? 'Open',
                              currentMember?.role ?? 'anon'
                            );
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  void probeIiifAuthorization(book.id, currentMember?.role ?? 'anon')
                                    .then((res) =>
                                      setFeedback({
                                        tone: res.status === 200 ? 'ok' : 'err',
                                        text: `${res.protocol}: HTTP ${res.status} — ${res.note}`,
                                      })
                                    )
                                    .catch(() =>
                                      setFeedback({
                                        tone: gate.permitted ? 'ok' : 'err',
                                        text: `Mukurtu Protocol: ${gate.label}`,
                                      })
                                    )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[10px] font-semibold text-stone-800 hover:bg-stone-50"
                              >
                                IIIF Auth Probe ({book.cultural_protocol ?? 'Open'})
                              </button>
                            );
                          })()}
                          {onIssueItemRecall && activeBookLoanId && currentMember && (
                            <button
                              type="button"
                              onClick={() =>
                                void onIssueItemRecall(
                                  activeBookLoanId,
                                  `High-demand recall requested by ${currentMember.full_name}`
                                ).then(() =>
                                  setFeedback({
                                    tone: 'ok',
                                    text: 'Issued priority Item Recall (RETURN_RECALLED_ITEM)!',
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-900 hover:bg-rose-100"
                            >
                              Recall Active Loan
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Patron-Driven Acquisition (PDA/DDA) Candidate Card (#33) */}
              {book.pda_model === 'PDA_Unowned' && onRecordPdaPreview && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
                  <span>
                    <strong>Patron-Driven Acquisition (PDA):</strong> {book.pda_preview_count ?? 0} of{' '}
                    {book.pda_threshold ?? 3} previews logged before automatic acquisition order.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!currentMember) {
                        onOpenAuth();
                        return;
                      }
                      void handleAction(async () => {
                        const res = await onRecordPdaPreview(book.id);
                        setFeedback({
                          tone: 'ok',
                          text: res.autoPoTriggered
                            ? `Threshold (${res.pdaThreshold}) reached! Purchase Order automatically staged.`
                            : `Preview recorded (${res.pdaPreviewCount}/${res.pdaThreshold} toward automatic purchase).`,
                        });
                      }, 'PDA demand recorded!');
                    }}
                    className="rounded-lg bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                  >
                    Preview &amp; Vote to Acquire
                  </button>
                </div>
              )}

              {/* Real-Time Circulation Status & Patron Action */}
              <div className="rounded-xl border border-stone-200 bg-[#faf8f5] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {item.availableCopies > 0 ? (
                        <StatusBadge tone="emerald">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.availableCopies} of {item.totalCopies} Available
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="amber">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          0 of {item.totalCopies} Available ({item.waitlistCount} waiting)
                        </StatusBadge>
                      )}
                    </div>
                    {item.availableCopies === 0 && item.nextAvailableDate && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-stone-700">
                        <CalendarClock className="h-3.5 w-3.5 text-amber-800" aria-hidden="true" />
                        Estimated next available date:{' '}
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
                      Sign In to Borrow or Join Waitlist
                    </button>
                  ) : hasActiveLoan ? (
                    <StatusBadge tone="sky">Currently Borrowed by You</StatusBadge>
                  ) : hasPendingRequest ? (
                    <StatusBadge tone="amber">Borrow Request Pending Approval</StatusBadge>
                  ) : hasActiveHold ? (
                    <StatusBadge tone="amber">Waitlist Hold Active</StatusBadge>
                  ) : book.in_library_use_only ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="sky">
                        In Library Use Only ({book.in_house_use_count ?? 0} desk scan(s))
                      </StatusBadge>
                      {onRecordInHouseUse && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAction(
                              async () => {
                                await onRecordInHouseUse(book.id);
                              },
                              'Recorded in-house reading room desk use!'
                            )
                          }
                          className="rounded-lg bg-sky-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                        >
                          Log In-House Desk Use
                        </button>
                      )}
                    </div>
                  ) : item.availableCopies > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional pickup note..."
                        aria-label="Optional borrow request note"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || book.is_archived}
                        onClick={() =>
                          handleAction(
                            () => onSubmitBorrowRequest(book.id, notes),
                            'Borrow request submitted for librarian approval!'
                          )
                        }
                        className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Request to Borrow
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        aria-label="Optional patron hold expiration date"
                        title="Optional Evergreen-style Hold Cancellation Date"
                        value={holdExpiresDraft}
                        onChange={(e) => setHoldExpiresDraft(e.target.value)}
                        className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
                      />
                      <button
                        type="button"
                        disabled={busy || book.is_archived || item.checkedOutCopies + item.reservedCopies === 0}
                        onClick={() =>
                          handleAction(
                            () => onPlaceHold(book.id, holdExpiresDraft || null),
                            'Added to the FIFO reservation waitlist!'
                          )
                        }
                        className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        Join Waitlist Queue
                      </button>
                      {onPlaceGroupHold && book.work_group_id && workSiblings.length > 0 && (
                        <button
                          type="button"
                          disabled={busy || book.is_archived}
                          onClick={() =>
                            handleAction(
                              async () => {
                                await onPlaceGroupHold(
                                  book.work_group_id!,
                                  [book.id, ...workSiblings.map((s) => s.book.id)]
                                );
                              },
                              'Joined Koha Title-Group Hold (first available edition)!'
                            )
                          }
                          className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-950 hover:bg-indigo-100 disabled:opacity-50"
                        >
                          Group Hold ({workSiblings.length + 1} editions)
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {currentMember &&
                  (() => {
                    const prev = detectPreviousCheckout(currentMember.id, book.id, allLoans);
                    if (!prev.previouslyBorrowed) return null;
                    return (
                      <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-medium text-sky-900">
                        CheckPrevCheckout: You previously borrowed this title {prev.timesBorrowed} time(s) (last returned {prev.lastReturnedAt ?? 'recently'}).
                      </p>
                    );
                  })()}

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

                {book.is_cdl_restricted && currentMember && (onAcquireCdlSeat || onReleaseCdlSeat) && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-indigo-950">
                      <Lock className="h-3.5 w-3.5 text-indigo-700" />
                      Controlled Digital Lending (1 owned copy : 1 concurrent reader seat)
                    </span>
                    {activeCdlLoan && onReleaseCdlSeat ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleAction(
                            () => onReleaseCdlSeat(book.id),
                            'CDL digital seat returned early!'
                          )
                        }
                        className="rounded-lg bg-indigo-900 px-3 py-1 font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                      >
                        Return Seat Early (expires {new Date(activeCdlLoan.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </button>
                    ) : onAcquireCdlSeat ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleAction(
                            () => onAcquireCdlSeat(book.id),
                            '2-hour Controlled Digital Lending seat checked out to you!'
                          )
                        }
                        className="rounded-lg bg-indigo-800 px-3 py-1 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Borrow Digital CDL Seat (2h)
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Copies Inventory Table */}
          <div className="mt-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <Layers className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Physical &amp; Digital Copies ({copies.length})
            </h3>
            {copies.length === 0 ? (
              <p className="mt-2 text-xs text-stone-600">No physical copies cataloged yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-xl border border-stone-200">
                <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                  <thead className="bg-stone-50 font-semibold text-stone-700">
                    <tr>
                      <th className="px-3 py-2">Copy Code</th>
                      <th className="px-3 py-2">Barcode</th>
                      <th className="px-3 py-2">Branch</th>
                      <th className="px-3 py-2">Shelf Location</th>
                      <th className="px-3 py-2">Condition</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 bg-white">
                    {copies.map((copy) => (
                      <tr key={copy.id}>
                        <td className="px-3 py-2 font-mono font-medium text-stone-900">
                          {copy.copy_code}
                        </td>
                        <td className="px-3 py-2 font-mono text-stone-700">{copy.barcode}</td>
                        <td className="px-3 py-2 text-stone-700">
                          {copy.branch ?? 'Main Granthalaya'}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setMapLocation(copy.shelf_location)}
                            className="inline-flex items-center gap-1 text-left font-medium text-emerald-800 hover:underline"
                          >
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {copy.shelf_location}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-stone-700">{copy.condition}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <StatusBadge tone={copyStatusTone(copy.status)}>
                              {copy.status}
                            </StatusBadge>
                            {copy.is_floating && (
                              <StatusBadge tone="sky">Floating</StatusBadge>
                            )}
                            {copy.transit_status === 'InTransit' && (
                              <StatusBadge tone="amber">
                                Transit {copy.transit_slip_code ?? ''}
                              </StatusBadge>
                            )}
                            {copy.item_kind === 'SeedPacket' && (
                              <StatusBadge tone="emerald">
                                Seed Packet {copy.seed_variety ? `(${copy.seed_variety.split(' ')[0]})` : ''}
                              </StatusBadge>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Patron Ratings & Reviews */}
          <div className="mt-6 border-t border-stone-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
                Patron Reviews ({bookReviews.length})
                {item.averageRating !== null && (
                  <span className="text-xs font-normal text-stone-600">
                    · Average {item.averageRating} / 5
                  </span>
                )}
              </h3>
            </div>

            {currentMember && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAction(
                    () =>
                      onSaveReview(book.id, reviewRating, reviewText, {
                        moodTags: reviewMoodInput
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                        pace: reviewPace || null,
                        contentWarning: reviewWarningInput.trim(),
                      }),
                    ownReview ? 'Review updated!' : 'Review published!'
                  );
                }}
                className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-stone-800">
                    {ownReview ? 'Update Your Review' : 'Rate & Review This Title'}
                  </span>
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`${star} star${star === 1 ? '' : 's'}`}
                        className="rounded p-0.5 hover:scale-110 transition"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= reviewRating
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Share thoughts about this book for fellow readers..."
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={reviewMoodInput}
                    onChange={(e) => setReviewMoodInput(e.target.value)}
                    placeholder="Mood tags (e.g. Inspiring, Reflective)"
                    aria-label="Review mood tags"
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <select
                    value={reviewPace}
                    onChange={(e) =>
                      setReviewPace(e.target.value as 'Slow' | 'Medium' | 'Fast' | '')
                    }
                    aria-label="Review reading pace"
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                  >
                    <option value="">Pace (optional)</option>
                    <option value="Slow">Slow pace</option>
                    <option value="Medium">Medium pace</option>
                    <option value="Fast">Fast pace</option>
                  </select>
                  <input
                    type="text"
                    value={reviewWarningInput}
                    onChange={(e) => setReviewWarningInput(e.target.value)}
                    placeholder="Content note (optional)"
                    aria-label="Review content warning"
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {ownReview ? 'Update Review' : 'Post Review'}
                  </button>
                </div>
              </form>
            )}

            {bookReviews.length === 0 ? (
              <p className="mt-3 text-xs text-stone-500">
                No patron reviews yet. {currentMember ? 'Be the first to review!' : 'Sign in to leave a review.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {bookReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-stone-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900">{rev.reviewer_name}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600">
                          {Array.from({ length: rev.rating }).map((_, idx) => (
                            <Star key={idx} className="h-3 w-3 fill-amber-500 text-amber-500" />
                          ))}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-stone-500">
                          {rev.created_at.slice(0, 10)}
                        </span>
                        {(currentMember?.id === rev.member_id || isStaff) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAction(
                                () => onDeleteReview(rev.id),
                                'Review removed.'
                              )
                            }
                            aria-label="Delete review"
                            className="rounded p-1 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {rev.review_text && (
                      <p className="mt-1.5 leading-relaxed text-stone-700">{rev.review_text}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Related Titles */}
          {relatedTitles.length > 0 && (
            <div className="mt-6 border-t border-stone-200 pt-5">
              <h3 className="text-sm font-semibold text-stone-900">Related Titles</h3>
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
                      {rel.availableCopies}/{rel.totalCopies} available
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {readerOpen && (
        <DigitalReaderModal
          book={book}
          member={currentMember}
          existingNote={patronNote}
          webAnnotations={webAnnotations}
          onSaveWebAnnotation={onSaveWebAnnotation}
          onSaveNote={async (input) => {
            if (!onSavePatronNote) return;
            await onSavePatronNote(input);
          }}
          onOpenAuth={() => {
            setReaderOpen(false);
            onOpenAuth();
          }}
          onClose={() => setReaderOpen(false)}
        />
      )}

      {mapLocation !== null && (
        <ShelfMapModal
          bookTitle={book.title}
          copies={copies}
          initialLocation={mapLocation}
          onClose={() => setMapLocation(null)}
        />
      )}
    </div>
  );
}
