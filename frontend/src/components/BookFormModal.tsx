import { useEffect, useState } from 'react';
import { BookPlus, ImageUp, Loader2, Search, X } from 'lucide-react';
import {
  BookFormatSchema,
  BookSchema,
  type Book,
  type BookFormat,
} from '../schemas/index.ts';
import { generateUuid } from '../domain/dateUtils.ts';
import { lookupBookByIsbn } from '../services/isbnLookup.ts';
import { uploadBookCover } from '../services/coverUpload.ts';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';

interface BookFormModalProps {
  isOpen: boolean;
  initialBook: Book | null;
  useSupabaseStorage: boolean;
  onClose: () => void;
  onSave: (book: Omit<Book, 'created_at' | 'updated_at'> & { id?: string }) => Promise<void>;
}

const FORMATS: BookFormat[] = ['Hardcover', 'Paperback', 'Ebook', 'Audiobook', 'Reference'];

export function BookFormModal({
  isOpen,
  initialBook,
  useSupabaseStorage,
  onClose,
  onSave,
}: BookFormModalProps) {
  const [isbnQuery, setIsbnQuery] = useState('');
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
  const [synopsis, setSynopsis] = useState('');
  const [isArchived, setIsArchived] = useState(false);

  const [lookupBusy, setLookupBusy] = useState(false);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setUploadStats(null);
    if (initialBook) {
      setIsbnQuery(initialBook.isbn_13 || initialBook.isbn_10);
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
      setSynopsis(initialBook.synopsis);
      setIsArchived(initialBook.is_archived);
    } else {
      setIsbnQuery('');
      setTitle('');
      setAuthorsText('');
      setPublisher('');
      setPubYear(String(new Date().getFullYear()));
      setEdition('');
      setGenresText('General');
      setTagsText('');
      setLanguage('English');
      setFormat('Paperback');
      setCallNumber('');
      setIsbn13('');
      setIsbn10('');
      setReplacementCost('');
      setCoverUrl('');
      setSynopsis('');
      setIsArchived(false);
    }
  }, [isOpen, initialBook]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleIsbnAutoFill = async () => {
    setLookupBusy(true);
    setError(null);
    try {
      const meta = await lookupBookByIsbn(isbnQuery || isbn13 || isbn10);
      setTitle(meta.title);
      setAuthorsText(meta.authors.join(', '));
      setPublisher(meta.publisher);
      setPubYear(String(meta.pub_year));
      setGenresText(meta.genres.join(', '));
      setIsbn13(meta.isbn_13);
      setIsbn10(meta.isbn_10);
      if (meta.cover_url) setCoverUrl(meta.cover_url);
      if (meta.synopsis) setSynopsis(meta.synopsis);
      if (!callNumber.trim()) {
        const last = meta.authors[0]?.split(/\s+/).pop()?.slice(0, 3).toUpperCase() ?? 'GEN';
        setCallNumber(`000 ${last}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ISBN lookup failed.');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const authors = authorsText.split(',').map((s) => s.trim()).filter(Boolean);
    const genres = genresText.split(',').map((s) => s.trim()).filter(Boolean);
    const tags = tagsText.split(',').map((s) => s.trim()).filter(Boolean);
    const id = initialBook?.id ?? generateUuid();

    const parsedFormat = BookFormatSchema.parse(format);
    const resolvedCover =
      coverUrl.trim() ||
      makeFallbackCoverDataUrl(
        title.trim() || 'Untitled',
        authors[0] || 'Author',
        genres[0] || 'General',
        callNumber.trim() || '000'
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
      call_number: callNumber.trim(),
      replacement_cost: replacementCost.trim() ? Number(replacementCost) : null,
      is_archived: isArchived,
      created_at: initialBook?.created_at ?? new Date().toISOString(),
    };

    const validation = BookSchema.safeParse(candidate);
    if (!validation.success) {
      setError(validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }

    setSaving(true);
    try {
      await onSave(validation.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save book.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-form-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <BookPlus className="h-5 w-5 text-emerald-800" aria-hidden="true" />
            <h2 id="book-form-title" className="text-lg font-semibold text-stone-900">
              {initialBook ? 'Pustak Vivaran Sampadan' : 'Nayi Pustak Jodein'}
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

        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3">
          <label htmlFor="isbn-lookup" className="block text-xs font-semibold text-stone-700">
            ISBN Auto-Fill (Open Library API)
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="isbn-lookup"
              type="text"
              value={isbnQuery}
              onChange={(e) => setIsbnQuery(e.target.value)}
              placeholder="Enter 10 or 13 digit ISBN (e.g. 9780134685991)"
              className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-mono"
            />
            <button
              type="button"
              onClick={handleIsbnAutoFill}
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
        </div>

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
            <label htmlFor="book-call" className="block text-xs font-medium text-stone-700">
              Call Number *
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
                Replacement ($)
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

          <div className="sm:col-span-2">
            <label htmlFor="book-synopsis" className="block text-xs font-medium text-stone-700">
              Synopsis
            </label>
            <textarea
              id="book-synopsis"
              rows={3}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          {initialBook && (
            <label className="sm:col-span-2 flex items-center gap-2 text-sm text-stone-800">
              <input
                type="checkbox"
                checked={isArchived}
                onChange={(e) => setIsArchived(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-emerald-800"
              />
              Soft-archive this title (hides from default catalog search while preserving loan history)
            </label>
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
              {saving ? 'Surakshit ho raha...' : initialBook ? 'Pustak Update Karein' : 'Pustak Jodein'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
