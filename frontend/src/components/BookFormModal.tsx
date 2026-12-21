import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookPlus,
  FileUp,
  ImageUp,
  Layers,
  Loader2,
  QrCode,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BookFormatSchema,
  BookSchema,
  type Book,
  type BookFormat,
  type CopyCondition,
} from '../schemas/index.ts';
import { generateUuid } from '../domain/dateUtils.ts';
import {
  lookupBookByIsbn,
  normalizeIsbn,
  searchExternalBooks,
  suggestCallNumber,
  type IsbnLookupResult,
} from '../services/isbnLookup.ts';
import { uploadBookCover, uploadDigitalBookFile } from '../services/coverUpload.ts';
import { searchLibraryOfCongressSru } from '../services/scholarlyEnrichment.ts';
import { parseMarcXmlRecords } from '../services/bibliographicFormats.ts';
import {
  extractStructuredMetadataFromText,
  type MoleExtractedBookMetadata,
} from '../domain/phase9Governance.ts';
import {
  KOHA_FAST_ADD_TEMPLATES,
  enrichModernMarcRecord,
} from '../domain/index.ts';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';
import type { InitialCopiesSpec } from '../services/libraryService.ts';

const BarcodeScannerModal = lazy(() =>
  import('./BarcodeScannerModal.tsx').then((m) => ({
    default: m.BarcodeScannerModal,
  }))
);

export interface BookFormPrefill {
  title?: string;
  authors?: string[];
  isbn_13?: string;
  isbn_10?: string;
  synopsis?: string;
}

interface BookFormModalProps {
  isOpen: boolean;
  initialBook: Book | null;
  initialPrefill?: BookFormPrefill | null;
  existingBooks?: Book[];
  useSupabaseStorage: boolean;
  onClose: () => void;
  onSave: (
    book: Omit<Book, 'created_at' | 'updated_at'> & { id?: string },
    initialCopies?: InitialCopiesSpec
  ) => Promise<void>;
}

const FORMATS: BookFormat[] = ['Hardcover', 'Paperback', 'Ebook', 'Audiobook', 'Reference'];

export function BookFormModal({
  isOpen,
  initialBook,
  initialPrefill,
  existingBooks = [],
  useSupabaseStorage,
  onClose,
  onSave,
}: BookFormModalProps) {
  const [lookupMode, setLookupMode] = useState<'isbn' | 'keyword'>('isbn');
  const [isbnQuery, setIsbnQuery] = useState('');
  const [keywordQuery, setKeywordQuery] = useState('');
  const [searchCandidates, setSearchCandidates] = useState<IsbnLookupResult[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [authorsText, setAuthorsText] = useState('');
  const [publisher, setPublisher] = useState('');
  const [pubYear, setPubYear] = useState(String(new Date().getFullYear()));
  const [edition, setEdition] = useState('');
  const [genresText, setGenresText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [language, setLanguage] = useState('English');
  const [format, setFormat] = useState<BookFormat>('Paperback');
  const [callNumber, setCallNumber] = useState('');
  const [isbn13, setIsbn13] = useState('');
  const [isbn10, setIsbn10] = useState('');
  const [replacementCost, setReplacementCost] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [digitalUrl, setDigitalUrl] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [isArchived, setIsArchived] = useState(false);
  const [moodTagsText, setMoodTagsText] = useState('');
  const [pace, setPace] = useState<'Slow' | 'Medium' | 'Fast' | ''>('');
  const [examTracksText, setExamTracksText] = useState('');
  const [doi, setDoi] = useState('');
  const [iiifManifestUrl, setIiifManifestUrl] = useState('');
  const [workGroupId, setWorkGroupId] = useState('');
  const [culturalProtocol, setCulturalProtocol] = useState<'Open' | 'CommunityOnly' | 'ElderApprovalRequired' | 'SeasonalRestriction'>('Open');
  const [isCdlRestricted, setIsCdlRestricted] = useState(false);
  const [shelvingHoldPolicy, setShelvingHoldPolicy] = useState<'Allow' | 'ReferenceBlocked' | 'StaffOnly'>('Allow');
  const [hardDueDate, setHardDueDate] = useState('');
  const [bookplateDonor, setBookplateDonor] = useState('');
  const [bookplateEndowment, setBookplateEndowment] = useState('');
  const [openAireGrantId, setOpenAireGrantId] = useState('');
  const [isChallenged, setIsChallenged] = useState(false);
  const [challengeContext, setChallengeContext] = useState('');
  const [inLibraryUseOnly, setInLibraryUseOnly] = useState(false);
  const [audioDurationMinutes, setAudioDurationMinutes] = useState('');
  const [isbdmStatement, setIsbdmStatement] = useState('');
  const [fastAddProfile, setFastAddProfile] = useState('');
  const [marcXmlDraft, setMarcXmlDraft] = useState('');

  // Initial physical copy stock (only when creating a new title)
  const [initialCopyCount, setInitialCopyCount] = useState(1);
  const [initialShelfLocation, setInitialShelfLocation] = useState('Floor 1 · General · A1');
  const [initialBranch, setInitialBranch] = useState('Main Granthalaya');
  const [initialCondition, setInitialCondition] = useState<CopyCondition>('New');

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupSourceNote, setLookupSourceNote] = useState<string | null>(null);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [ebookUploadNote, setEbookUploadNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moleOpen, setMoleOpen] = useState(false);
  const [moleInput, setMoleInput] = useState('');
  const [molePreview, setMolePreview] = useState<MoleExtractedBookMetadata | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setUploadStats(null);
    setEbookUploadNote(null);
    setLookupSourceNote(null);
    setSearchCandidates([]);
    setScannerOpen(false);
    if (initialBook) {
      setIsbnQuery(initialBook.isbn_13 || initialBook.isbn_10);
      setKeywordQuery('');
      setTitle(initialBook.title);
      setAuthorsText(initialBook.authors.join(', '));
      setPublisher(initialBook.publisher);
      setPubYear(String(initialBook.pub_year));
      setEdition(initialBook.edition);
      setGenresText(initialBook.genres.join(', '));
      setTagsText(initialBook.tags.join(', '));
      setLanguage(initialBook.language);
      setFormat(initialBook.format);
      setCallNumber(initialBook.call_number);
      setIsbn13(initialBook.isbn_13);
      setIsbn10(initialBook.isbn_10);
      setReplacementCost(
        initialBook.replacement_cost !== null && initialBook.replacement_cost !== undefined
          ? String(initialBook.replacement_cost)
          : ''
      );
      setCoverUrl(initialBook.cover_url);
      setDigitalUrl(initialBook.digital_url ?? '');
      setSynopsis(initialBook.synopsis);
      setIsArchived(initialBook.is_archived);
      setMoodTagsText((initialBook.mood_tags ?? []).join(', '));
      setPace(initialBook.pace ?? '');
      setExamTracksText((initialBook.exam_tracks ?? []).join(', '));
      setDoi(initialBook.doi ?? '');
      setIiifManifestUrl(initialBook.iiif_manifest_url ?? '');
      setWorkGroupId(initialBook.work_group_id ?? '');
      setCulturalProtocol(initialBook.cultural_protocol ?? 'Open');
      setIsCdlRestricted(Boolean(initialBook.is_cdl_restricted));
      setShelvingHoldPolicy(initialBook.shelving_hold_policy ?? 'Allow');
      setHardDueDate(initialBook.hard_due_date ?? '');
      setBookplateDonor(initialBook.bookplate_donor ?? '');
      setBookplateEndowment(initialBook.bookplate_endowment ?? '');
      setOpenAireGrantId(initialBook.openaire_grant_id ?? '');
      setIsChallenged(Boolean(initialBook.is_challenged));
      setChallengeContext(initialBook.challenge_context ?? '');
      setInLibraryUseOnly(Boolean(initialBook.in_library_use_only));
      setAudioDurationMinutes(
        initialBook.audio_duration_minutes ? String(initialBook.audio_duration_minutes) : ''
      );
      setIsbdmStatement(initialBook.isbdm_statement ?? '');
      setFastAddProfile(initialBook.fast_add_profile ?? '');
      setInitialCopyCount(0);
    } else {
      setIsbnQuery(initialPrefill?.isbn_13 ?? initialPrefill?.isbn_10 ?? '');
      setKeywordQuery(initialPrefill?.title ?? '');
      setTitle(initialPrefill?.title ?? '');
      setAuthorsText(initialPrefill?.authors?.join(', ') ?? '');
      setPublisher('');
      setPubYear(String(new Date().getFullYear()));
      setEdition('');
      setGenresText('General');
      setTagsText('');
      setLanguage('English');
      setFormat('Paperback');
      setCallNumber(
        initialPrefill?.authors?.length
          ? suggestCallNumber(['General'], initialPrefill.authors)
          : ''
      );
      setIsbn13(initialPrefill?.isbn_13 ?? '');
      setIsbn10(initialPrefill?.isbn_10 ?? '');
      setReplacementCost('');
      setCoverUrl('');
      setDigitalUrl('');
      setSynopsis(initialPrefill?.synopsis ?? '');
      setIsArchived(false);
      setMoodTagsText('');
      setPace('');
      setExamTracksText('');
      setDoi('');
      setIiifManifestUrl('');
      setWorkGroupId('');
      setCulturalProtocol('Open');
      setIsCdlRestricted(false);
      setShelvingHoldPolicy('Allow');
      setHardDueDate('');
      setBookplateDonor('');
      setBookplateEndowment('');
      setOpenAireGrantId('');
      setIsChallenged(false);
      setChallengeContext('');
      setInLibraryUseOnly(false);
      setAudioDurationMinutes('');
      setIsbdmStatement('');
      setFastAddProfile('');
      setInitialCopyCount(1);
      setInitialShelfLocation('Floor 1 · General · A1');
      setInitialBranch('Main Granthalaya');
      setInitialCondition('New');
    }
  }, [isOpen, initialBook, initialPrefill]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !scannerOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, scannerOpen]);

  const duplicateBook = useMemo(() => {
    const clean13 = normalizeIsbn(isbn13);
    const clean10 = normalizeIsbn(isbn10);
    if (!clean13 && !clean10) return null;
    return (
      existingBooks.find(
        (b) =>
          b.id !== initialBook?.id &&
          ((clean13 && b.isbn_13 === clean13) || (clean10 && b.isbn_10 === clean10))
      ) ?? null
    );
  }, [existingBooks, initialBook?.id, isbn13, isbn10]);

  if (!isOpen) return null;

  const applyLookupMeta = (meta: IsbnLookupResult) => {
    setTitle(meta.title);
    setAuthorsText(meta.authors.join(', '));
    setPublisher(meta.publisher);
    setPubYear(String(meta.pub_year));
    setGenresText(meta.genres.join(', '));
    if (meta.isbn_13) setIsbn13(meta.isbn_13);
    if (meta.isbn_10) setIsbn10(meta.isbn_10);
    if (meta.cover_url) setCoverUrl(meta.cover_url);
    if (meta.synopsis) setSynopsis(meta.synopsis);
    if (!callNumber.trim()) {
      setCallNumber(suggestCallNumber(meta.genres, meta.authors));
    }
    setLookupSourceNote(`Auto-filled from ${meta.source}`);
    setSearchCandidates([]);
  };

  const handleIsbnAutoFill = async (overrideCode?: string) => {
    setLookupBusy(true);
    setError(null);
    setLookupSourceNote(null);
    try {
      const meta = await lookupBookByIsbn(overrideCode ?? (isbnQuery || isbn13 || isbn10));
      applyLookupMeta(meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ISBN lookup failed.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleKeywordSearch = async () => {
    setLookupBusy(true);
    setError(null);
    setLookupSourceNote(null);
    try {
      const results = await searchExternalBooks(keywordQuery);
      setSearchCandidates(results);
      if (results.length === 0) {
        setError('No matching titles found in Open Library or Google Books.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'External catalog search failed.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadStats('Compressing cover...');
    try {
      const bookId = initialBook?.id ?? generateUuid();
      const res = await uploadBookCover(file, bookId, useSupabaseStorage);
      setCoverUrl(res.url);
      setUploadStats(
        `Compressed ${(res.originalBytes / 1024).toFixed(1)} KB → ${(res.compressedBytes / 1024).toFixed(1)} KB (≤ 150 KB)`
      );
    } catch (err) {
      setUploadStats(null);
      setError(err instanceof Error ? err.message : 'Cover upload failed.');
    }
  };

  const handleDigitalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setEbookUploadNote('Uploading digital edition...');
    try {
      const bookId = initialBook?.id ?? generateUuid();
      const res = await uploadDigitalBookFile(file, bookId, useSupabaseStorage);
      setDigitalUrl(res.url);
      setEbookUploadNote(`Attached (${(res.bytes / 1024).toFixed(1)} KB)`);
    } catch (err) {
      setEbookUploadNote(null);
      setError(err instanceof Error ? err.message : 'Digital book upload failed.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const authors = authorsText.split(',').map((s) => s.trim()).filter(Boolean);
    const genres = genresText.split(',').map((s) => s.trim()).filter(Boolean);
    const tags = tagsText.split(',').map((s) => s.trim()).filter(Boolean);
    const id = initialBook?.id ?? generateUuid();

    const parsedFormat = BookFormatSchema.parse(format);
    const resolvedCall =
      callNumber.trim() || suggestCallNumber(genres.length ? genres : ['General'], authors);
    const resolvedCover =
      coverUrl.trim() ||
      makeFallbackCoverDataUrl(
        title.trim() || 'Untitled',
        authors[0] || 'Author',
        genres[0] || 'General',
        resolvedCall
      );

    const candidate = {
      id,
      isbn_13: isbn13.replace(/[^0-9]/g, ''),
      isbn_10: isbn10.replace(/[^0-9X]/gi, ''),
      title: title.trim(),
      authors,
      publisher: publisher.trim(),
      pub_year: Number(pubYear),
      edition: edition.trim(),
      genres,
      tags,
      language: language.trim() || 'English',
      format: parsedFormat,
      synopsis: synopsis.trim(),
      cover_url: resolvedCover,
      digital_url: digitalUrl.trim(),
      call_number: resolvedCall,
      replacement_cost: replacementCost.trim() ? Number(replacementCost) : null,
      is_archived: isArchived,
      mood_tags: moodTagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      pace: pace || null,
      exam_tracks: examTracksText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      doi: doi.trim() || null,
      iiif_manifest_url: iiifManifestUrl.trim() || null,
      work_group_id: workGroupId.trim() || null,
      cultural_protocol: culturalProtocol,
      is_cdl_restricted: isCdlRestricted,
      shelving_hold_policy: shelvingHoldPolicy,
      hard_due_date: hardDueDate.trim() || null,
      bookplate_donor: bookplateDonor.trim(),
      bookplate_endowment: bookplateEndowment.trim(),
      openaire_grant_id: openAireGrantId.trim(),
      is_challenged: isChallenged,
      challenge_context: challengeContext.trim(),
      in_library_use_only: inLibraryUseOnly,
      audio_duration_minutes: audioDurationMinutes.trim() ? Number(audioDurationMinutes) : null,
      isbdm_statement: isbdmStatement.trim(),
      fast_add_profile: fastAddProfile.trim(),
      created_at: initialBook?.created_at ?? new Date().toISOString(),
    };

    const validation = BookSchema.safeParse(candidate);
    if (!validation.success) {
      setError(validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }

    setSaving(true);
    try {
      const copiesSpec: InitialCopiesSpec | undefined =
        !initialBook && initialCopyCount > 0
          ? {
              count: initialCopyCount,
              shelfLocation: initialShelfLocation.trim() || 'Floor 1 · General · A1',
              branch: initialBranch,
              condition: initialCondition,
            }
          : undefined;
      await onSave(validation.data, copiesSpec);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save book.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-form-title"
    >
      <div className="animate-modal-in max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <BookPlus className="h-5 w-5 text-emerald-800" aria-hidden="true" />
            <h2 id="book-form-title" className="text-lg font-semibold text-stone-900">
              {initialBook ? 'Edit Catalog Title' : 'Add New Book to Catalog'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close book form"
            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Phase 11 & 13: Koha Bug 32773 Multi-Template Fast-Add Frameworks */}
        {!initialBook && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-[11px]">
            <span className="font-bold text-emerald-950">Koha Fast-Add Frameworks:</span>
            {KOHA_FAST_ADD_TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() => {
                  setFormat(tpl.format);
                  setGenresText(tpl.genres.join(', '));
                  setShelvingHoldPolicy(tpl.shelvingHoldPolicy);
                  setInLibraryUseOnly(tpl.inLibraryUseOnly);
                  setFastAddProfile(tpl.key);
                  setIsbdmStatement(`${tpl.isbdmPrefix} (${tpl.defaultCallPrefix})`);
                  if (!callNumber.trim()) setCallNumber(tpl.defaultCallPrefix);
                  setLookupSourceNote(`Applied ${tpl.label}`);
                }}
                className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                  fastAddProfile === tpl.key
                    ? 'border-emerald-700 bg-emerald-900 text-white'
                    : 'border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        )}

        {/* Dual-Source Metadata Lookup (ISBN / Scan Barcode / Title & Author Search) */}
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-lg bg-stone-200/70 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setLookupMode('isbn')}
                className={`rounded-md px-2.5 py-1 transition ${
                  lookupMode === 'isbn' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                ISBN & Barcode Scan
              </button>
              <button
                type="button"
                onClick={() => setLookupMode('keyword')}
                className={`rounded-md px-2.5 py-1 transition ${
                  lookupMode === 'keyword' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Search Title / Author
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
              <span>Open Library + Google Books + LOC SRU MARC</span>
              <button
                type="button"
                onClick={async () => {
                  const q = isbnQuery.trim() || keywordQuery.trim() || title.trim();
                  if (!q) return;
                  setLookupBusy(true);
                  setLookupSourceNote(null);
                  try {
                    const recs = await searchLibraryOfCongressSru(q, 1);
                    if (recs[0]) {
                      const rec = recs[0];
                      setTitle(rec.title);
                      setAuthorsText(rec.authors.join(', '));
                      if (rec.isbn_13) setIsbn13(rec.isbn_13);
                      if (rec.publisher) setPublisher(rec.publisher);
                      setPubYear(String(rec.pub_year));
                      if (rec.call_number) setCallNumber(rec.call_number);
                      if (rec.genres.length) setGenresText(rec.genres.join(', '));
                      if (rec.synopsis) setSynopsis(rec.synopsis);
                      setLookupSourceNote('Imported via Library of Congress HTTP SRU (MARCXML)!');
                    } else {
                      setLookupSourceNote('No LOC SRU MARCXML match found for query.');
                    }
                  } catch (err) {
                    setLookupSourceNote(
                      err instanceof Error ? err.message : 'LOC SRU lookup blocked/unavailable.'
                    );
                  } finally {
                    setLookupBusy(false);
                  }
                }}
                className="rounded border border-stone-300 bg-white px-2 py-0.5 font-semibold text-stone-700 hover:bg-stone-100"
              >
                Import LOC SRU
              </button>
              <button
                type="button"
                onClick={() => setMoleOpen((v) => !v)}
                className="rounded border border-indigo-300 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                AI Schema Extract (MOLE)
              </button>
              <label className="cursor-pointer rounded border border-stone-300 bg-white px-2 py-0.5 font-semibold text-stone-700 hover:bg-stone-100">
                Paste/Load MARCXML
                <input
                  type="file"
                  accept=".xml,.marcxml"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const xml = await file.text();
                    setMarcXmlDraft(xml);
                    const recs = parseMarcXmlRecords(xml);
                    if (recs[0]) {
                      const rec = recs[0];
                      setTitle(rec.title);
                      setAuthorsText(rec.authors.join(', '));
                      if (rec.isbn_13) setIsbn13(rec.isbn_13);
                      if (rec.publisher) setPublisher(rec.publisher);
                      setPubYear(String(rec.pub_year));
                      if (rec.call_number) setCallNumber(rec.call_number);
                      if (rec.genres.length) setGenresText(rec.genres.join(', '));
                      if (rec.synopsis) setSynopsis(rec.synopsis);
                      setLookupSourceNote(`Parsed MARCXML (${file.name}) cleanly.`);
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {lookupMode === 'isbn' ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                id="isbn-lookup"
                type="text"
                value={isbnQuery}
                onChange={(e) => setIsbnQuery(e.target.value)}
                placeholder="Enter 10 or 13 digit ISBN (e.g. 9780134685991)"
                aria-label="ISBN Auto-Fill"
                className="min-w-44 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
              >
                <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                Scan ISBN
              </button>
              <button
                type="button"
                onClick={() => handleIsbnAutoFill()}
                disabled={lookupBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {lookupBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Fetch Metadata
              </button>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={keywordQuery}
                  onChange={(e) => setKeywordQuery(e.target.value)}
                  placeholder="Search by book title or author (e.g. Godaan Premchand)"
                  aria-label="Search external books by title or author"
                  className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleKeywordSearch}
                  disabled={lookupBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {lookupBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Search
                </button>
              </div>
              {searchCandidates.length > 0 && (
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-stone-200 bg-white p-2">
                  {searchCandidates.map((cand, idx) => (
                    <button
                      key={`${cand.isbn_13 || cand.title}-${idx}`}
                      type="button"
                      onClick={() => applyLookupMeta(cand)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg p-2 text-left text-xs hover:bg-emerald-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-stone-900">{cand.title}</p>
                        <p className="truncate text-stone-600">
                          {cand.authors.join(', ')} · {cand.pub_year}
                          {cand.isbn_13 ? ` · ${cand.isbn_13}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-700">
                        {cand.source}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {moleOpen && (
            <div className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
              <p className="font-bold text-indigo-950">
                Bodleian (2026) &amp; KAUST MOLE Schema-Driven Metadata Extractor (Librarian Review Required)
              </p>
              <textarea
                rows={3}
                value={moleInput}
                onChange={(e) => setMoleInput(e.target.value)}
                placeholder="Paste publisher blurb, OCR title page, colophon, or BibTeX snippet..."
                className="w-full rounded-lg border border-indigo-200 bg-white p-2 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!moleInput.trim()) return;
                    setMolePreview(extractStructuredMetadataFromText(moleInput));
                  }}
                  className="rounded-lg bg-indigo-900 px-3 py-1.5 font-semibold text-white hover:bg-indigo-800"
                >
                  Extract &amp; Score Confidence
                </button>
                {molePreview && (
                  <button
                    type="button"
                    onClick={() => {
                      if (molePreview.title) setTitle(molePreview.title);
                      if (molePreview.authors.length > 0) setAuthorsText(molePreview.authors.join(', '));
                      if (molePreview.isbn_13) setIsbn13(molePreview.isbn_13);
                      if (molePreview.isbn_10) setIsbn10(molePreview.isbn_10);
                      if (molePreview.publisher) setPublisher(molePreview.publisher);
                      if (molePreview.pub_year) setPubYear(String(molePreview.pub_year));
                      if (molePreview.call_number) setCallNumber(molePreview.call_number);
                      if (molePreview.genres.length > 0) setGenresText(molePreview.genres.join(', '));
                      setLanguage(molePreview.language);
                      setFormat(molePreview.format_hint);
                      setLookupSourceNote('Applied MOLE schema extraction — please verify fields before saving.');
                    }}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-950 hover:bg-emerald-100"
                  >
                    Apply Verified Candidates
                  </button>
                )}
              </div>
              {molePreview && (
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {Object.entries(molePreview.confidence).map(([k, level]) => (
                    <span
                      key={k}
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        level === 'High'
                          ? 'bg-emerald-100 text-emerald-900'
                          : level === 'Medium'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-rose-100 text-rose-900'
                      }`}
                    >
                      {k}: {level}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {(title.trim() || genresText.trim()) && (
            <div className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 text-[11px] text-indigo-950">
              <span className="font-bold">Modern MARC $0/$1 &amp; Homosaurus/FAST URI Preview:</span>{' '}
              {(() => {
                const marc = enrichModernMarcRecord({
                  title: title.trim() || 'Catalog Title',
                  authors: authorsText.split(',').map((s) => s.trim()).filter(Boolean),
                  genres: genresText.split(',').map((s) => s.trim()).filter(Boolean),
                  synopsis,
                } as Book);
                return `${marc.fastHeadings.join(', ') || 'FAST Linked'} · ${marc.authorityUris[0] ?? 'https://id.loc.gov'}`;
              })()}
            </div>
          )}

          {lookupSourceNote && (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {lookupSourceNote}
            </p>
          )}
        </div>

        {duplicateBook && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <div>
              <strong>Possible Duplicate ISBN:</strong> "{duplicateBook.title}" ({duplicateBook.call_number}) is already in the catalog. Add extra physical copies under <em>Librarian Desk → Books &amp; Copies</em> instead of creating a duplicate title.
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="book-title" className="block text-xs font-medium text-stone-700">
              Title *
            </label>
            <input
              id="book-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="book-authors" className="block text-xs font-medium text-stone-700">
              Authors (comma-separated) *
            </label>
            <input
              id="book-authors"
              required
              value={authorsText}
              onChange={(e) => setAuthorsText(e.target.value)}
              placeholder="Joshua Bloch, Martin Kleppmann"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-isbn13" className="block text-xs font-medium text-stone-700">
              ISBN-13
            </label>
            <input
              id="book-isbn13"
              value={isbn13}
              onChange={(e) => setIsbn13(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="book-isbn10" className="block text-xs font-medium text-stone-700">
              ISBN-10
            </label>
            <input
              id="book-isbn10"
              value={isbn10}
              onChange={(e) => setIsbn10(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="book-call" className="flex items-center justify-between text-xs font-medium text-stone-700">
              <span>Call Number *</span>
              <button
                type="button"
                onClick={() => {
                  const genres = genresText.split(',').map((s) => s.trim()).filter(Boolean);
                  const authors = authorsText.split(',').map((s) => s.trim()).filter(Boolean);
                  setCallNumber(suggestCallNumber(genres, authors));
                }}
                className="text-[11px] font-semibold text-emerald-800 hover:underline"
              >
                Auto-suggest
              </button>
            </label>
            <input
              id="book-call"
              required
              value={callNumber}
              onChange={(e) => setCallNumber(e.target.value)}
              placeholder="005.133 BLO"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="book-year" className="block text-xs font-medium text-stone-700">
              Publication Year *
            </label>
            <input
              id="book-year"
              type="number"
              required
              min={1000}
              max={2100}
              value={pubYear}
              onChange={(e) => setPubYear(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-publisher" className="block text-xs font-medium text-stone-700">
              Publisher
            </label>
            <input
              id="book-publisher"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-edition" className="block text-xs font-medium text-stone-700">
              Edition
            </label>
            <input
              id="book-edition"
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-genres" className="block text-xs font-medium text-stone-700">
              Genres (comma-separated) *
            </label>
            <input
              id="book-genres"
              required
              value={genresText}
              onChange={(e) => setGenresText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-tags" className="block text-xs font-medium text-stone-700">
              Tags (comma-separated)
            </label>
            <input
              id="book-tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="book-language" className="block text-xs font-medium text-stone-700">
              Language *
            </label>
            <input
              id="book-language"
              required
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="book-format" className="block text-xs font-medium text-stone-700">
                Format
              </label>
              <select
                id="book-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as BookFormat)}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
              >
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="book-cost" className="block text-xs font-medium text-stone-700">
                Replacement Cost
              </label>
              <input
                id="book-cost"
                type="number"
                step="0.01"
                min="0"
                value={replacementCost}
                onChange={(e) => setReplacementCost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label htmlFor="book-cover-url" className="block text-xs font-medium text-stone-700">
              Cover Image URL or Upload (auto-compressed ≤ 150 KB WebP)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="book-cover-url"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="https://... or upload below"
                className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100">
                <ImageUp className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                Upload Cover
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="sr-only"
                />
              </label>
            </div>
            {uploadStats && (
              <p className="text-xs font-medium text-emerald-800">{uploadStats}</p>
            )}
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label htmlFor="book-digital-url" className="block text-xs font-medium text-stone-700">
              Digital Edition / Open-Access PDF or EPUB Link (optional)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="book-digital-url"
                value={digitalUrl}
                onChange={(e) => setDigitalUrl(e.target.value)}
                placeholder="https://... (or upload PDF/EPUB ≤ 5 MB)"
                className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100">
                <FileUp className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                Upload PDF / EPUB
                <input
                  type="file"
                  accept=".pdf,.epub,application/pdf,application/epub+zip"
                  onChange={handleDigitalUpload}
                  className="sr-only"
                />
              </label>
            </div>
            {ebookUploadNote && (
              <p className="text-xs font-medium text-emerald-800">{ebookUploadNote}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="book-synopsis" className="block text-xs font-medium text-stone-700">
              Synopsis {marcXmlDraft ? '· MARCXML Loaded' : ''}
            </label>
            <textarea
              id="book-synopsis"
              rows={3}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs sm:grid-cols-3">
            <div>
              <label className="block font-medium text-stone-700">Mood Tags (StoryGraph)</label>
              <input
                value={moodTagsText}
                onChange={(e) => setMoodTagsText(e.target.value)}
                placeholder="Inspiring, Analytical, Warm"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700">Pace &amp; Exam Tracks</label>
              <div className="mt-1 flex gap-1.5">
                <select
                  value={pace}
                  onChange={(e) => setPace(e.target.value as 'Slow' | 'Medium' | 'Fast' | '')}
                  className="rounded-lg border border-stone-300 bg-white px-2 py-1.5"
                >
                  <option value="">Pace</option>
                  <option value="Fast">Fast</option>
                  <option value="Medium">Medium</option>
                  <option value="Slow">Slow</option>
                </select>
                <input
                  value={examTracksText}
                  onChange={(e) => setExamTracksText(e.target.value)}
                  placeholder="UPSC, GATE CS"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-stone-700">FRBR Work ID / DOI / IIIF</label>
              <input
                value={doi}
                onChange={(e) => setDoi(e.target.value)}
                placeholder="DOI (optional)"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700">Work Group Slug (FRBR)</label>
              <input
                value={workGroupId}
                onChange={(e) => setWorkGroupId(e.target.value)}
                placeholder="e.g. work-godaan"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700">IIIF Manifest URL</label>
              <input
                value={iiifManifestUrl}
                onChange={(e) => setIiifManifestUrl(e.target.value)}
                placeholder="https://.../manifest.json"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-1 font-semibold text-indigo-900">
              <input
                type="checkbox"
                checked={isCdlRestricted}
                onChange={(e) => setIsCdlRestricted(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300"
              />
              Controlled Digital Lending (1:1 seat)
            </label>
          </div>

          {!initialBook && (
            <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                <Layers className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                Initial Stock Copies (Make Borrowable Immediately)
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="initial-copy-count" className="block text-[11px] font-medium text-stone-700">
                    Copies to Add (0–20)
                  </label>
                  <input
                    id="initial-copy-count"
                    type="number"
                    min={0}
                    max={20}
                    value={initialCopyCount}
                    onChange={(e) =>
                      setInitialCopyCount(Math.max(0, Math.min(20, Number(e.target.value) || 0)))
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="initial-branch" className="block text-[11px] font-medium text-stone-700">
                    Branch
                  </label>
                  <select
                    id="initial-branch"
                    value={initialBranch}
                    onChange={(e) => setInitialBranch(e.target.value)}
                    disabled={initialCopyCount === 0}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-50"
                  >
                    <option value="Main Granthalaya">Main Granthalaya</option>
                    <option value="STEM Annex">STEM Annex</option>
                    <option value="Digital Commons">Digital Commons</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="initial-shelf" className="block text-[11px] font-medium text-stone-700">
                    Shelf Location
                  </label>
                  <input
                    id="initial-shelf"
                    value={initialShelfLocation}
                    onChange={(e) => setInitialShelfLocation(e.target.value)}
                    disabled={initialCopyCount === 0}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-50"
                  />
                </div>
                <div>
                  <label htmlFor="initial-condition" className="block text-[11px] font-medium text-stone-700">
                    Condition
                  </label>
                  <select
                    id="initial-condition"
                    value={initialCondition}
                    onChange={(e) => setInitialCondition(e.target.value as CopyCondition)}
                    disabled={initialCopyCount === 0}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-50"
                  >
                    <option value="New">New</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Phase 11: Shelving-Location Hold Policy, Term Due Date, Donor Bookplate, OpenAIRE & Challenged Context */}
          <div className="sm:col-span-2 grid gap-2 sm:grid-cols-3 rounded-lg border border-sky-200 bg-sky-50/40 p-3 text-xs">
            <div>
              <label htmlFor="shelving-hold-policy" className="block font-semibold text-sky-950">
                Shelving-Location Hold Policy
              </label>
              <select
                id="shelving-hold-policy"
                value={shelvingHoldPolicy}
                onChange={(e) => setShelvingHoldPolicy(e.target.value as 'Allow' | 'ReferenceBlocked' | 'StaffOnly')}
                className="mt-1 w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5 text-xs"
              >
                <option value="Allow">Allow Patron Holds</option>
                <option value="ReferenceBlocked">Reference Blocked</option>
                <option value="StaffOnly">Staff Desk Mediation</option>
              </select>
            </div>
            <div>
              <label htmlFor="hard-due-date" className="block font-semibold text-sky-950">
                Hard Term-End Due Date
              </label>
              <input
                id="hard-due-date"
                type="date"
                value={hardDueDate}
                onChange={(e) => setHardDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="openaire-grant" className="block font-semibold text-sky-950">
                OpenAIRE Grant ID
              </label>
              <input
                id="openaire-grant"
                value={openAireGrantId}
                onChange={(e) => setOpenAireGrantId(e.target.value)}
                placeholder="e.g. DST-SERB-2026-884"
                className="mt-1 w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label htmlFor="bookplate-donor" className="block font-semibold text-sky-950">
                MARC 541 Donor Bookplate
              </label>
              <input
                id="bookplate-donor"
                value={bookplateDonor}
                onChange={(e) => setBookplateDonor(e.target.value)}
                placeholder="Donor name"
                className="mt-1 w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="bookplate-endowment" className="block font-semibold text-sky-950">
                Endowment Fund
              </label>
              <input
                id="bookplate-endowment"
                value={bookplateEndowment}
                onChange={(e) => setBookplateEndowment(e.target.value)}
                placeholder="e.g. Alumni Heritage Fund"
                className="mt-1 w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-col justify-end">
              <label className="inline-flex items-center gap-1.5 font-semibold text-sky-950">
                <input
                  type="checkbox"
                  checked={isChallenged}
                  onChange={(e) => setIsChallenged(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-sky-300"
                />
                Intellectual Freedom Context Badge
              </label>
              {isChallenged && (
                <input
                  value={challengeContext}
                  onChange={(e) => setChallengeContext(e.target.value)}
                  placeholder="Librarian historical context note..."
                  className="mt-1 w-full rounded border border-sky-300 bg-white px-2 py-1 text-[11px]"
                />
              )}
              <label className="mt-1.5 inline-flex items-center gap-1.5 font-semibold text-sky-950">
                <input
                  type="checkbox"
                  checked={inLibraryUseOnly}
                  onChange={(e) => setInLibraryUseOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-sky-300"
                />
                In Library Use Only (Non-Circulating Reading Room)
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={audioDurationMinutes}
                  onChange={(e) => setAudioDurationMinutes(e.target.value)}
                  placeholder="Audio Duration (mins)"
                  aria-label="Audio duration in minutes"
                  className="w-full rounded border border-sky-300 bg-white px-2 py-1 text-[11px]"
                />
                <input
                  value={isbdmStatement}
                  onChange={(e) => setIsbdmStatement(e.target.value)}
                  placeholder="IFLA ISBDM Statement"
                  aria-label="IFLA ISBDM Manifestation statement"
                  className="w-full rounded border border-sky-300 bg-white px-2 py-1 text-[11px]"
                />
              </div>
            </div>
          </div>

          {initialBook && (
            <div className="sm:col-span-2 grid gap-2 sm:grid-cols-2 items-center rounded-lg border border-amber-200 bg-amber-50/40 p-2.5 text-xs">
              <div>
                <label htmlFor="cultural-protocol" className="block font-semibold text-amber-950">
                  Mukurtu Cultural Protocol Gate
                </label>
                <select
                  id="cultural-protocol"
                  value={culturalProtocol}
                  onChange={(e) =>
                    setCulturalProtocol(
                      e.target.value as 'Open' | 'CommunityOnly' | 'ElderApprovalRequired' | 'SeasonalRestriction'
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="Open">Open Public Access</option>
                  <option value="CommunityOnly">Community Members Only (Signed-In)</option>
                  <option value="ElderApprovalRequired">Elder / Archivist Approval Required</option>
                  <option value="SeasonalRestriction">Seasonal Cultural Protocol</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-stone-800 pt-3">
                <input
                  type="checkbox"
                  checked={isArchived}
                  onChange={(e) => setIsArchived(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 text-emerald-800"
                />
                Soft-archive this title (hides from default catalog search while preserving loan history)
              </label>
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-900 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : initialBook
                  ? 'Update Title'
                  : initialCopyCount > 0
                    ? `Create Title + ${initialCopyCount} ${initialCopyCount === 1 ? 'Copy' : 'Copies'}`
                    : 'Create Title'}
            </button>
          </div>
        </form>
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            isOpen={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onScan={(scanned) => {
              const cleaned = normalizeIsbn(scanned);
              setIsbnQuery(cleaned || scanned);
              if (cleaned.length === 10 || cleaned.length === 13) {
                void handleIsbnAutoFill(cleaned);
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
