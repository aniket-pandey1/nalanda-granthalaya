import { lazy, Suspense, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  BookPlus,
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  GitBranch,
  Layers,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Rss,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  clusterCatalogByWork,
  DEFAULT_CATALOG_FILTERS,
  type CatalogFilterState,
  type EnrichedBook,
} from '../domain/catalogQuery.ts';
import {
  buildColdStartGraphPicks,
  triageReferenceQuestion,
} from '../domain/phase7Discovery.ts';
import { detectCrawlerFacetAnomaly } from '../domain/phase8Governance.ts';
import { SEMANTIC_EXAMPLE_QUERIES } from '../domain/semanticSearch.ts';
import type {
  AuthorityTerm,
  BookFormat,
  BookRelation,
  ExhibitItem,
  LibraryExhibit,
  Loan,
  Member,
  SubjectGuide,
} from '../schemas/index.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';

const Phase11DiscoveryLabModal = lazy(() =>
  import('../components/Phase11DiscoveryLabModal.tsx').then((m) => ({
    default: m.Phase11DiscoveryLabModal,
  }))
);
import { IFLA_AI_MODEL_CARD } from '../domain/scholarlyIR.ts';
import {
  classifyAudioDurationTier,
  getItemCirculationModeBadge,
} from '../domain/index.ts';
import { LOCAL_CONTEXTS_LABELS } from '../services/fairAndArchiveApis.ts';
import { makeFallbackCoverDataUrl } from '../services/demoSeed.ts';
import { buildCoinsTitleAttr } from '../services/bibliographicFormats.ts';
import { useI18n } from '../i18n/translations.ts';

interface CatalogPageProps {
  items: EnrichedBook[];
  allCatalog?: EnrichedBook[];
  totalMatches?: number;
  totalCatalogCount: number;
  searchDurationMs: number;
  serverBacked?: boolean;
  filters: CatalogFilterState;
  facetOptions: {
    genres: string[];
    languages: string[];
    formats: BookFormat[];
    branches: string[];
    moods?: string[];
    examTracks?: string[];
    seriesNames?: string[];
    tkLabels?: string[];
    yearBounds: { min: number; max: number };
  };
  exhibits?: LibraryExhibit[];
  exhibitItems?: ExhibitItem[];
  subjectGuides?: SubjectGuide[];
  loans?: Loan[];
  bookRelations?: BookRelation[];
  matchedAuthorities?: AuthorityTerm[];
  opdsFeedUrl?: string;
  opds2FeedUrl?: string;
  sruEndpointUrl?: string;
  iiifChangeDiscoveryUrl?: string;
  mcpCatalogUrl?: string;
  currentMember: Member | null;
  bookmarkedBookIds: Set<string>;
  onFiltersChange: (next: CatalogFilterState) => void;
  onSelectBook: (item: EnrichedBook) => void;
  onToggleBookmark: (bookId: string) => void;
  onOpenKnowledgeGraph?: (item?: EnrichedBook) => void;
  onOpenConversationalAdvisor?: () => void;
  onAddBook?: () => void;
  onSuggestBook?: () => void;
  onSaveSearchAlert?: (input: {
    label: string;
    queryText: string;
    filtersJson: Record<string, unknown>;
    frequency?: 'Daily' | 'Weekly';
  }) => Promise<unknown>;
  onAskLibrarian?: (input: { subject: string; question: string }) => Promise<unknown>;
  globalAlertBanner?: string;
  oralHistories?: import('../schemas/index.ts').OralHistory[];
  onTrackEresourceClick?: (channel: string) => void;
  cartBookIds?: Set<string>;
  onToggleBookCart?: (bookId: string) => Promise<void> | void;
}

export function CatalogPage({
  items,
  allCatalog = items,
  totalMatches,
  totalCatalogCount,
  searchDurationMs,
  serverBacked = false,
  filters,
  facetOptions,
  exhibits = [],
  exhibitItems = [],
  subjectGuides = [],
  loans = [],
  bookRelations = [],
  matchedAuthorities = [],
  opdsFeedUrl,
  opds2FeedUrl,
  sruEndpointUrl,
  iiifChangeDiscoveryUrl,
  mcpCatalogUrl,
  currentMember,
  bookmarkedBookIds,
  onFiltersChange,
  onSelectBook,
  onToggleBookmark,
  onOpenKnowledgeGraph,
  onOpenConversationalAdvisor,
  onAddBook,
  onSuggestBook,
  onSaveSearchAlert,
  onAskLibrarian,
  globalAlertBanner = '',
  oralHistories = [],
  onTrackEresourceClick,
  cartBookIds,
  onToggleBookCart,
}: CatalogPageProps) {
  const { t, l } = useI18n();
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [showIflaAiCard, setShowIflaAiCard] = useState(false);
  const [showRefDesk, setShowRefDesk] = useState(false);
  const [discoveryLabOpen, setDiscoveryLabOpen] = useState(false);
  const [kidsMode, setKidsMode] = useState(false);
  const [refSubject, setRefSubject] = useState('');
  const [refQuestion, setRefQuestion] = useState('');
  const [refSending, setRefSending] = useState(false);
  const [refNotice, setRefNotice] = useState<string | null>(null);
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [facetTransitions, setFacetTransitions] = useState(0);

  const pageSize = filters.pageSize ?? 6;
  const page = filters.page ?? 1;
  const effectiveTotal = totalMatches ?? totalCatalogCount;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / pageSize));
  const rangeStart = effectiveTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(effectiveTotal, rangeStart + items.length - 1);

  const updateFilters = (patch: Partial<CatalogFilterState>) => {
    setFacetTransitions((c) => c + 1);
    onFiltersChange({
      ...filters,
      ...patch,
      page: patch.page ?? 1,
    });
  };
  const crawlerGuard = detectCrawlerFacetAnomaly(filters, facetTransitions);

  const isStaff =
    currentMember?.role === 'librarian' || currentMember?.role === 'admin';

  const activeFacetCount = [
    filters.genre !== 'all',
    filters.availability !== 'all',
    filters.language !== 'all',
    filters.format !== 'all',
    (filters.branch ?? 'all') !== 'all',
    (filters.mood ?? 'all') !== 'all',
    (filters.pace ?? 'all') !== 'all',
    (filters.examTrack ?? 'all') !== 'all',
    (filters.seriesName ?? 'all') !== 'all',
    (filters.tkLabel ?? 'all') !== 'all',
    (filters.accessibilityFeature ?? 'all') !== 'all',
    Boolean(filters.hazardFreeOnly),
    Boolean(filters.serendipityWeight && filters.serendipityWeight > 0),
    filters.yearMin !== null,
    filters.yearMax !== null,
    filters.includeArchived,
  ].filter(Boolean).length;

  const hasActiveFilters = filters.query !== '' || activeFacetCount > 0;
  const coldStartPicks = buildColdStartGraphPicks(allCatalog, loans, bookRelations, 3);
  const liveTriage = triageReferenceQuestion(refSubject, refQuestion, allCatalog);
  const workClusters = filters.groupByWork ? clusterCatalogByWork(items) : null;
  const showFacetDrawer = filtersExpanded || activeFacetCount > 0;

  return (
    <div className="space-y-6">
      {globalAlertBanner.trim() && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950 shadow-2xs"
        >
          <span>
            <strong className="font-bold">Library Notice:</strong> {globalAlertBanner}
          </span>
          <button
            type="button"
            onClick={() => setDiscoveryLabOpen(true)}
            className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            Open Discovery &amp; Voice Lab
          </button>
        </div>
      )}
      {kidsMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-950">
          <span className="font-semibold">
            Kid&apos;s OPAC Mode Active — Highlighting illustrated &amp; foundational reading picks.
          </span>
          <button
            type="button"
            onClick={() => setKidsMode(false)}
            className="rounded border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-900"
          >
            Exit Kid&apos;s Mode
          </button>
        </div>
      )}
      {/* Editorial Search Hero */}
      <section className="overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-[0_8px_36px_-12px_rgba(6,78,59,0.12)]">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#082e22] via-[#114a37] to-[#1a4341] px-6 py-7 text-white sm:px-8 sm:py-8">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-80 rounded-full bg-emerald-400/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent"
            aria-hidden="true"
          />

          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-emerald-50 backdrop-blur-xs">
                <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                <span aria-live="polite">
                  {t('paginationShowing')} {rangeStart}–{rangeEnd} {t('paginationOf')} {effectiveTotal}{' '}
                  {t('paginationTitles')} · {searchDurationMs} ms
                  {serverBacked ? ' (Server)' : ''}
                </span>
              </div>
              <h1 className="mt-3 font-serif-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {l('Discover the Collection', 'पुस्तकालय संग्रह खोजें')}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-emerald-100/90">
                {l(
                  'Full-text & fuzzy discovery across curated Indian classics, modern engineering titles, live copies, and open digital editions.',
                  'भारतीय क्लासिक्स, आधुनिक अभियांत्रिकी पुस्तकों, लाइव प्रतियों व डिजिटल संस्करणों में त्वरित खोज।'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-end">
              {opdsFeedUrl && (
                <a
                  href={opdsFeedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Rss className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  {t('opdsFeedLabel')}
                </a>
              )}
              {opds2FeedUrl && (
                <a
                  href={opds2FeedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Rss className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                  OPDS 2.0 JSON
                </a>
              )}
              {sruEndpointUrl && (
                <a
                  href={`${sruEndpointUrl}?operation=explain`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Rss className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  SRU 2.0 XML
                </a>
              )}
              {iiifChangeDiscoveryUrl && (
                <a
                  href={iiifChangeDiscoveryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Rss className="h-3.5 w-3.5 text-teal-200" aria-hidden="true" />
                  IIIF Activity
                </a>
              )}
              {mcpCatalogUrl && (
                <a
                  href={mcpCatalogUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                  MCP API
                </a>
              )}
              <a
                href={`${import.meta.env.BASE_URL}llms.txt`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <BookOpen className="h-3.5 w-3.5 text-stone-200" aria-hidden="true" />
                /llms.txt
              </a>
              <button
                type="button"
                onClick={() => setShowIflaAiCard((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                IFLA AI Card
              </button>
              {onOpenKnowledgeGraph && (
                <button
                  type="button"
                  onClick={() => onOpenKnowledgeGraph()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <GitBranch className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  {t('askCollectionLabel')}
                </button>
              )}
              {onOpenConversationalAdvisor && (
                <button
                  type="button"
                  onClick={onOpenConversationalAdvisor}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  AI Book Advisor
                </button>
              )}
              {onAskLibrarian && (
                <button
                  type="button"
                  onClick={() => setShowRefDesk((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  Ask a Librarian
                </button>
              )}
              {onSuggestBook && (
                <button
                  type="button"
                  onClick={onSuggestBook}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  {l('Suggest a Book', 'पुस्तक सुझाएँ')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDiscoveryLabOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-100 backdrop-blur-xs hover:bg-amber-400/25"
              >
                <Compass className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Global Lab &amp; Indic Voice
              </button>
              {isStaff && onAddBook && (
                <button
                  type="button"
                  onClick={onAddBook}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-md hover:bg-amber-300"
                >
                  <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {l('Add Book to Catalog', 'कैटलॉग में पुस्तक जोड़ें')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Search Toolbar & Quick Chips */}
        <div className="space-y-3.5 px-5 py-5 sm:px-7">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative min-w-64 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search books by title, author, ISBN, genre, tag, or synopsis"
                value={filters.query}
                onChange={(e) => updateFilters({ query: e.target.value })}
                placeholder={t('searchPlaceholder')}
                className="w-full rounded-xl border border-stone-300/90 bg-[#f8f6f1] py-2.5 pl-10 pr-4 text-sm text-stone-900 placeholder:text-stone-500 focus:border-emerald-800 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={Boolean(filters.hybridMode)}
                onClick={() =>
                  updateFilters({
                    hybridMode: !filters.hybridMode,
                    semanticMode: !filters.hybridMode ? false : filters.semanticMode,
                  })
                }
                title={t('semanticHint')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  filters.hybridMode
                    ? 'border-indigo-800 bg-indigo-800 text-white shadow-xs'
                    : 'border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {t('hybridRrfLabel')}
              </button>

              <button
                type="button"
                aria-pressed={Boolean(filters.semanticMode)}
                onClick={() =>
                  updateFilters({
                    semanticMode: !filters.semanticMode,
                    hybridMode: !filters.semanticMode ? false : filters.hybridMode,
                  })
                }
                title={t('semanticHint')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  filters.semanticMode
                    ? 'border-purple-700 bg-purple-700 text-white shadow-xs'
                    : 'border-purple-200 bg-purple-50/70 text-purple-900 hover:bg-purple-100'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {t('semanticModeLabel')}
              </button>

              <button
                type="button"
                aria-pressed={Boolean(filters.groupByWork)}
                onClick={() => updateFilters({ groupByWork: !filters.groupByWork })}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  filters.groupByWork
                    ? 'border-emerald-900 bg-emerald-900 text-white shadow-xs'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {t('frbrGroupLabel')}
              </button>

              <button
                type="button"
                aria-pressed={Boolean(filters.serendipityWeight && filters.serendipityWeight > 0)}
                onClick={() =>
                  updateFilters({
                    serendipityWeight:
                      filters.serendipityWeight && filters.serendipityWeight > 0 ? 0 : 0.55,
                  })
                }
                title="SIGIR/JCDL Intra-List Diversity & Long-Tail Serendipity Re-Ranker"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  filters.serendipityWeight && filters.serendipityWeight > 0
                    ? 'border-amber-700 bg-amber-700 text-white shadow-xs'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Serendipity Mix
              </button>

              {currentMember && onSaveSearchAlert && hasActiveFilters && (
                <button
                  type="button"
                  disabled={savingAlert}
                  onClick={async () => {
                    setSavingAlert(true);
                    setAlertNotice(null);
                    try {
                      const label = filters.query
                        ? `Alert: ${filters.query.slice(0, 32)}`
                        : `Filtered Shelf Alert (${activeFacetCount} facets)`;
                      await onSaveSearchAlert({
                        label,
                        queryText: filters.query,
                        filtersJson: {
                          genre: filters.genre,
                          seriesName: filters.seriesName,
                          tkLabel: filters.tkLabel,
                          language: filters.language,
                          examTrack: filters.examTrack,
                        },
                        frequency: 'Weekly',
                      });
                      setAlertNotice(`Saved search alert "${label}" to My Library.`);
                    } finally {
                      setSavingAlert(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingAlert ? 'Saving…' : 'Save Search Alert'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setFiltersExpanded((v) => !v)}
                aria-expanded={showFacetDrawer}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                  showFacetDrawer
                    ? 'border-emerald-900 bg-emerald-50 text-emerald-900'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {l('Filters', 'फ़िल्टर')}
                {activeFacetCount > 0 && (
                  <span className="rounded-full bg-emerald-900 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {activeFacetCount}
                  </span>
                )}
              </button>

              <label htmlFor="sort-select" className="sr-only">
                Sort results
              </label>
              <select
                id="sort-select"
                value={filters.sortBy}
                onChange={(e) =>
                  updateFilters({ sortBy: e.target.value as CatalogFilterState['sortBy'] })
                }
                className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-semibold text-stone-800"
              >
                <option value="relevance">{l('Sort: Relevance', 'क्रम: प्रासंगिकता')}</option>
                <option value="title">{l('Sort: Title (A–Z)', 'क्रम: शीर्षक (A–Z)')}</option>
                <option value="newest">{l('Sort: Newest Additions', 'क्रम: नवीनतम')}</option>
                <option value="popular">{l('Sort: Most Borrowed', 'क्रम: सर्वाधिक लोकप्रिय')}</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    onFiltersChange({ ...DEFAULT_CATALOG_FILTERS, page: 1, pageSize });
                    setFiltersExpanded(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('resetFilters')}
                </button>
              )}
            </div>
          </div>

          {(filters.semanticMode || filters.hybridMode) && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-2 text-xs text-purple-900">
              <span className="font-semibold">
                {l('Try natural language:', 'स्वाभाविक भाषा में पूछें:')}
              </span>
              {SEMANTIC_EXAMPLE_QUERIES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => updateFilters({ query: example, semanticMode: true })}
                  className="rounded-full border border-purple-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-purple-800 hover:bg-purple-100"
                >
                  &ldquo;{example}&rdquo;
                </button>
              ))}
            </div>
          )}

          {matchedAuthorities.length > 0 && filters.query.trim().length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
              <span className="font-semibold">Authority Cross-Reference:</span>
              {matchedAuthorities.map((auth) => (
                <span key={auth.id} className="rounded-full bg-white px-2.5 py-0.5 font-medium shadow-2xs">
                  {auth.authorized_term} ({auth.variant_term}
                  {(auth.see_also ?? []).length > 0 ? `, ${(auth.see_also ?? []).slice(0, 2).join(', ')}` : ''})
                </span>
              ))}
            </div>
          )}

          {/* Quick Browse Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...DEFAULT_CATALOG_FILTERS,
                  sortBy: 'newest',
                })
              }
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                filters.sortBy === 'newest' && filters.genre === 'all' && filters.format === 'all'
                  ? 'bg-emerald-900 text-white shadow-2xs'
                  : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {l('New Arrivals', 'नई पुस्तकें')}
            </button>
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...DEFAULT_CATALOG_FILTERS,
                  sortBy: 'popular',
                })
              }
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                filters.sortBy === 'popular' && filters.genre === 'all' && filters.format === 'all'
                  ? 'bg-emerald-900 text-white shadow-2xs'
                  : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {l('Most Borrowed', 'सर्वाधिक पठित')}
            </button>
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  format: filters.format === 'Ebook' ? 'all' : 'Ebook',
                })
              }
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                filters.format === 'Ebook'
                  ? 'bg-sky-800 text-white shadow-2xs'
                  : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {l('Digital Ebooks', 'डिजिटल ई-पुस्तकें')}
            </button>
            <span className="mx-1 hidden h-3.5 w-px bg-stone-200 sm:inline-block" aria-hidden="true" />
            {facetOptions.genres.slice(0, 7).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  onFiltersChange({
                    ...filters,
                    genre: filters.genre === g ? 'all' : g,
                  })
                }
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  filters.genre === g
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Expandable Faceted Filters */}
          {showFacetDrawer && (
            <div className="space-y-3 border-t border-stone-200 pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
                <div>
                  <label htmlFor="facet-branch" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {t('branchLabel')}
                  </label>
                  <select
                    id="facet-branch"
                    value={filters.branch ?? 'all'}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, branch: e.target.value, page: 1 })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  >
                    <option value="all">{t('allBranches')}</option>
                    {facetOptions.branches.map((br) => (
                      <option key={br} value={br}>
                        {br}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="facet-genre" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {l('Genre', 'विषय')}
                  </label>
                  <select
                    id="facet-genre"
                    value={filters.genre}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, genre: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  >
                    <option value="all">{l('All Genres', 'सभी विषय')}</option>
                    {facetOptions.genres.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="facet-avail" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {l('Availability', 'उपलब्धता')}
                  </label>
                  <select
                    id="facet-avail"
                    value={filters.availability}
                    onChange={(e) =>
                      onFiltersChange({
                        ...filters,
                        availability: e.target.value as CatalogFilterState['availability'],
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  >
                    <option value="all">{l('All Titles', 'सभी पुस्तकें')}</option>
                    <option value="available">{l('Available Now', 'अभी उपलब्ध')}</option>
                    <option value="waitlist">{l('Checked Out / Waitlist', 'प्रतीक्षा सूची')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="facet-format" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {l('Format', 'प्रारूप')}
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
                    <option value="all">{l('All Formats', 'सभी प्रारूप')}</option>
                    {facetOptions.formats.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="facet-lang" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {l('Language', 'भाषा')}
                  </label>
                  <select
                    id="facet-lang"
                    value={filters.language}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, language: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  >
                    <option value="all">{l('All Languages', 'सभी भाषाएँ')}</option>
                    {facetOptions.languages.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="facet-year-min" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {l('From Year', 'वर्ष से')}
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
                    {l('To Year', 'वर्ष तक')}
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

              {(facetOptions.moods?.length || facetOptions.examTracks?.length) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <div>
                    <label htmlFor="facet-mood" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      StoryGraph Mood
                    </label>
                    <select
                      id="facet-mood"
                      value={filters.mood ?? 'all'}
                      onChange={(e) => updateFilters({ mood: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">All Moods</option>
                      {(facetOptions.moods ?? []).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="facet-pace" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      Reading Pace
                    </label>
                    <select
                      id="facet-pace"
                      value={filters.pace ?? 'all'}
                      onChange={(e) =>
                        updateFilters({ pace: e.target.value as CatalogFilterState['pace'] })
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">Any Pace</option>
                      <option value="Fast">Fast</option>
                      <option value="Medium">Medium</option>
                      <option value="Slow">Slow</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="facet-exam" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      Exam Track / Curriculum
                    </label>
                    <select
                      id="facet-exam"
                      value={filters.examTrack ?? 'all'}
                      onChange={(e) => updateFilters({ examTrack: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">All Tracks</option>
                      {(facetOptions.examTracks ?? []).map((tItem) => (
                        <option key={tItem} value={tItem}>
                          {tItem}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="facet-a11y" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      EPUB A11y 1.1 Feature
                    </label>
                    <select
                      id="facet-a11y"
                      value={filters.accessibilityFeature ?? 'all'}
                      onChange={(e) => updateFilters({ accessibilityFeature: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">Any Accessibility</option>
                      <option value="Screen-Reader Ready">Screen-Reader Ready</option>
                      <option value="structuredNavigation">Structured Navigation</option>
                      <option value="pageNavigation">Print Page-List Sync</option>
                      <option value="Audio Read-Along">SMIL Audio Read-Along</option>
                      <option value="Dyslexia-Friendly Flow">Dyslexia-Friendly</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700">
                      <input
                        type="checkbox"
                        checked={Boolean(filters.hazardFreeOnly)}
                        onChange={(e) => updateFilters({ hazardFreeOnly: e.target.checked })}
                        className="h-3.5 w-3.5 rounded border-stone-300"
                      />
                      WCAG Hazard-Free Only
                    </label>
                  </div>
                </div>
              )}

              {((facetOptions.seriesNames?.length ?? 0) > 0 || (facetOptions.tkLabels?.length ?? 0) > 0) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="facet-series" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      Series / Sequence
                    </label>
                    <select
                      id="facet-series"
                      value={filters.seriesName ?? 'all'}
                      onChange={(e) => updateFilters({ seriesName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">All Series</option>
                      {(facetOptions.seriesNames ?? []).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="facet-tk" className="block text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                      Local Contexts TK/BC Label
                    </label>
                    <select
                      id="facet-tk"
                      value={filters.tkLabel ?? 'all'}
                      onChange={(e) => updateFilters({ tkLabel: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                    >
                      <option value="all">All TK/BC Labels</option>
                      {(facetOptions.tkLabels ?? []).map((code) => (
                        <option key={code} value={code}>
                          {code} — {LOCAL_CONTEXTS_LABELS[code]?.name ?? code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {isStaff && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={filters.includeArchived}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, includeArchived: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-stone-300"
                  />
                  Include archived catalog records
                </label>
              )}
            </div>
          )}
        </div>
      </section>

      {crawlerGuard.throttled && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
        >
          {crawlerGuard.reason}
        </div>
      )}

      {alertNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-950"
        >
          {alertNotice}
        </div>
      )}

      {showRefDesk && onAskLibrarian && (
        <section
          aria-label="Ask a Librarian Virtual Reference Desk"
          className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5 shadow-xs space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-sky-950">
                Ask a Librarian · Virtual Reference Desk (Auto-Triaged)
              </h2>
              <p className="text-xs text-stone-600">
                Submit a research, directional, or ILL question; real-time triage routes priority and surfaces starter texts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRefDesk(false)}
              className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-sky-900"
            >
              Close
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={refSubject}
              onChange={(e) => setRefSubject(e.target.value)}
              placeholder="Subject (e.g., Vedic Mathematics floor location)"
              className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs text-stone-900"
            />
            <div className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[11px] text-sky-950">
              <span className="font-bold">Live Triage:</span> {liveTriage.category} ·{' '}
              <span className={liveTriage.priority === 'Urgent' ? 'font-bold text-rose-700' : 'text-emerald-800'}>
                {liveTriage.priority}
              </span>
              {liveTriage.suggestedBookIds.length > 0 && ` · ${liveTriage.suggestedBookIds.length} catalog match(es)`}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={refQuestion}
              onChange={(e) => setRefQuestion(e.target.value)}
              placeholder="Ask your research or stack question..."
              className="min-w-64 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs text-stone-900"
            />
            <button
              type="button"
              disabled={refSending || !refSubject.trim() || !refQuestion.trim()}
              onClick={async () => {
                setRefSending(true);
                setRefNotice(null);
                try {
                  await onAskLibrarian({
                    subject: refSubject.trim(),
                    question: refQuestion.trim(),
                  });
                  setRefNotice(`Ticket submitted (${liveTriage.category} · ${liveTriage.priority}). Staff will reply in My Library.`);
                  setRefSubject('');
                  setRefQuestion('');
                } finally {
                  setRefSending(false);
                }
              }}
              className="rounded-xl bg-sky-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              {refSending ? 'Submitting…' : 'Send to Reference Desk'}
            </button>
          </div>
          {refNotice && <p className="text-xs font-semibold text-emerald-900">{refNotice}</p>}
        </section>
      )}

      {showIflaAiCard && (
        <section
          aria-label="IFLA Entry Point for Libraries and AI Transparency Card"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                IFLA AI Transparency &amp; Ethics Governance Card (2025 Standard)
              </h2>
              <p className="mt-0.5 text-xs text-stone-600">
                Discloses retrieval architecture, privacy boundaries, popularity debiasing, and human-in-the-loop cataloging safeguards.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIflaAiCard(false)}
              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900"
            >
              Close
            </button>
          </div>
          <div className="mt-3 grid gap-2.5 md:grid-cols-5">
            {IFLA_AI_MODEL_CARD.map((item) => (
              <div key={item.id} className="rounded-xl border border-emerald-200 bg-white p-3 text-xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-stone-900">{item.principle}</span>
                </div>
                <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                  {item.status}
                </span>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-600">{item.evidence}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* VuFind Visual Browse Channels & ColdRAG Zero-History Gems (#1, #2) */}
      {!hasActiveFilters && page === 1 && (
        <section aria-label="Browse Channels and Cold-Start Picks" className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-900">
                <Compass className="h-4 w-4 text-emerald-800" />
                VuFind Browse Channels
              </h2>
              <span className="text-[11px] text-stone-500">One-click curated discovery rails</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {facetOptions.genres.slice(0, 4).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => updateFilters({ genre: g })}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:border-emerald-700 hover:bg-emerald-50"
                >
                  {g}
                </button>
              ))}
              {(facetOptions.seriesNames ?? []).slice(0, 2).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateFilters({ seriesName: s })}
                  className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  Series: {s}
                </button>
              ))}
              {(facetOptions.tkLabels ?? []).slice(0, 2).map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => updateFilters({ tkLabel: tk })}
                  className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  {tk} Heritage
                </button>
              ))}
            </div>
            {/* Phase 10: InvenioRDM v14 Dynamic Publication Date Facet Histogram */}
            <div className="border-t border-stone-100 pt-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                <span>InvenioRDM Date Facet Histogram</span>
                <span>Click era to filter</span>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Classic (≤1950)', min: 1000, max: 1950 },
                  { label: '1951–2005', min: 1951, max: 2005 },
                  { label: '2006–2018', min: 2006, max: 2018 },
                  { label: '2019–2026', min: 2019, max: 2026 },
                ].map((bucket) => {
                  const count = allCatalog.filter(
                    (it) => it.book.pub_year >= bucket.min && it.book.pub_year <= bucket.max
                  ).length;
                  const pct = Math.max(12, Math.min(100, Math.round((count / Math.max(1, allCatalog.length)) * 100)));
                  return (
                    <button
                      key={bucket.label}
                      type="button"
                      onClick={() => updateFilters({ yearMin: bucket.min, yearMax: bucket.max })}
                      className="group rounded-lg border border-stone-200 bg-stone-50/70 p-1.5 text-left hover:border-emerald-700 hover:bg-emerald-50/60"
                    >
                      <div className="flex items-center justify-between text-[10px] font-semibold text-stone-700">
                        <span className="truncate">{bucket.label}</span>
                        <span className="font-mono text-emerald-900">{count}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                        <div className="h-full rounded-full bg-emerald-700 transition-all group-hover:bg-amber-600" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                <Sparkles className="h-4 w-4 text-amber-600" />
                ColdRAG Zero-History Gems
              </h2>
              <span className="text-[11px] text-emerald-800">Unborrowed titles surfaced via KG bridges</span>
            </div>
            {coldStartPicks.length === 0 ? (
              <p className="text-xs text-stone-500">All visible catalog titles have active circulation trails.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-3">
                {coldStartPicks.map((pick) => (
                  <button
                    key={pick.item.book.id}
                    type="button"
                    onClick={() => onSelectBook(pick.item)}
                    className="rounded-xl border border-emerald-200 bg-white p-2.5 text-left hover:border-emerald-700"
                  >
                    <p className="line-clamp-1 text-xs font-bold text-stone-900">{pick.item.book.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[10px] text-emerald-800">{pick.coldStartReason}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Curated Digital Exhibits Gallery (#20) */}
      {exhibits.filter((e) => e.is_published).length > 0 && !hasActiveFilters && page === 1 && (
        <section aria-label={t('curatedExhibitsHeading')} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-lg font-bold text-stone-900">
              {t('curatedExhibitsHeading')}
            </h2>
            <span className="text-xs text-stone-500">
              Curated reading trails &amp; archival spotlights
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {exhibits
              .filter((e) => e.is_published)
              .slice(0, 2)
              .map((exhibit) => {
                const links = exhibitItems
                  .filter((ei) => ei.exhibit_id === exhibit.id)
                  .sort((a, b) => a.display_order - b.display_order);
                return (
                  <div
                    key={exhibit.id}
                    className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs"
                  >
                    <div
                      className="px-5 py-3.5 text-white"
                      style={{ backgroundColor: exhibit.accent_color || '#0d3b2b' }}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                        Curated by {exhibit.curator_name}
                      </p>
                      <h3 className="font-serif-display text-lg font-bold">{exhibit.title}</h3>
                      <p className="text-xs opacity-90">{exhibit.subtitle}</p>
                    </div>
                    <div className="space-y-2.5 p-4 text-xs">
                      <p className="text-stone-600">{exhibit.description}</p>
                      <div className="flex flex-wrap gap-2">
                        {links.map((lk) => {
                          const targetBook = allCatalog.find((c) => c.book.id === lk.book_id);
                          if (!targetBook) return null;
                          return (
                            <button
                              key={lk.id}
                              type="button"
                              onClick={() => onSelectBook(targetBook)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 font-semibold text-stone-800 hover:border-emerald-700 hover:bg-emerald-50"
                            >
                              <BookOpen className="h-3 w-3 text-emerald-800" />
                              {targetBook.book.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Curated Subject Research Guides (SubjectsPlus / LibGuides Pattern) */}
      {subjectGuides.filter((g) => g.is_published).length > 0 && !hasActiveFilters && page === 1 && (
        <section aria-label="Curated Subject Research Guides" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-lg font-bold text-stone-900">
              Subject Research Guides
            </h2>
            <span className="text-xs text-stone-500">
              Curated starting paths · Databases &amp; key stack works
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {subjectGuides
              .filter((g) => g.is_published)
              .slice(0, 4)
              .map((guide) => (
                <div
                  key={guide.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                        {guide.subject_area}
                      </span>
                      <h3 className="mt-1 font-serif-display text-base font-bold text-stone-900">
                        {guide.title}
                      </h3>
                    </div>
                    <span className="text-[11px] text-stone-500">By {guide.curator_name}</span>
                  </div>
                  <p className="text-xs text-stone-600">{guide.summary}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {guide.featured_book_ids.map((bid) => {
                      const target = allCatalog.find((c) => c.book.id === bid);
                      if (!target) return null;
                      return (
                        <button
                          key={bid}
                          type="button"
                          onClick={() => onSelectBook(target)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-800 hover:border-emerald-700 hover:bg-emerald-50"
                        >
                          <BookOpen className="h-3 w-3 text-emerald-800" />
                          {target.book.title}
                        </button>
                      );
                    })}
                    {guide.external_links
                      .filter((lk) => /^https?:\/\//i.test(lk.url))
                      .map((lk, idx) => (
                        <a
                          key={idx}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                        >
                          {lk.label}
                          <ArrowRight className="h-3 w-3" />
                        </a>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Catalog Grid */}
      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center shadow-2xs">
          <Filter className="mx-auto h-8 w-8 text-stone-400" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-stone-900">
            {l('No matching titles found', 'कोई मेल खाती पुस्तक नहीं मिली')}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {l(
              'Try clearing a genre or availability filter, or suggest this book for the library to acquire.',
              'विषय या उपलब्धता फ़िल्टर हटाएँ, या पुस्तकालय के लिए नई पुस्तक सुझाएँ।'
            )}
          </p>
          {onSuggestBook && (
            <button
              type="button"
              onClick={onSuggestBook}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              {l('Suggest This Book', 'पुस्तक सुझाएँ')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {(workClusters
            ? workClusters.map((cluster) => ({
                item: cluster.primary,
                editionCount: cluster.manifestations.length,
              }))
            : items.map((item) => ({ item, editionCount: 1 }))
          ).map(({ item, editionCount }) => {
            const { book } = item;
            const bookmarked = bookmarkedBookIds.has(book.id);
            const coverSrc =
              book.cover_url ||
              makeFallbackCoverDataUrl(
                book.title,
                book.authors[0] ?? 'Author',
                book.genres[0] ?? 'General',
                book.call_number
              );

            return (
              <article
                key={book.id}
                className="nalanda-card group relative flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs hover:border-emerald-700/45"
              >
                <div
                  className="h-1 w-full bg-gradient-to-r from-emerald-800 via-teal-600 to-amber-500 opacity-75 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
                <span className="Z3988 hidden" title={buildCoinsTitleAttr(book)} aria-hidden="true" />
                <div className="relative flex gap-4 p-4">
                  <button
                    type="button"
                    onClick={() => onSelectBook(item)}
                    className="relative shrink-0 overflow-hidden rounded-lg border border-stone-200/80 shadow-md transition duration-200 group-hover:shadow-lg focus-visible:ring-2"
                    aria-label={`View details for ${book.title}`}
                  >
                    <img
                      src={coverSrc}
                      alt={`Cover of ${book.title}`}
                      loading="lazy"
                      className="h-38 w-26 object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/20 to-transparent"
                      aria-hidden="true"
                    />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600">
                          {book.call_number}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(book.id)}
                          aria-label={
                            bookmarked
                              ? `Remove ${book.title} from reading shelf`
                              : `Save ${book.title} to reading shelf`
                          }
                          className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-emerald-800"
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
                        className="mt-1.5 text-left"
                      >
                        <h2 className="line-clamp-2 pb-0.5 font-serif-display text-base font-bold leading-snug text-stone-900 group-hover:text-emerald-900">
                          {book.title}
                        </h2>
                      </button>
                      <p className="mt-1 line-clamp-1 text-xs font-medium text-stone-600">
                        {book.authors.join(', ')}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone="slate">{book.format}</StatusBadge>
                      {classifyAudioDurationTier(book.audio_duration_minutes) && (
                        <StatusBadge tone="sky">
                          {book.audio_duration_minutes}m · {classifyAudioDurationTier(book.audio_duration_minutes)}
                        </StatusBadge>
                      )}
                      <span className="text-[11px] font-medium text-stone-500">{book.pub_year}</span>
                      {editionCount > 1 && (
                        <StatusBadge tone="amber">{editionCount} Editions</StatusBadge>
                      )}
                      {item.rrfScore !== undefined && (
                        <StatusBadge tone="sky">RRF {item.rrfScore}</StatusBadge>
                      )}
                      {book.pda_model === 'PDA_Unowned' && (
                        <StatusBadge tone="amber">
                          PDA ({book.pda_preview_count ?? 0}/{book.pda_threshold ?? 3})
                        </StatusBadge>
                      )}
                      {item.averageRating !== null && (
                        <span
                          title={`${item.averageRating} average rating across ${item.reviewCount} review(s)`}
                          className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                        >
                          <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                          {item.averageRating}
                        </span>
                      )}
                      {book.digital_url && <StatusBadge tone="sky">E-Read</StatusBadge>}
                      {book.is_archived && <StatusBadge tone="rose">Archived</StatusBadge>}
                    </div>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-stone-100 bg-stone-50/75 px-4 py-2.5">
                  {(() => {
                    const mode = getItemCirculationModeBadge(book, item.availableCopies);
                    if (mode === 'In Library Use Only') {
                      return (
                        <StatusBadge tone="sky">
                          {l('In Library Use Only', 'केवल पुस्तकालय अध्ययन')}
                        </StatusBadge>
                      );
                    }
                    if (mode === 'Available to Borrow') {
                      return (
                        <StatusBadge tone="emerald">
                          {item.availableCopies}/{item.totalCopies} {l('Available', 'उपलब्ध')}
                        </StatusBadge>
                      );
                    }
                    if (mode === 'Online Open Access') {
                      return (
                        <StatusBadge tone="sky">
                          {l('Digital Read Online', 'ऑनलाइन पढ़ें')}
                        </StatusBadge>
                      );
                    }
                    return (
                      <StatusBadge tone="amber">
                        {l('Waitlist', 'प्रतीक्षा')} ({item.waitlistCount})
                      </StatusBadge>
                    );
                  })()}
                  <div className="flex items-center gap-2">
                    {onToggleBookCart && (
                      <button
                        type="button"
                        onClick={() => void onToggleBookCart(book.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                          cartBookIds?.has(book.id)
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        {cartBookIds?.has(book.id) ? l('In Bag ✓', 'बैग में ✓') : l('+ Bag', '+ बैग')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onTrackEresourceClick?.(book.digital_url ? 'get_this_digital' : 'get_this_print');
                        onSelectBook(item);
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      Get This
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectBook(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 hover:text-emerald-700"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {l('Details', 'विवरण')}
                      <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Server-Side / Paginated Controls (#9) */}
      {effectiveTotal > 0 && (
        <nav
          aria-label="Catalog pagination"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white px-5 py-3.5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span>
              {t('paginationShowing')} <strong>{rangeStart}</strong>–<strong>{rangeEnd}</strong>{' '}
              {t('paginationOf')} <strong>{effectiveTotal}</strong> {t('paginationTitles')}
            </span>
            <select
              aria-label="Titles per page"
              value={pageSize}
              onChange={(e) =>
                updateFilters({ pageSize: Number(e.target.value), page: 1 })
              }
              className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800"
            >
              <option value={6}>6 / page</option>
              <option value={12}>12 / page</option>
              <option value={24}>24 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => updateFilters({ page: Math.max(1, page - 1) })}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {t('paginationPrev')}
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                aria-current={pg === page ? 'page' : undefined}
                onClick={() => updateFilters({ page: pg })}
                className={`h-8 min-w-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                  pg === page
                    ? 'bg-emerald-900 text-white'
                    : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                }`}
              >
                {pg}
              </button>
            ))}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => updateFilters({ page: Math.min(totalPages, page + 1) })}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('paginationNext')}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}

      {discoveryLabOpen && (
        <Suspense fallback={null}>
          <Phase11DiscoveryLabModal
            books={allCatalog.map((e) => e.book)}
            oralHistories={oralHistories}
            enrichedCatalog={allCatalog}
            kidsMode={kidsMode}
            onToggleKidsMode={(next) => setKidsMode(next)}
            onApplySearchQuery={(query) => {
              updateFilters({ query, page: 1 });
              onTrackEresourceClick?.('indic_voice_or_sandhi');
            }}
            onSelectBook={(item) => onSelectBook(item)}
            onClose={() => setDiscoveryLabOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
