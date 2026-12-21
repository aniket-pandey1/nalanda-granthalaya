import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Database,
  GraduationCap,
  Languages,
  Library,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ScanBarcode,
  Search,
  Shield,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  computeLibraryKPIs,
  type CatalogFilterState,
  type EnrichedBook,
  type LibraryKPIs,
} from './domain/catalogQuery.ts';
import type {
  AuthorityTerm,
  Book,
  BookDonation,
  BookSuggestion,
  LibrarySettings,
  Member,
  ReadingShelf,
} from './schemas/index.ts';
import {
  DemoLibraryService,
  SupabaseLibraryService,
  type LibraryService,
  type LibrarySnapshot,
} from './services/libraryService.ts';
import { getRuntimeSupabaseConfig, getSupabaseClient, isSupabaseConfigured } from './services/supabaseClient.ts';
import { CatalogPage } from './pages/CatalogPage.tsx';
import type { AuthPortal, UserAuthMode } from './pages/AuthPage.tsx';
import type { BookFormPrefill } from './components/BookFormModal.tsx';
import { I18nProvider, useI18n } from './i18n/translations.ts';

const PatronPortalPage = lazy(() =>
  import('./pages/PatronPortalPage.tsx').then((m) => ({
    default: m.PatronPortalPage,
  }))
);

const AuthPage = lazy(() =>
  import('./pages/AuthPage.tsx').then((m) => ({
    default: m.AuthPage,
  }))
);

const BookDetailModal = lazy(() =>
  import('./components/BookDetailModal.tsx').then((m) => ({
    default: m.BookDetailModal,
  }))
);

const BookFormModal = lazy(() =>
  import('./components/BookFormModal.tsx').then((m) => ({
    default: m.BookFormModal,
  }))
);

const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal.tsx').then((m) => ({
    default: m.CommandPaletteModal,
  }))
);

const CommunityPage = lazy(() =>
  import('./pages/CommunityPage.tsx').then((m) => ({
    default: m.CommunityPage,
  }))
);

const LibrarianAdminPage = lazy(() =>
  import('./pages/LibrarianAdminPage.tsx').then((m) => ({
    default: m.LibrarianAdminPage,
  }))
);

const AnalyticsDashboardPage = lazy(() =>
  import('./pages/AnalyticsDashboardPage.tsx').then((m) => ({
    default: m.AnalyticsDashboardPage,
  }))
);

const KioskPage = lazy(() =>
  import('./pages/KioskPage.tsx').then((m) => ({
    default: m.KioskPage,
  }))
);

const AcademicCommonsPage = lazy(() =>
  import('./pages/AcademicCommonsPage.tsx').then((m) => ({
    default: m.AcademicCommonsPage,
  }))
);

const KnowledgeGraphModal = lazy(() =>
  import('./components/KnowledgeGraphModal.tsx').then((m) => ({
    default: m.KnowledgeGraphModal,
  }))
);

const ConversationalAdvisorModal = lazy(() =>
  import('./components/ConversationalAdvisorModal.tsx').then((m) => ({
    default: m.ConversationalAdvisorModal,
  }))
);

type NavTab = 'catalog' | 'patron' | 'community' | 'kiosk' | 'academic' | 'desk' | 'analytics' | 'auth';

const THEME_STORAGE_KEY = 'nalanda_theme_v1';

interface RouteState {
  tab: NavTab;
  portal: AuthPortal;
  userMode: UserAuthMode;
  bookId: string | null;
}

function parseHashRoute(hashStr: string): RouteState | null {
  const raw = hashStr.replace(/^#\/?/, '').trim();
  if (!raw || raw.includes('access_token=') || raw.includes('error=')) {
    return null;
  }
  const lower = raw.toLowerCase();
  if (lower.startsWith('book/')) {
    const bookId = raw.slice(5).trim();
    return {
      tab: 'catalog',
      portal: 'user',
      userMode: 'signin',
      bookId: bookId || null,
    };
  }
  switch (lower) {
    case 'catalog':
      return { tab: 'catalog', portal: 'user', userMode: 'signin', bookId: null };
    case 'my-library':
    case 'patron':
      return { tab: 'patron', portal: 'user', userMode: 'signin', bookId: null };
    case 'community':
    case 'spaces':
    case 'clubs':
      return { tab: 'community', portal: 'user', userMode: 'signin', bookId: null };
    case 'kiosk':
      return { tab: 'kiosk', portal: 'user', userMode: 'signin', bookId: null };
    case 'academic':
    case 'reserves':
    case 'theses':
      return { tab: 'academic', portal: 'user', userMode: 'signin', bookId: null };
    case 'desk':
      return { tab: 'desk', portal: 'admin', userMode: 'signin', bookId: null };
    case 'analytics':
      return { tab: 'analytics', portal: 'admin', userMode: 'signin', bookId: null };
    case 'login':
    case 'user-login':
    case 'auth':
      return { tab: 'auth', portal: 'user', userMode: 'signin', bookId: null };
    case 'register':
      return { tab: 'auth', portal: 'user', userMode: 'signup', bookId: null };
    case 'forgot-password':
      return { tab: 'auth', portal: 'user', userMode: 'forgot', bookId: null };
    case 'reset-password':
      return { tab: 'auth', portal: 'user', userMode: 'recovery', bookId: null };
    case 'admin-login':
      return { tab: 'auth', portal: 'admin', userMode: 'signin', bookId: null };
    case 'connection':
      return { tab: 'auth', portal: 'connection', userMode: 'signin', bookId: null };
    default:
      return null;
  }
}

function buildHashForRoute(
  tab: NavTab,
  portal: AuthPortal,
  userMode: UserAuthMode,
  bookId: string | null = null
): string {
  if (tab === 'catalog' && bookId) return `#book/${bookId}`;
  if (tab === 'catalog') return '#catalog';
  if (tab === 'patron') return '#my-library';
  if (tab === 'community') return '#community';
  if (tab === 'kiosk') return '#kiosk';
  if (tab === 'academic') return '#academic';
  if (tab === 'desk') return '#desk';
  if (tab === 'analytics') return '#analytics';
  if (portal === 'admin') return '#admin-login';
  if (portal === 'connection') return '#connection';
  if (userMode === 'forgot') return '#forgot-password';
  if (userMode === 'recovery') return '#reset-password';
  return userMode === 'signup' ? '#register' : '#login';
}

function createService(): LibraryService {
  return isSupabaseConfigured()
    ? new SupabaseLibraryService()
    : new DemoLibraryService();
}

function AppContent() {
  const { lang, toggleLang, t } = useI18n();
  const initialRoute =
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : null;

  const [service, setService] = useState<LibraryService>(() => createService());
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute?.tab ?? 'catalog');
  const [authPortal, setAuthPortal] = useState<AuthPortal>(initialRoute?.portal ?? 'user');
  const [userAuthMode, setUserAuthMode] = useState<UserAuthMode>(
    initialRoute?.userMode ?? 'signin'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [darkTheme, setDarkTheme] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  });

  const [snapshot, setSnapshot] = useState<LibrarySnapshot | null>(null);
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [kpis, setKpis] = useState<LibraryKPIs | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<CatalogFilterState>({
    ...DEFAULT_CATALOG_FILTERS,
    page: 1,
    pageSize: 6,
  });
  const [remoteCatalogPage, setRemoteCatalogPage] = useState<{
    items: EnrichedBook[];
    totalMatches: number;
    durationMs: number;
    serverBacked: boolean;
  } | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(
    initialRoute?.bookId ?? null
  );
  const [bookFormTarget, setBookFormTarget] = useState<Book | null | undefined>(
    undefined
  );
  const [bookFormPrefill, setBookFormPrefill] = useState<BookFormPrefill | null>(null);
  const [pendingSuggestionId, setPendingSuggestionId] = useState<string | null>(null);
  const [pendingDonationId, setPendingDonationId] = useState<string | null>(null);
  const [knowledgeGraphTarget, setKnowledgeGraphTarget] = useState<EnrichedBook | null | undefined>(
    undefined
  );
  const [advisorModalOpen, setAdvisorModalOpen] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', darkTheme);
    window.localStorage.setItem(THEME_STORAGE_KEY, darkTheme ? 'dark' : 'light');
  }, [darkTheme]);

  const navigateTo = useCallback(
    (tab: NavTab, portal: AuthPortal = authPortal, userMode: UserAuthMode = userAuthMode) => {
      setActiveTab(tab);
      setAuthPortal(portal);
      setUserAuthMode(userMode);
      setMobileMenuOpen(false);
      if (tab !== 'catalog') setSelectedBookId(null);
      if (typeof window !== 'undefined') {
        const nextHash = buildHashForRoute(tab, portal, userMode, tab === 'catalog' ? null : null);
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
      }
    },
    [authPortal, userAuthMode]
  );

  const selectCatalogBook = useCallback(
    (bookId: string | null) => {
      setSelectedBookId(bookId);
      if (typeof window !== 'undefined' && activeTab === 'catalog') {
        const nextHash = buildHashForRoute('catalog', authPortal, userAuthMode, bookId);
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
      }
    },
    [activeTab, authPortal, userAuthMode]
  );

  const openAuthPage = useCallback(
    (portal: AuthPortal = 'user', userMode: UserAuthMode = 'signin') => {
      setSelectedBookId(null);
      navigateTo('auth', portal, userMode);
    },
    [navigateTo]
  );

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash;
      if (!h || h === '#') {
        setActiveTab('catalog');
        setSelectedBookId(null);
        setMobileMenuOpen(false);
        return;
      }
      const parsed = parseHashRoute(h);
      if (parsed) {
        setActiveTab(parsed.tab);
        setAuthPortal(parsed.portal);
        setUserAuthMode(parsed.userMode);
        setSelectedBookId(parsed.bookId);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshAll = useCallback(
    async (svc: LibraryService = service) => {
      try {
        setLoadError(null);
        const [member, snap] = await Promise.all([
          svc.getCurrentMember(),
          svc.loadSnapshot(),
        ]);
        setCurrentMember(member);
        setSnapshot(snap);

        if (member && (member.role === 'librarian' || member.role === 'admin')) {
          const metrics = await svc.getKPIs();
          setKpis(metrics);
        } else {
          setKpis(null);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load library data.');
      } finally {
        setLoading(false);
      }
    },
    [service]
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Server-side paginated & semantic search query sync when connected to Supabase Live
  useEffect(() => {
    if (service.getMode() !== 'supabase' || !snapshot) {
      setRemoteCatalogPage(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      service
        .searchCatalogPage(filters)
        .then((res) => {
          if (active) setRemoteCatalogPage(res);
        })
        .catch(() => {
          if (active) setRemoteCatalogPage(null);
        });
    }, filters.query ? 180 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [service, filters, snapshot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (service.getMode() !== 'supabase') return;
    const sb = getSupabaseClient();
    if (!sb) return;

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setActiveTab('auth');
        setAuthPortal('user');
        setUserAuthMode('recovery');
        setSelectedBookId(null);
        void refreshAll(service);
        return;
      }
      if (
        event === 'SIGNED_IN' ||
        event === 'SIGNED_OUT' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        void refreshAll(service);
      }
    });

    // Live Supabase Realtime sync across open tabs
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void refreshAll(service);
      }, 400);
    };

    const channel = sb
      .channel('nalanda-live-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'books' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'copies' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'copy_condition_logs' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'book_reviews' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'book_suggestions' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suggestion_upvotes' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'study_spaces' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_bookings' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'library_events' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_rsvps' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_discussions' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'book_donations' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stocktake_audits' }, scheduleSync)
      .subscribe();

    return () => {
      subscription.unsubscribe();
      if (debounceTimer) clearTimeout(debounceTimer);
      void sb.removeChannel(channel);
    };
  }, [service, refreshAll]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab, authPortal]);

  const localEngine = useMemo(() => {
    if (!snapshot) return null;
    return new CatalogSearchEngine({
      books: snapshot.books,
      copies: snapshot.copies,
      members: snapshot.members,
      loans: snapshot.loans,
      reservations: snapshot.reservations,
      fines: snapshot.fines,
      reading_lists: snapshot.reading_lists,
      book_reviews: snapshot.book_reviews,
      book_suggestions: snapshot.book_suggestions,
      suggestion_upvotes: snapshot.suggestion_upvotes,
      authority_terms: snapshot.authority_terms,
      book_relations: snapshot.book_relations,
      notifications: snapshot.notifications,
      library_settings: snapshot.library_settings,
      audit_logs: snapshot.audit_logs,
    });
  }, [snapshot]);

  const facetOptions = useMemo(() => {
    return (
      localEngine?.getFacetOptions() ?? {
        genres: [],
        languages: [],
        formats: [],
        branches: [],
        yearBounds: { min: 1900, max: 2026 },
      }
    );
  }, [localEngine]);

  const searchResult = useMemo(() => {
    if (service.getMode() === 'supabase' && remoteCatalogPage) {
      return remoteCatalogPage;
    }
    if (!snapshot || !localEngine) {
      return { items: [] as EnrichedBook[], totalMatches: 0, durationMs: 0, serverBacked: false };
    }
    const localRes = localEngine.search(filters);
    return {
      ...localRes,
      serverBacked: false,
    };
  }, [service, remoteCatalogPage, snapshot, localEngine, filters]);

  const selectedEnrichedBook = useMemo(() => {
    if (!selectedBookId || !snapshot) return null;
    return (
      remoteCatalogPage?.items.find((e) => e.book.id === selectedBookId) ??
      snapshot.enrichedCatalog.find((e) => e.book.id === selectedBookId) ??
      localEngine?.getAll().find((e) => e.book.id === selectedBookId) ??
      null
    );
  }, [selectedBookId, snapshot, remoteCatalogPage, localEngine]);

  const relatedTitles = useMemo(() => {
    if (!selectedBookId || !localEngine) return [];
    return localEngine.getRelatedTitles(selectedBookId, 4);
  }, [selectedBookId, localEngine]);

  const bookmarkedIds = useMemo(
    () => new Set((snapshot?.reading_lists ?? []).map((r) => r.book_id)),
    [snapshot]
  );

  const shelfByBookId = useMemo(() => {
    const map = new Map<string, ReadingShelf>();
    for (const item of snapshot?.reading_lists ?? []) {
      map.set(item.book_id, (item.shelf ?? 'want_to_read') as ReadingShelf);
    }
    return map;
  }, [snapshot]);

  const unreadNotifCount = useMemo(
    () =>
      (snapshot?.notifications ?? []).filter(
        (n) => !n.is_read && n.member_id === currentMember?.id
      ).length,
    [snapshot, currentMember]
  );

  const isStaff =
    currentMember?.role === 'librarian' || currentMember?.role === 'admin';

  const handleReconnect = () => {
    const nextSvc = createService();
    setService(nextSvc);
    setLoading(true);
    refreshAll(nextSvc);
  };

  const openSuggestBookFlow = () => {
    if (!currentMember) {
      openAuthPage('user', 'signin');
      return;
    }
    navigateTo('patron');
    setTimeout(() => {
      document.getElementById('suggest-book-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  const openCatalogFromSuggestion = (sug: BookSuggestion) => {
    const digits = sug.isbn.replace(/[^0-9X]/gi, '');
    setBookFormPrefill({
      title: sug.title,
      authors: sug.authors ? sug.authors.split(',').map((s) => s.trim()).filter(Boolean) : [],
      isbn_13: digits.length === 13 ? digits : '',
      isbn_10: digits.length === 10 ? digits : '',
      synopsis: sug.notes,
    });
    setPendingSuggestionId(sug.id);
    setPendingDonationId(null);
    setBookFormTarget(null);
  };

  const openCatalogFromDonation = (don: BookDonation) => {
    const digits = don.isbn.replace(/[^0-9X]/gi, '');
    setBookFormPrefill({
      title: don.title,
      authors: don.authors ? don.authors.split(',').map((s) => s.trim()).filter(Boolean) : [],
      isbn_13: digits.length === 13 ? digits : '',
      isbn_10: digits.length === 10 ? digits : '',
      synopsis: don.condition_notes
        ? `Donated copy (${don.copy_condition}): ${don.condition_notes}`
        : '',
    });
    setPendingDonationId(don.id);
    setPendingSuggestionId(null);
    setBookFormTarget(null);
  };

  return (
    <div className="paper-canvas flex min-h-screen flex-col text-stone-900">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-50 rounded-lg bg-emerald-900 px-3 py-2 text-xs font-semibold text-white"
      >
        Skip to main content
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 shadow-[0_1px_12px_rgba(0,0,0,0.03)] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              aria-label="Go to Catalog home"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-900 to-teal-800 text-white shadow-sm transition hover:brightness-110 xl:h-10 xl:w-10"
            >
              <Library className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigateTo('catalog')}
                  className="whitespace-nowrap font-serif-display text-base font-bold tracking-tight text-stone-900 hover:text-emerald-900 xl:text-lg 2xl:text-xl"
                >
                  {snapshot?.library_settings.library_name ?? 'Nalanda Library'}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthPage('connection')}
                  title="Backend connection & Demo Sandbox settings"
                  className={`hidden shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition md:inline-flex ${
                    service.getMode() === 'supabase'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Database className="h-3 w-3" aria-hidden="true" />
                  {service.getMode() === 'supabase' ? 'Supabase Live' : 'Demo Sandbox'}
                </button>
              </div>
              <p className="hidden max-w-[230px] truncate text-[11px] text-stone-500 2xl:block">
                {snapshot?.library_settings.library_tagline ??
                  'Open Community Library · GitHub Pages + Supabase PostgreSQL'}
              </p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="hidden min-w-0 items-center gap-0.5 overflow-x-auto rounded-2xl border border-stone-200/80 bg-stone-100/80 p-1 lg:flex">
            {(
              [
                ['catalog', t('navCatalog'), BookMarked, true],
                ['patron', t('navPatron'), UserCircle2, true],
                ['community', t('navCommunity'), Users, true],
                ['kiosk', t('navKiosk'), ScanBarcode, true],
                ['academic', t('navAcademic'), GraduationCap, true],
                ['desk', t('navDesk'), Shield, isStaff],
                ['analytics', t('navAnalytics'), BarChart3, isStaff],
              ] as const
            )
              .filter(([, , , visible]) => visible)
              .map(([tabId, label, Icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => navigateTo(tabId)}
                  className={`relative inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1.5 text-[11.5px] font-semibold transition 2xl:gap-1.5 2xl:px-2.5 2xl:text-xs ${
                    activeTab === tabId
                      ? 'bg-emerald-900 text-white shadow-xs'
                      : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
                  }`}
                >
                  <Icon className="hidden h-3.5 w-3.5 2xl:block" aria-hidden="true" />
                  {label}
                  {tabId === 'patron' && unreadNotifCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-stone-950">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>
              ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label={t('commandPaletteTitle')}
              title={`${t('commandPaletteTitle')} (Ctrl+K)`}
              className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 p-2 text-xs font-medium text-stone-600 shadow-2xs hover:bg-stone-100 sm:inline-flex 2xl:px-2.5 2xl:py-1.5"
            >
              <Search className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
              <span className="hidden 2xl:inline">{t('commandPaletteBtn')}</span>
              <kbd className="hidden rounded border border-stone-300 bg-white px-1 py-0.5 font-mono text-[10px] text-stone-500 2xl:inline">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label={lang === 'en' ? t('switchToHindi') : t('switchToEnglish')}
              title={lang === 'en' ? t('switchToHindi') : t('switchToEnglish')}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-white px-2 py-1.5 text-xs font-semibold text-stone-700 shadow-2xs hover:bg-stone-50 2xl:px-2.5 2xl:py-2"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
              <span>{lang === 'en' ? 'EN / हिं' : 'हिं / EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkTheme((v) => !v)}
              aria-label={darkTheme ? t('lightMode') : t('darkMode')}
              title={darkTheme ? t('lightMode') : t('darkMode')}
              className="shrink-0 rounded-xl border border-stone-200 bg-white p-1.5 text-stone-700 shadow-2xs hover:bg-stone-50 2xl:p-2"
            >
              {darkTheme ? (
                <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {currentMember ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    openAuthPage(
                      currentMember.role === 'admin' || currentMember.role === 'librarian'
                        ? 'admin'
                        : 'user'
                    )
                  }
                  className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 shadow-2xs hover:bg-stone-50 2xl:px-3 2xl:py-2"
                >
                  <UserCircle2 className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  <span className="max-w-28 truncate 2xl:max-w-40">
                    {currentMember.full_name} ({currentMember.role})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await service.signOut();
                    if (activeTab === 'desk' || activeTab === 'analytics') {
                      navigateTo('catalog');
                    }
                    await refreshAll();
                  }}
                  aria-label={t('signOut')}
                  title={t('signOut')}
                  className="hidden shrink-0 whitespace-nowrap items-center gap-1 rounded-xl border border-stone-200 bg-white p-1.5 text-xs font-semibold text-stone-700 shadow-2xs hover:bg-stone-50 sm:inline-flex 2xl:px-2.5 2xl:py-2"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only 2xl:not-sr-only">{t('signOut')}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthPage('user', 'signin')}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-2xs transition 2xl:gap-1.5 2xl:px-3 2xl:py-2 ${
                    activeTab === 'auth' && authPortal === 'user'
                      ? 'border-emerald-900 bg-emerald-900 text-white'
                      : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden 2xl:inline">{t('userLoginRegister')}</span>
                  <span className="2xl:hidden">{t('userLogin')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuthPage('admin', 'signin')}
                  className={`hidden shrink-0 whitespace-nowrap items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-2xs transition md:inline-flex 2xl:gap-1.5 2xl:px-3 2xl:py-2 ${
                    activeTab === 'auth' && authPortal === 'admin'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 text-emerald-900" aria-hidden="true" />
                  {t('adminLogin')}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile menu"
              aria-expanded={mobileMenuOpen}
              className="rounded-xl border border-stone-300 p-2 text-stone-700 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="flex flex-col gap-1 border-t border-stone-200 bg-white px-4 py-3 lg:hidden"
          >
            {(
              [
                ['catalog', t('navCatalog'), true],
                ['patron', t('navPatron'), true],
                ['community', t('navCommunity'), true],
                ['kiosk', t('navKiosk'), true],
                ['academic', t('navAcademic'), true],
                ['desk', t('navDesk'), isStaff],
                ['analytics', t('navAnalytics'), isStaff],
              ] as const
            )
              .filter(([, , visible]) => visible)
              .map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => navigateTo(tabId)}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                    activeTab === tabId
                      ? 'bg-emerald-900 text-white'
                      : 'text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            <div className="my-1 border-t border-stone-200 pt-2 flex flex-col gap-1">
              {!currentMember ? (
                <>
                  <button
                    type="button"
                    onClick={() => openAuthPage('user', 'signin')}
                    className="rounded-lg px-3 py-2 text-left text-sm font-medium text-stone-800 hover:bg-stone-100"
                  >
                    User Login / Register
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthPage('admin', 'signin')}
                    className="rounded-lg px-3 py-2 text-left text-sm font-medium text-stone-800 hover:bg-stone-100"
                  >
                    Admin Login
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await service.signOut();
                    navigateTo('catalog');
                    await refreshAll();
                  }}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Sign Out ({currentMember.full_name})
                </button>
              )}
              <button
                type="button"
                onClick={() => openAuthPage('connection')}
                className="rounded-lg px-3 py-2 text-left text-xs font-medium text-stone-600 hover:bg-stone-100"
              >
                Connection / Demo Sandbox ({service.getMode() === 'supabase' ? 'Supabase Live' : 'Demo Sandbox'})
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {loadError && (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            {loadError}
          </div>
        )}

        {loading || !snapshot ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-52 animate-pulse rounded-2xl border border-stone-200 bg-white"
              />
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'catalog' && (
              <CatalogPage
                items={searchResult.items}
                allCatalog={localEngine?.getAll() ?? snapshot.enrichedCatalog}
                totalMatches={searchResult.totalMatches}
                totalCatalogCount={
                  snapshot.books.filter((b) => filters.includeArchived || !b.is_archived)
                    .length
                }
                searchDurationMs={searchResult.durationMs}
                serverBacked={searchResult.serverBacked}
                filters={filters}
                facetOptions={facetOptions}
                exhibits={snapshot.library_exhibits ?? []}
                exhibitItems={snapshot.exhibit_items ?? []}
                subjectGuides={snapshot.subject_guides ?? []}
                loans={snapshot.loans ?? []}
                bookRelations={snapshot.book_relations ?? []}
                matchedAuthorities={
                  'matchedAuthorities' in searchResult
                    ? (searchResult as { matchedAuthorities?: AuthorityTerm[] }).matchedAuthorities
                    : []
                }
                opdsFeedUrl={
                  getRuntimeSupabaseConfig()?.url
                    ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/opds`
                    : undefined
                }
                opds2FeedUrl={
                  getRuntimeSupabaseConfig()?.url
                    ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/opds-v2`
                    : undefined
                }
                sruEndpointUrl={
                  getRuntimeSupabaseConfig()?.url
                    ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/sru`
                    : undefined
                }
                iiifChangeDiscoveryUrl={
                  getRuntimeSupabaseConfig()?.url
                    ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/iiif-change-discovery`
                    : undefined
                }
                mcpCatalogUrl={
                  getRuntimeSupabaseConfig()?.url
                    ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/mcp-catalog`
                    : undefined
                }
                currentMember={currentMember}
                bookmarkedBookIds={bookmarkedIds}
                onFiltersChange={setFilters}
                onSelectBook={(item) => selectCatalogBook(item.book.id)}
                onOpenKnowledgeGraph={(item) => setKnowledgeGraphTarget(item ?? null)}
                onOpenConversationalAdvisor={() => setAdvisorModalOpen(true)}
                onToggleBookmark={async (bookId) => {
                  if (!currentMember) {
                    openAuthPage('user', 'signin');
                    return;
                  }
                  const added = await service.toggleReadingList(bookId);
                  setSnapshot((prev) => {
                    if (!prev) return prev;
                    const exists = prev.reading_lists.some(
                      (r) => r.book_id === bookId && r.member_id === currentMember.id
                    );
                    const nextLists = added
                      ? exists
                        ? prev.reading_lists
                        : [
                            ...prev.reading_lists,
                            {
                              id:
                                typeof crypto !== 'undefined' && crypto.randomUUID
                                  ? crypto.randomUUID()
                                  : `rl-${bookId}-${Date.now()}`,
                              member_id: currentMember.id,
                              book_id: bookId,
                              shelf: 'want_to_read' as ReadingShelf,
                              created_at: new Date().toISOString(),
                            },
                          ]
                      : prev.reading_lists.filter(
                          (r) => !(r.book_id === bookId && r.member_id === currentMember.id)
                        );
                    return { ...prev, reading_lists: nextLists };
                  });
                }}
                onAddBook={
                  isStaff
                    ? () => {
                        setBookFormPrefill(null);
                        setPendingSuggestionId(null);
                        setPendingDonationId(null);
                        setBookFormTarget(null);
                      }
                    : undefined
                }
                onSuggestBook={openSuggestBookFlow}
                onSaveSearchAlert={async (input) => {
                  await service.saveSavedSearchAlert(input);
                  await refreshAll();
                }}
                onAskLibrarian={async (input) => {
                  await service.createReferenceTicket({
                    ...input,
                    memberName: currentMember?.full_name,
                  });
                  await refreshAll();
                }}
                globalAlertBanner={snapshot.library_settings.global_alert_banner ?? ''}
                oralHistories={snapshot.oral_histories ?? []}
                onTrackEresourceClick={(channel) => {
                  void service.trackEresourceOutboundClick(channel);
                }}
                cartBookIds={new Set((snapshot.book_cart_items ?? []).map((c) => c.book_id))}
                onToggleBookCart={async (bookId) => {
                  if (!currentMember) {
                    openAuthPage('user', 'signin');
                    return;
                  }
                  const exists = (snapshot.book_cart_items ?? []).some(
                    (c) => c.book_id === bookId && c.member_id === currentMember.id
                  );
                  if (exists) {
                    await service.removeFromBookCart(bookId);
                  } else {
                    await service.addToBookCart(bookId);
                  }
                  await refreshAll();
                }}
              />
            )}

            {activeTab === 'patron' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <PatronPortalPage
                  snapshot={snapshot}
                  currentMember={currentMember}
                  onOpenAuth={() => openAuthPage('user', 'signin')}
                  onSelectBook={(bookId) => {
                    navigateTo('catalog');
                    setTimeout(() => selectCatalogBook(bookId), 50);
                  }}
                  onRenewLoan={async (loanId) => {
                    await service.renewLoan(loanId);
                    await refreshAll();
                  }}
                  onCancelHold={async (reservationId) => {
                    await service.cancelHold(reservationId);
                    await refreshAll();
                  }}
                  onToggleHoldFreeze={async (reservationId, freeze, frozenUntil) => {
                    await service.toggleHoldFreeze(reservationId, freeze, frozenUntil);
                    await refreshAll();
                  }}
                  onDeleteSearchAlert={async (id) => {
                    await service.deleteSavedSearchAlert(id);
                    await refreshAll();
                  }}
                  onAskLibrarian={async (input) => {
                    await service.createReferenceTicket({
                      ...input,
                      memberName: currentMember?.full_name,
                    });
                    await refreshAll();
                  }}
                  onSetReadingShelf={async (bookId, shelf) => {
                    await service.setReadingListShelf(bookId, shelf);
                    setSnapshot((prev) => {
                      if (!prev || !currentMember) return prev;
                      if (shelf === null) {
                        return {
                          ...prev,
                          reading_lists: prev.reading_lists.filter(
                            (r) => !(r.book_id === bookId && r.member_id === currentMember.id)
                          ),
                        };
                      }
                      const existing = prev.reading_lists.find(
                        (r) => r.book_id === bookId && r.member_id === currentMember.id
                      );
                      const nextLists = existing
                        ? prev.reading_lists.map((r) =>
                            r.id === existing.id ? { ...r, shelf } : r
                          )
                        : [
                            ...prev.reading_lists,
                            {
                              id:
                                typeof crypto !== 'undefined' && crypto.randomUUID
                                  ? crypto.randomUUID()
                                  : `rl-${bookId}-${Date.now()}`,
                              member_id: currentMember.id,
                              book_id: bookId,
                              shelf,
                              created_at: new Date().toISOString(),
                            },
                          ];
                      return { ...prev, reading_lists: nextLists };
                    });
                  }}
                  onSaveBookReview={async (bookId, rating, reviewText) => {
                    await service.saveBookReview(bookId, rating, reviewText);
                    await refreshAll();
                  }}
                  onSavePatronNote={async (input) => {
                    await service.savePatronBookNote(input);
                    await refreshAll();
                  }}
                  onMarkNotificationRead={async (id) => {
                    await service.markNotificationRead(id);
                    setSnapshot((prev) =>
                      prev
                        ? {
                            ...prev,
                            notifications: prev.notifications.map((n) =>
                              n.id === id ? { ...n, is_read: true } : n
                            ),
                          }
                        : prev
                    );
                  }}
                  onSubmitFineUpiReference={async (fineId, upiRef) => {
                    await service.submitFineUpiReference(fineId, upiRef);
                    await refreshAll();
                  }}
                  onUpdateProfile={async (updates) => {
                    await service.updateOwnProfile(updates);
                    await refreshAll();
                  }}
                  onToggleChallengeSlot={async (challengeId, promptSlot, bookId) => {
                    await service.toggleChallengeEntry(challengeId, promptSlot, bookId);
                    await refreshAll();
                  }}
                  onSubmitSuggestion={async (input) => {
                    await service.submitBookSuggestion(input);
                    await refreshAll();
                  }}
                  onToggleSuggestionUpvote={async (suggestionId) => {
                    await service.toggleSuggestionUpvote(suggestionId);
                    await refreshAll();
                  }}
                  onLogReadingSession={async (input) => {
                    await service.logReadingSession(input);
                    await refreshAll();
                  }}
                  onLinkHouseholdMember={async (memberCode, role) => {
                    await service.linkHouseholdMember(memberCode, role);
                    await refreshAll();
                  }}
                  onRequestHomebound={async (input) => {
                    await service.requestHomeboundDelivery(input);
                    await refreshAll();
                  }}
                  onRegisterPasskey={async (credId, rpId, deviceLabel) => {
                    await service.registerWebAuthnCredential(credId, rpId, deviceLabel);
                    await refreshAll();
                  }}
                  onStageHoldFulfillment={async (reservationId, mode, lockerCode, curbsideBay) => {
                    await service.stageReservationFulfillment(reservationId, mode, lockerCode, curbsideBay);
                    await refreshAll();
                  }}
                  onMarkCurbsideArrived={async (reservationId, bay) => {
                    await service.markCurbsideArrived(reservationId, bay);
                    await refreshAll();
                  }}
                  onSaveConsent={async (purpose, granted) => {
                    await service.savePatronConsent(purpose, granted);
                    await refreshAll();
                  }}
                  onExecuteDpdpErasure={async () => {
                    const res = await service.executeDpdpErasure();
                    await refreshAll();
                    return res;
                  }}
                  onUpdateLoanClaimStatus={async (loanId, action, replacementFee) => {
                    await service.updateLoanClaimStatus(loanId, action, replacementFee);
                    await refreshAll();
                  }}
                  onCreateProxyAuthorization={async (input) => {
                    await service.createProxyAuthorization(input);
                    await refreshAll();
                  }}
                  onRevokeProxyAuthorization={async (id) => {
                    await service.revokeProxyAuthorization(id);
                    await refreshAll();
                  }}
                  onIssueVirtualCard={async () => {
                    await service.issueVirtualLibraryCard();
                    await refreshAll();
                  }}
                  onSaveNoticePrefs={async (prefs) => {
                    await service.updatePatronNoticePreferences(prefs);
                    await refreshAll();
                  }}
                  onPlaceBatchHoldGroup={async (bookIds) => {
                    await service.placeBatchHoldGroup(bookIds);
                    await refreshAll();
                  }}
                  onBookMemoryLab={async (input) => {
                    await service.bookMemoryLabStation(input);
                    await refreshAll();
                  }}
                  onRequestAltFormat={async (input) => {
                    await service.requestAlternativeFormat(input);
                    await refreshAll();
                  }}
                  onSelfRenewEcard={async () => {
                    await service.selfRenewEcard();
                    await refreshAll();
                  }}
                  onSetReservationExpiry={async (reservationId, expiresAt) => {
                    await service.setReservationPatronExpiry(reservationId, expiresAt);
                    await refreshAll();
                  }}
                  onDeleteReview={async (reviewId) => {
                    await service.deleteBookReview(reviewId);
                    await refreshAll();
                  }}
                  onRemoveFromCart={async (bookId) => {
                    await service.removeFromBookCart(bookId);
                    await refreshAll();
                  }}
                  onToggleHidePatronName={async (hide) => {
                    await service.toggleHidePatronNamePreference(hide);
                    await refreshAll();
                  }}
                />
              </Suspense>
            )}

            {activeTab === 'community' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <CommunityPage
                  currentMember={currentMember}
                  books={snapshot.books}
                  studySpaces={snapshot.study_spaces}
                  spaceBookings={snapshot.space_bookings}
                  spaceSlotAvailability={snapshot.space_slot_availability}
                  libraryEvents={snapshot.library_events}
                  eventRsvps={snapshot.event_rsvps}
                  eventRsvpCounts={snapshot.event_rsvp_counts}
                  clubDiscussions={snapshot.club_discussions}
                  bookDonations={snapshot.book_donations}
                  libraryHolidays={snapshot.library_holidays ?? []}
                  appointments={snapshot.librarian_appointments ?? []}
                  onBookAppointment={async (input) => {
                    await service.bookLibrarianAppointment(input);
                    await refreshAll();
                  }}
                  onUpdateAppointmentStatus={async (id, status) => {
                    await service.updateAppointmentStatus(id, status);
                    await refreshAll();
                  }}
                  onLoadAvailability={(date) => service.loadSpaceAvailability(date)}
                  onBookSpace={async (input) => {
                    await service.bookStudySpace(input);
                    await refreshAll();
                  }}
                  onBookSpaceSeries={async (input) => {
                    await service.bookStudySpaceSeries(input);
                    await refreshAll();
                  }}
                  onCancelBooking={async (bookingId) => {
                    await service.cancelStudyBooking(bookingId);
                    await refreshAll();
                  }}
                  onCheckInSpace={async (spaceCode, bookingId) => {
                    await service.checkInStudySpace(spaceCode, bookingId);
                    await refreshAll();
                  }}
                  onReleaseStaleBookings={async () => {
                    const count = await service.releaseStaleSpaceBookings();
                    await refreshAll();
                    return count;
                  }}
                  onCreateEvent={async (input) => {
                    await service.createLibraryEvent(input);
                    await refreshAll();
                  }}
                  onRsvpEvent={async (eventId, cancel) => {
                    await service.rsvpLibraryEvent(eventId, cancel);
                    await refreshAll();
                  }}
                  onPostDiscussion={async (eventId, message) => {
                    await service.postClubDiscussion(eventId, message);
                    await refreshAll();
                  }}
                  onSubmitDonation={async (input) => {
                    await service.submitBookDonation(input);
                    await refreshAll();
                  }}
                  onSelectBook={(bookId) => {
                    navigateTo('catalog');
                    setTimeout(() => selectCatalogBook(bookId), 50);
                  }}
                  onOpenAuth={() => openAuthPage('user', 'signin')}
                />
              </Suspense>
            )}

            {activeTab === 'desk' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <LibrarianAdminPage
                  snapshot={snapshot}
                  currentMember={currentMember}
                  useSupabaseStorage={service.getMode() === 'supabase'}
                  onOpenBookForm={(book) => {
                    setBookFormPrefill(null);
                    setPendingSuggestionId(null);
                    setPendingDonationId(null);
                    setBookFormTarget(book);
                  }}
                  onOpenAdminLogin={() => openAuthPage('admin', 'signin')}
                  onSaveBook={async (book) => {
                    await service.upsertBook(book);
                    await refreshAll();
                  }}
                  onSaveCopy={async (copy) => {
                    await service.upsertCopy(copy);
                    await refreshAll();
                  }}
                  onDeleteCopy={async (copyId) => {
                    await service.deleteCopy(copyId);
                    await refreshAll();
                  }}
                  onCheckout={async (input) => {
                    await service.checkoutCopy(input);
                    await refreshAll();
                  }}
                  onReturn={async (copyId) => {
                    const res = await service.returnCopy(copyId);
                    await refreshAll();
                    return { assignedHoldMemberId: res.assignedHold?.member_id };
                  }}
                  onApproveRequest={async (loanId) => {
                    await service.approveBorrowRequest(loanId);
                    await refreshAll();
                  }}
                  onRejectRequest={async (loanId, reason) => {
                    await service.rejectBorrowRequest(loanId, reason);
                    await refreshAll();
                  }}
                  onUpdateMember={async (memberId, updates) => {
                    await service.updateMemberAdmin(memberId, updates);
                    await refreshAll();
                  }}
                  onRecordPayment={async (fineId, amount, notes) => {
                    await service.recordFinePayment(fineId, amount, notes);
                    await refreshAll();
                  }}
                  onWaiveFine={async (fineId, notes) => {
                    await service.waiveFine(fineId, notes);
                    await refreshAll();
                  }}
                  onRunOverdueScan={async () => {
                    const res = await service.runOverdueScan();
                    await refreshAll();
                    return res;
                  }}
                  onUpdateSuggestion={async (suggestionId, status, staffNotes) => {
                    await service.updateSuggestionStatus(suggestionId, status, staffNotes);
                    await refreshAll();
                  }}
                  onCatalogSuggestion={openCatalogFromSuggestion}
                  onUpdateDonationStatus={async (donationId, status, staffNotes) => {
                    await service.updateBookDonationStatus(donationId, status, staffNotes);
                    await refreshAll();
                  }}
                  onCatalogDonation={openCatalogFromDonation}
                  onSaveStocktakeAudit={async (input) => {
                    await service.saveStocktakeAudit(input);
                    await refreshAll();
                  }}
                  onRecordCopyDamageClaim={async (input) => {
                    await service.recordCopyDamageClaim(input);
                    await refreshAll();
                  }}
                  onBlockSpaceMaintenance={async (input) => {
                    await service.blockStudySpaceMaintenance(input);
                    await refreshAll();
                  }}
                  onCreatePurchaseOrder={async (input) => {
                    await service.createPurchaseOrder(input);
                    await refreshAll();
                  }}
                  onReceivePurchaseOrder={async (poId) => {
                    await service.receivePurchaseOrder(poId);
                    await refreshAll();
                  }}
                  onCreateSerialSubscription={async (input) => {
                    await service.createSerialSubscription(input);
                    await refreshAll();
                  }}
                  onReceiveSerialIssue={async (issueId) => {
                    await service.receiveSerialIssue(issueId);
                    await refreshAll();
                  }}
                  onReturnEquipment={async (equipmentId) => {
                    await service.returnEquipment(equipmentId);
                    await refreshAll();
                  }}
                  onCreateExhibit={async (input) => {
                    await service.createLibraryExhibit(input);
                    await refreshAll();
                  }}
                  onSaveBookRelation={async (input) => {
                    await service.saveBookRelation(input);
                    await refreshAll();
                  }}
                  onSaveAuthorityTerm={async (input) => {
                    await service.saveAuthorityTerm(input);
                    await refreshAll();
                  }}
                  sushiEndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/sushi-counter`
                      : undefined
                  }
                  onReturnCopyWithBranch={async (copyId, returnBranch) => {
                    const res = await service.returnCopyWithBranch(copyId, returnBranch);
                    await refreshAll();
                    return res;
                  }}
                  onStageMarcRecords={async (filename, rawFormat, records) => {
                    const batch = await service.stageMarcRecords(filename, rawFormat, records);
                    await refreshAll();
                    return batch;
                  }}
                  onSaveErmLicense={async (input) => {
                    const lic = await service.saveErmLicense(input);
                    await refreshAll();
                    return lic;
                  }}
                  onImportKbartHoldings={async (licenseId, rows) => {
                    const count = await service.importKbartHoldings(licenseId, rows);
                    await refreshAll();
                    return count;
                  }}
                  onRunPremisAudit={async () => {
                    const res = await service.runPremisFixityAudit();
                    await refreshAll();
                    return res;
                  }}
                  onVerifyMarrakeshMember={async (memberId, docNote) => {
                    const m = await service.verifyMarrakeshMember(memberId, docNote);
                    await refreshAll();
                    return m;
                  }}
                  onUpdateHomeboundStatus={async (deliveryId, status) => {
                    const d = await service.updateHomeboundStatus(deliveryId, status);
                    await refreshAll();
                    return d;
                  }}
                  onUpdateMakerspaceJobStatus={async (jobId, status) => {
                    const j = await service.updateMakerspaceJobStatus(jobId, status);
                    await refreshAll();
                    return j;
                  }}
                  onSaveOralHistory={async (input) => {
                    const oh = await service.saveOralHistory(input);
                    await refreshAll();
                    return oh;
                  }}
                  onSaveArchivalEadNode={async (input) => {
                    const node = await service.saveArchivalEadNode(input);
                    await refreshAll();
                    return node;
                  }}
                  onReplyReferenceTicket={async (ticketId, staffReply, status) => {
                    await service.replyReferenceTicket(ticketId, staffReply, status);
                    await refreshAll();
                  }}
                  onSaveSubjectGuide={async (input) => {
                    await service.saveSubjectGuide(input);
                    await refreshAll();
                  }}
                  onSaveWebArchiveQa={async (input) => {
                    await service.saveWebArchiveQa(input);
                    await refreshAll();
                  }}
                  onBatchUpdateMemberStatus={async (memberIds, status) => {
                    const count = await service.batchUpdateMemberStatus(memberIds, status);
                    await refreshAll();
                    return count;
                  }}
                  onBatchUpdateCopies={async (copyIds, patch) => {
                    const count = await service.batchUpdateCopies(copyIds, patch);
                    await refreshAll();
                    return count;
                  }}
                  onSaveLibraryHoliday={async (input) => {
                    await service.saveLibraryHoliday(input);
                    await refreshAll();
                  }}
                  onDeleteLibraryHoliday={async (id) => {
                    await service.deleteLibraryHoliday(id);
                    await refreshAll();
                  }}
                  onLogEquipmentMaintenance={async (input) => {
                    await service.logEquipmentMaintenance(input);
                    await refreshAll();
                  }}
                  onSaveNoticeTemplate={async (input) => {
                    await service.saveNoticeTemplate(input);
                    await refreshAll();
                  }}
                  onReviewEmbargoRequest={async (id, status, reviewerNotes, expiresAt) => {
                    await service.reviewRepositoryAccessRequest(id, status, reviewerNotes, expiresAt);
                    await refreshAll();
                  }}
                  onUpdateAppointmentStatus={async (id, status) => {
                    await service.updateAppointmentStatus(id, status);
                    await refreshAll();
                  }}
                  onCreateAcquisitionClaim={async (input) => {
                    await service.createAcquisitionClaim(input);
                    await refreshAll();
                  }}
                  onStageHoldFulfillment={async (reservationId, mode, lockerCode, curbsideBay) => {
                    await service.stageReservationFulfillment(reservationId, mode, lockerCode, curbsideBay);
                    await refreshAll();
                  }}
                  onIssueItemRecall={async (loanId, reason) => {
                    await service.issueItemRecall(loanId, reason);
                    await refreshAll();
                  }}
                  onRecordCirculationOverride={async (input) => {
                    await service.recordCirculationOverride(input);
                    await refreshAll();
                  }}
                  onUpdateReadingRoomCallStatus={async (id, status, tableAssignment) => {
                    await service.updateReadingRoomCallStatus(id, status, tableAssignment);
                    await refreshAll();
                  }}
                  onUpdateLoanClaimStatus={async (loanId, action, replacementFee) => {
                    await service.updateLoanClaimStatus(loanId, action, replacementFee);
                    await refreshAll();
                  }}
                  onMoveHoldTarget={async (reservationId, targetBookId, targetCopyId) => {
                    await service.moveHoldTarget(reservationId, targetBookId, targetCopyId);
                    await refreshAll();
                  }}
                  onOpenPosShift={async (input) => {
                    await service.openPosShift(input);
                    await refreshAll();
                  }}
                  onClosePosShift={async (id, actualCountedCash, notes) => {
                    await service.closePosShift(id, actualCountedCash, notes);
                    await refreshAll();
                  }}
                  onExecuteFiscalRollover={async (targetYear, rolloverEncumbrances, carryOverPct, inflationPct) => {
                    await service.executeFiscalYearRollover(targetYear, rolloverEncumbrances, carryOverPct, inflationPct);
                    await refreshAll();
                  }}
                  onSoftDeleteBook={async (bookId) => {
                    await service.softDeleteBook(bookId);
                    await refreshAll();
                  }}
                  onRestoreDeletedBook={async (bookId) => {
                    await service.restoreDeletedBook(bookId);
                    await refreshAll();
                  }}
                  onRecordConservationTreatment={async (input) => {
                    await service.recordConservationTreatment(input);
                    await refreshAll();
                  }}
                  onLogLinkRotAudit={async (input) => {
                    await service.logLinkRotAudit(input);
                    await refreshAll();
                  }}
                  onUpdateArticleRequestStatus={async (id, status, scanUrl) => {
                    await service.updateArticleRequestStatus(id, status, scanUrl);
                    await refreshAll();
                  }}
                  onFulfillBatchHold={async (reservationId) => {
                    const count = await service.fulfillBatchHoldWinner(reservationId);
                    await refreshAll();
                    return count;
                  }}
                  onPseudonymizeLoans={async () => {
                    const count = await service.pseudonymizeClosedLoans();
                    await refreshAll();
                    return count;
                  }}
                  onRecordIncident={async (input) => {
                    await service.recordPatronIncident(input);
                    await refreshAll();
                  }}
                  onSaveHandover={async (input) => {
                    await service.saveShiftHandover(input);
                    await refreshAll();
                  }}
                  onAdvanceTrain={async (id) => {
                    await service.advancePreservationTrain(id);
                    await refreshAll();
                  }}
                  onSaveBulkProfile={async (input) => {
                    await service.saveBulkEditProfile(input);
                    await refreshAll();
                  }}
                  onAdvanceRouting={async (id) => {
                    await service.advanceSerialRoutingHolder(id);
                    await refreshAll();
                  }}
                  onSaveConspectus={async (input) => {
                    await service.saveConspectusEntry(input);
                    await refreshAll();
                  }}
                  onSaveRiskEntry={async (input) => {
                    await service.saveRiskRegisterEntry(input);
                    await refreshAll();
                  }}
                  onResolveRisk={async (id, status) => {
                    await service.resolveRiskEntry(id, status);
                    await refreshAll();
                  }}
                  onConsumeDpBudget={async (epsilon) => {
                    await service.consumeAnalyticsDpBudget(epsilon);
                    await refreshAll();
                  }}
                  onSendEmailReceipt={async (input) => {
                    await service.dispatchCirculationReceipt(input);
                    await refreshAll();
                  }}
                  onSaveArmRecord={async (input) => {
                    await service.saveArmRemediationRecord(input);
                    await refreshAll();
                  }}
                  onSaveEbaAllocation={async (input) => {
                    await service.saveEbaAllocation(input);
                    await refreshAll();
                  }}
                  onSelectEbaPermanent={async (id) => {
                    await service.selectEbaPermanentTitle(id);
                    await refreshAll();
                  }}
                  onUpdateSettings={async (patch) => {
                    await service.updateSettings(patch);
                    await refreshAll();
                  }}
                />
              </Suspense>
            )}

            {activeTab === 'kiosk' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <KioskPage
                  snapshot={snapshot}
                  currentMember={currentMember}
                  ncipEndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/ncip`
                      : undefined
                  }
                  onKioskCheckout={async (memberCode, copyBarcode) => {
                    const loan = await service.kioskCheckout(memberCode, copyBarcode);
                    await refreshAll();
                    return loan;
                  }}
                  onCheckoutEquipment={async (equipmentId) => {
                    await service.checkoutEquipment(equipmentId);
                    await refreshAll();
                  }}
                  onSignEquipmentWaiver={async (equipmentId, signerName, signatureDataUrl) => {
                    const res = await service.signEquipmentWaiver(
                      equipmentId,
                      signerName,
                      signatureDataUrl
                    );
                    await refreshAll();
                    return res;
                  }}
                  onSubmitMakerspaceJob={async (input) => {
                    const res = await service.submitMakerspaceJob(input);
                    await refreshAll();
                    return res;
                  }}
                  onRegisterPasskey={async (credId, rpId, deviceLabel) => {
                    const res = await service.registerWebAuthnCredential(
                      credId,
                      rpId,
                      deviceLabel
                    );
                    await refreshAll();
                    return res;
                  }}
                  onOpenAuth={() => openAuthPage('user', 'signin')}
                />
              </Suspense>
            )}

            {activeTab === 'academic' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <AcademicCommonsPage
                  snapshot={snapshot}
                  currentMember={currentMember}
                  oaiPmhEndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/oai-pmh`
                      : undefined
                  }
                  iso18626EndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/iso-18626`
                      : undefined
                  }
                  signpostingEndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/signposting`
                      : undefined
                  }
                  coarNotifyEndpointUrl={
                    getRuntimeSupabaseConfig()?.url
                      ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/coar-notify`
                      : undefined
                  }
                  onSelectBook={(bookId) => {
                    navigateTo('catalog');
                    setTimeout(() => selectCatalogBook(bookId), 50);
                  }}
                  onCreateCourseReserve={async (input) => {
                    await service.createCourseWithReserve(input);
                    await refreshAll();
                  }}
                  onRolloverCourse={async (courseId, newTerm, archiveSource) => {
                    await service.rolloverCourseReserve(courseId, newTerm, archiveSource);
                    await refreshAll();
                  }}
                  onIncrementRepoMetric={async (repoItemId, metric) => {
                    await service.incrementRepoMetric(repoItemId, metric);
                    await refreshAll();
                  }}
                  onDispatchCoarNotify={async (input) => {
                    await service.dispatchCoarNotifyOffer(input);
                    await refreshAll();
                  }}
                  onRequestEmbargoAccess={async (input) => {
                    await service.requestEmbargoedRepositoryAccess(input);
                    await refreshAll();
                  }}
                  onPublishRepositoryVersion={async (input) => {
                    await service.publishRepositoryVersion(input);
                    await refreshAll();
                  }}
                  onUpdateRepositoryRetraction={async (id, status, noticeUrl) => {
                    await service.updateRepositoryRetractionStatus(id, status, noticeUrl);
                    await refreshAll();
                  }}
                  onTombstoneRepositoryItem={async (id, reason) => {
                    await service.tombstoneRepositoryItem(id, reason);
                    await refreshAll();
                  }}
                  onSubmitRepositoryItem={async (input) => {
                    await service.submitRepositoryItem(input);
                    await refreshAll();
                  }}
                  onReviewRepositoryItem={async (id, status) => {
                    await service.reviewRepositoryItem(id, status);
                    await refreshAll();
                  }}
                  onUpdateRepositoryReviewDecision={async (id, status, reviewerName, reviewerNotes) => {
                    await service.updateRepositoryReviewDecision(id, status, reviewerName, reviewerNotes);
                    await refreshAll();
                  }}
                  onSubmitIllRequest={async (input) => {
                    await service.submitIllRequest(input);
                    await refreshAll();
                  }}
                  onUpdateIllStatus={async (id, status) => {
                    await service.updateIllStatus(id, status);
                    await refreshAll();
                  }}
                  onUpdateRepositoryStmEndorsement={async (id, input) => {
                    await service.updateRepositoryStmAndEndorsement(id, input);
                    await refreshAll();
                  }}
                  onCreatePrismaCandidate={async (input) => {
                    await service.createPrismaCandidate(input);
                    await refreshAll();
                  }}
                  onUpdatePrismaStage={async (id, stage, exclusionReason) => {
                    await service.updatePrismaStage(id, stage, exclusionReason);
                    await refreshAll();
                  }}
                  onUpdateRepositoryJavMetadata={async (id, input) => {
                    await service.updateRepositoryJavMetadata(id, input);
                    await refreshAll();
                  }}
                  onJoinCommunity={async (slug) => {
                    await service.joinCollectionCommunity(slug);
                    await refreshAll();
                  }}
                  onOpenAuth={() => openAuthPage('user', 'signin')}
                />
              </Suspense>
            )}

            {activeTab === 'analytics' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <AnalyticsDashboardPage
                  snapshot={snapshot}
                  kpis={
                    kpis ??
                    computeLibraryKPIs({
                      ...snapshot,
                      audit_logs: snapshot.audit_logs,
                    })
                  }
                  currentMember={currentMember}
                  onOpenAdminLogin={() => openAuthPage('admin', 'signin')}
                  onBulkImportBooks={async (entries) => {
                    const count = await service.bulkImportBooks(entries);
                    await refreshAll();
                    return count;
                  }}
                  onUpdateSettings={async (next: Partial<LibrarySettings>) => {
                    await service.updateSettings(next);
                    await refreshAll();
                  }}
                />
              </Suspense>
            )}

            {activeTab === 'auth' && (
              <Suspense
                fallback={
                  <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
                }
              >
                <AuthPage
                  portal={authPortal}
                  userMode={userAuthMode}
                  mode={service.getMode()}
                  currentMember={currentMember}
                  onChangePortal={(portal) => navigateTo('auth', portal, userAuthMode)}
                  onChangeUserMode={(userMode) => navigateTo('auth', 'user', userMode)}
                  onBackToCatalog={() => navigateTo('catalog')}
                  onNavigateAfterLogin={(targetTab) => navigateTo(targetTab)}
                  onSignInPassword={async (email, pw) => {
                    const member = await service.signInWithPassword(email, pw);
                    await refreshAll();
                    return member;
                  }}
                  onSignUpPassword={async (email, pw, name) => {
                    const outcome = await service.signUpWithPassword(email, pw, name);
                    if (outcome.sessionCreated) {
                      await refreshAll();
                    }
                    return outcome;
                  }}
                  onResendConfirmation={async (email) => {
                    await service.resendSignupConfirmation(email);
                  }}
                  onRequestPasswordReset={async (email) => {
                    await service.requestPasswordReset(email);
                  }}
                  onUpdatePassword={async (newPw) => {
                    await service.updateAccountPassword(newPw);
                    await refreshAll();
                  }}
                  onSignInGitHub={async () => {
                    await service.signInWithGitHubOAuth();
                    await refreshAll();
                  }}
                  onSignOut={async () => {
                    await service.signOut();
                    await refreshAll();
                  }}
                  onSwitchDemoRole={(memberId) => {
                    service.switchDemoRole?.(memberId);
                    refreshAll();
                  }}
                  onResetDemoData={() => {
                    service.resetDemoData?.();
                    refreshAll();
                  }}
                  onConnectionChanged={handleReconnect}
                />
              </Suspense>
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <Suspense fallback={null}>
        <BookDetailModal
          item={selectedEnrichedBook}
          relatedTitles={relatedTitles}
          allCatalog={localEngine?.getAll() ?? snapshot?.enrichedCatalog ?? []}
          iiifManifestEndpointUrl={
            getRuntimeSupabaseConfig()?.url
              ? `${getRuntimeSupabaseConfig()!.url}/functions/v1/iiif-manifest`
              : undefined
          }
          workSiblings={
            selectedEnrichedBook?.book.work_group_id
              ? (localEngine?.getAll() ?? []).filter(
                  (e) =>
                    e.book.id !== selectedEnrichedBook.book.id &&
                    e.book.work_group_id === selectedEnrichedBook.book.work_group_id
                )
              : []
          }
          reviews={snapshot?.book_reviews ?? []}
          currentMember={currentMember}
          currentShelf={
            selectedEnrichedBook ? (shelfByBookId.get(selectedEnrichedBook.book.id) ?? null) : null
          }
          patronNote={
            selectedEnrichedBook && currentMember
              ? (snapshot?.patron_book_notes ?? []).find(
                  (n) => n.book_id === selectedEnrichedBook.book.id && n.member_id === currentMember.id
                ) ?? null
              : null
          }
          activeCdlLoan={
            selectedEnrichedBook && currentMember
              ? (snapshot?.cdl_loans ?? []).find(
                  (c) =>
                    c.book_id === selectedEnrichedBook.book.id &&
                    c.member_id === currentMember.id &&
                    c.status === 'Active'
                ) ?? null
              : null
          }
          hasActiveLoan={Boolean(
            currentMember &&
              selectedEnrichedBook &&
              snapshot?.loans.some(
                (l) =>
                  l.book_id === selectedEnrichedBook.book.id &&
                  l.member_id === currentMember.id &&
                  (l.status === 'Active' || l.status === 'Overdue')
              )
          )}
          hasPendingRequest={Boolean(
            currentMember &&
              selectedEnrichedBook &&
              snapshot?.loans.some(
                (l) =>
                  l.book_id === selectedEnrichedBook.book.id &&
                  l.member_id === currentMember.id &&
                  l.status === 'Pending'
              )
          )}
          hasActiveHold={Boolean(
            currentMember &&
              selectedEnrichedBook &&
              snapshot?.reservations.some(
                (r) =>
                  r.book_id === selectedEnrichedBook.book.id &&
                  r.member_id === currentMember.id &&
                  (r.status === 'Queued' || r.status === 'ReadyForPickup')
              )
          )}
          onClose={() => selectCatalogBook(null)}
          onSelectRelated={(rel) => selectCatalogBook(rel.book.id)}
          onSetReadingShelf={async (bookId, shelf) => {
            await service.setReadingListShelf(bookId, shelf);
            setSnapshot((prev) => {
              if (!prev || !currentMember) return prev;
              if (shelf === null) {
                return {
                  ...prev,
                  reading_lists: prev.reading_lists.filter(
                    (r) => !(r.book_id === bookId && r.member_id === currentMember.id)
                  ),
                };
              }
              const existing = prev.reading_lists.find(
                (r) => r.book_id === bookId && r.member_id === currentMember.id
              );
              const nextLists = existing
                ? prev.reading_lists.map((r) => (r.id === existing.id ? { ...r, shelf } : r))
                : [
                    ...prev.reading_lists,
                    {
                      id:
                        typeof crypto !== 'undefined' && crypto.randomUUID
                          ? crypto.randomUUID()
                          : `rl-${bookId}-${Date.now()}`,
                      member_id: currentMember.id,
                      book_id: bookId,
                      shelf,
                      created_at: new Date().toISOString(),
                    },
                  ];
              return { ...prev, reading_lists: nextLists };
            });
          }}
          onSavePatronNote={async (input) => {
            await service.savePatronBookNote(input);
            await refreshAll();
          }}
          onSaveReview={async (bookId, rating, reviewText, extras) => {
            await service.saveBookReview(bookId, rating, reviewText, extras);
            await refreshAll();
          }}
          onDeleteReview={async (reviewId) => {
            await service.deleteBookReview(reviewId);
            await refreshAll();
          }}
          onSubmitBorrowRequest={async (bookId, notes) => {
            await service.submitBorrowRequest(bookId, notes);
            await refreshAll();
          }}
          onPlaceHold={async (bookId, patronExpiresAt) => {
            const res = await service.placeHold(bookId);
            if (patronExpiresAt) {
              await service.setReservationPatronExpiry(res.reservation.id, patronExpiresAt);
            }
            await refreshAll();
          }}
          onRecordInHouseUse={async (bookId) => {
            const count = await service.recordInHouseBookUse(bookId);
            await refreshAll();
            return count;
          }}
          onAcquireCdlSeat={async (bookId) => {
            await service.acquireCdlSeat(bookId);
            await refreshAll();
          }}
          onReleaseCdlSeat={async (bookId) => {
            await service.releaseCdlSeat(bookId);
            await refreshAll();
          }}
          onRecordPdaPreview={async (bookId) => {
            const res = await service.recordPdaPreview(bookId);
            await refreshAll();
            return res;
          }}
          webAnnotations={snapshot?.web_annotations ?? []}
          onSaveWebAnnotation={async (input) => {
            const saved = await service.saveWebAnnotation(input);
            await refreshAll();
            return saved;
          }}
          onOpenKnowledgeGraph={(item) => setKnowledgeGraphTarget(item)}
          onRequestReadingRoomCall={async (input) => {
            await service.createReadingRoomCall(input);
            await refreshAll();
          }}
          onIssueItemRecall={async (loanId, reason) => {
            await service.issueItemRecall(loanId, reason);
            await refreshAll();
          }}
          allLoans={snapshot?.loans ?? []}
          onPlaceGroupHold={async (workGroupId, bookIds) => {
            await service.placeGroupHold(workGroupId, bookIds);
            await refreshAll();
          }}
          onCreateArticleRequest={async (input) => {
            await service.createArticleRequest(input);
            await refreshAll();
          }}
          activeBookLoanId={
            selectedEnrichedBook
              ? (snapshot?.loans.find(
                  (l) =>
                    l.book_id === selectedEnrichedBook.book.id &&
                    (l.status === 'Active' || l.status === 'Overdue') &&
                    l.member_id !== currentMember?.id
                )?.id ?? null)
              : null
          }
          onEditBook={(item) => {
            setBookFormPrefill(null);
            setPendingSuggestionId(null);
            setBookFormTarget(item.book);
          }}
          onOpenAuth={() => openAuthPage('user', 'signin')}
        />

        <BookFormModal
          isOpen={bookFormTarget !== undefined}
          initialBook={bookFormTarget ?? null}
          initialPrefill={bookFormPrefill}
          existingBooks={snapshot?.books ?? []}
          useSupabaseStorage={service.getMode() === 'supabase'}
          onClose={() => {
            setBookFormTarget(undefined);
            setBookFormPrefill(null);
            setPendingSuggestionId(null);
            setPendingDonationId(null);
          }}
          onSave={async (book, initialCopies) => {
            const saved = await service.upsertBookWithCopies(book, initialCopies);
            if (pendingSuggestionId) {
              await service.updateSuggestionStatus(
                pendingSuggestionId,
                'Added',
                'Added to library catalog.',
                saved.book.id
              );
              setPendingSuggestionId(null);
            }
            if (pendingDonationId) {
              await service.updateBookDonationStatus(
                pendingDonationId,
                'AddedToCatalog',
                'Accepted and cataloged from patron donation.',
                saved.book.id
              );
              setPendingDonationId(null);
            }
            setBookFormPrefill(null);
            await refreshAll();
          }}
        />

        <CommandPaletteModal
          isOpen={commandPaletteOpen}
          books={snapshot?.enrichedCatalog ?? localEngine?.getAll() ?? []}
          branches={facetOptions.branches}
          currentMember={currentMember}
          darkTheme={darkTheme}
          onClose={() => setCommandPaletteOpen(false)}
          onSelectBook={(bookId) => {
            navigateTo('catalog');
            setTimeout(() => selectCatalogBook(bookId), 40);
          }}
          onFilterBranch={(branch) =>
            setFilters((prev) => ({ ...prev, branch, page: 1 }))
          }
          onNavigate={(tab) => navigateTo(tab)}
          onOpenAuth={(portal) => openAuthPage(portal, 'signin')}
          onAddBook={
            isStaff
              ? () => {
                  setBookFormPrefill(null);
                  setPendingSuggestionId(null);
                  setPendingDonationId(null);
                  setBookFormTarget(null);
                }
              : undefined
          }
          onToggleTheme={() => setDarkTheme((v) => !v)}
          onToggleLanguage={toggleLang}
        />

        {knowledgeGraphTarget !== undefined && (
          <KnowledgeGraphModal
            initialBook={knowledgeGraphTarget}
            catalog={localEngine?.getAll() ?? snapshot?.enrichedCatalog ?? []}
            loans={snapshot?.loans ?? []}
            relations={snapshot?.book_relations ?? []}
            authorityTerms={snapshot?.authority_terms ?? []}
            webArchiveQa={snapshot?.web_archive_qa ?? []}
            onSelectBook={(item) => selectCatalogBook(item.book.id)}
            onClose={() => setKnowledgeGraphTarget(undefined)}
          />
        )}

        <ConversationalAdvisorModal
          isOpen={advisorModalOpen}
          catalog={localEngine?.getAll() ?? snapshot?.enrichedCatalog ?? []}
          onSelectBook={(item) => selectCatalogBook(item.book.id)}
          onLogTelemetry={(ev) => {
            void service.logAiProvenanceEvent(ev);
          }}
          onClose={() => setAdvisorModalOpen(false)}
        />
      </Suspense>

      {/* Footer */}
      <footer className="mt-12 border-t border-stone-200/80 bg-white/85 py-6 text-xs text-stone-600 no-print">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-serif-display text-sm font-bold text-stone-900">
              {lang === 'hi'
                ? t('brandTitle')
                : snapshot?.library_settings.library_name ?? 'Nalanda Library'}
            </span>
            <span className="text-stone-300">·</span>
            <span>Open Community Library · PostgreSQL RLS &amp; Realtime</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-medium">
            <button type="button" onClick={() => navigateTo('catalog')} className="hover:text-emerald-900">
              {t('navCatalog')}
            </button>
            <button type="button" onClick={() => navigateTo('patron')} className="hover:text-emerald-900">
              {t('navPatron')}
            </button>
            <button type="button" onClick={() => navigateTo('community')} className="hover:text-emerald-900">
              {t('navCommunity')}
            </button>
            <button type="button" onClick={() => navigateTo('kiosk')} className="hover:text-emerald-900">
              {t('navKiosk')}
            </button>
            <button type="button" onClick={() => navigateTo('academic')} className="hover:text-emerald-900">
              {t('navAcademic')}
            </button>
            <button type="button" onClick={() => openAuthPage('user', 'signin')} className="hover:text-emerald-900">
              {t('userLogin')}
            </button>
            <button type="button" onClick={() => openAuthPage('admin', 'signin')} className="hover:text-emerald-900">
              {t('adminLogin')}
            </button>
            <button type="button" onClick={() => openAuthPage('connection')} className="hover:text-emerald-900">
              {service.getMode() === 'supabase' ? 'Supabase Live' : 'Demo Sandbox'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  );
}
