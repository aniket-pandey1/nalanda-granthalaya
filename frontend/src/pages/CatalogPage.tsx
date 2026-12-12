import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_CATALOG_FILTERS,
  type CatalogFilterState,
  type EnrichedBook,
} from '../domain/catalogQuery.ts';
import type { BookFormat, Member } from '../schemas/index.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';

interface CatalogPageProps {
  items: EnrichedBook[];
  totalCatalogCount: number;
  searchDurationMs: number;
  filters: CatalogFilterState;
  facetOptions: {
    genres: string[];
    languages: string[];
    formats: BookFormat[];
    yearBounds: { min: number; max: number };
  };
  currentMember: Member | null;
  bookmarkedBookIds: Set<string>;
  onFiltersChange: (next: CatalogFilterState) => void;
  onSelectBook: (item: EnrichedBook) => void;
  onToggleBookmark: (bookId: string) => void;
}

export function CatalogPage({
  items,
  totalCatalogCount,
  searchDurationMs,
  filters,
  facetOptions,
  currentMember,
  bookmarkedBookIds,
  onFiltersChange,
  onSelectBook,
  onToggleBookmark,
}: CatalogPageProps) {
  const isStaff =
    currentMember?.role === 'librarian' || currentMember?.role === 'admin';

  const hasActiveFilters =
    filters.query !== '' ||
    filters.genre !== 'all' ||
    filters.availability !== 'all' ||
    filters.language !== 'all' ||
    filters.format !== 'all' ||
    filters.yearMin !== null ||
    filters.yearMax !== null ||
    filters.includeArchived;

  return (
    <div className="space-y-6">
      {/* Search Hero */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              Granth Sangrah Khojen
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              {totalCatalogCount} pustakon ke sangrah mein tezi se khoj aur pratiyon ki sthiti dekhein.
            </p>
          </div>
          <div
            aria-live="polite"
            className="inline-flex items-center gap-2 self-start rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
            {items.length} parinam · {searchDurationMs} ms
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Pustak khojen"
              value={filters.query}
              onChange={(e) =>
                onFiltersChange({ ...filters, query: e.target.value })
              }
              placeholder="Pustak ka naam, lekhak, ISBN, vishay ya kramank khojen..."
              className="w-full rounded-xl border border-stone-300 bg-[#faf8f5] py-2.5 pl-10 pr-4 text-sm text-stone-900 placeholder:text-stone-500 focus:border-emerald-800 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="sr-only">
              Kram chunein
            </label>
            <select
              id="sort-select"
              value={filters.sortBy}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  sortBy: e.target.value as CatalogFilterState['sortBy'],
                })
              }
              className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium text-stone-800"
            >
              <option value="relevance">Kram: Prathamikta</option>
              <option value="title">Kram: Shirshak (A–Z)</option>
              <option value="newest">Kram: Naveen Pustakein</option>
              <option value="popular">Kram: Lokpriya</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => onFiltersChange(DEFAULT_CATALOG_FILTERS)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Punarsthaapit
              </button>
            )}
          </div>
        </div>

        {/* Faceted Filters */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-200 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label htmlFor="facet-genre" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Vishay (Genre)
            </label>
            <select
              id="facet-genre"
              value={filters.genre}
              onChange={(e) => onFiltersChange({ ...filters, genre: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            >
              <option value="all">Sabhi Vishay</option>
              {facetOptions.genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="facet-availability" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Uplabdhata
            </label>
            <select
              id="facet-availability"
              value={filters.availability}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  availability: e.target.value as CatalogFilterState['availability'],
                })
              }
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            >
              <option value="all">Sabhi Pustakein</option>
              <option value="available">Abhi Uplabdh</option>
              <option value="waitlist">Pratiksha Suchi</option>
            </select>
          </div>

          <div>
            <label htmlFor="facet-format" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Swaroop (Format)
            </label>
            <select
              id="facet-format"
              value={filters.format}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  format: e.target.value as CatalogFilterState['format'],
                })
              }
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            >
              <option value="all">Sabhi Swaroop</option>
              {facetOptions.formats.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="facet-language" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Bhasha (Language)
            </label>
            <select
              id="facet-language"
              value={filters.language}
              onChange={(e) => onFiltersChange({ ...filters, language: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            >
              <option value="all">Sabhi Bhashaein</option>
              {facetOptions.languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="facet-year-min" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Varsh Se
            </label>
            <input
              id="facet-year-min"
              type="number"
              placeholder={String(facetOptions.yearBounds.min)}
              value={filters.yearMin ?? ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  yearMin: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            />
          </div>

          <div>
            <label htmlFor="facet-year-max" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
              Varsh Tak
            </label>
            <input
              id="facet-year-max"
              type="number"
              placeholder={String(facetOptions.yearBounds.max)}
              value={filters.yearMax ?? ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  yearMax: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
            />
          </div>
        </div>

        {isStaff && (
          <label className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-stone-700">
            <input
              type="checkbox"
              checked={filters.includeArchived}
              onChange={(e) =>
                onFiltersChange({ ...filters, includeArchived: e.target.checked })
              }
              className="h-3.5 w-3.5 rounded border-stone-300"
            />
            Sangrahit (Archived) pustakein bhi dikhayein
          </label>
        )}
      </section>

      {/* Catalog Grid */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Filter className="mx-auto h-8 w-8 text-stone-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-stone-900">
            Koi pustak nahi mili
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Kripya vishay ya bhasha filter badlein ya doosra shabd khojen.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => {
            const { book } = item;
            const bookmarked = bookmarkedBookIds.has(book.id);
            const coverSrc =
              book.cover_url ||
              makeFallbackCoverDataUrl(
                book.title,
                book.authors[0] ?? 'Lekhak',
                book.genres[0] ?? 'Sangrah',
                book.call_number
              );

            return (
              <article
                key={book.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-700/50 hover:shadow-md"
              >
                <div className="relative flex gap-4 p-4">
                  <button
                    type="button"
                    onClick={() => onSelectBook(item)}
                    className="shrink-0 overflow-hidden rounded-lg border border-stone-200 focus-visible:ring-2"
                    aria-label={`${book.title} ka vivaran dekhein`}
                  >
                    <img
                      src={coverSrc}
                      alt={`${book.title} aavaran`}
                      loading="lazy"
                      className="h-36 w-24 object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-stone-500">
                          {book.call_number}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(book.id)}
                          aria-label={
                            bookmarked
                              ? `${book.title} pathan suchi se hataein`
                              : `${book.title} pathan suchi mein jodein`
                          }
                          className="rounded-md p-1 text-stone-500 hover:bg-stone-100 hover:text-emerald-800"
                        >
                          {bookmarked ? (
                            <BookmarkCheck className="h-4 w-4 text-emerald-800" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectBook(item)}
                        className="mt-1 text-left"
                      >
                        <h2 className="line-clamp-2 pb-0.5 font-serif-display text-base font-bold leading-normal text-stone-900 group-hover:text-emerald-900">
                          {book.title}
                        </h2>
                      </button>
                      <p className="mt-1 line-clamp-1 text-xs font-medium text-stone-600">
                        {book.authors.join(', ')}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone="slate">{book.format}</StatusBadge>
                      <span className="text-[11px] text-stone-500">{book.pub_year}</span>
                      {book.is_archived && <StatusBadge tone="rose">Sangrahit</StatusBadge>}
                    </div>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-stone-100 bg-stone-50/70 px-4 py-2.5">
                  {item.availableCopies > 0 ? (
                    <StatusBadge tone="emerald">
                      {item.availableCopies}/{item.totalCopies} Uplabdh
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="amber">
                      Pratiksha ({item.waitlistCount})
                    </StatusBadge>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectBook(item)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 hover:text-emerald-700"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Vivaran
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
