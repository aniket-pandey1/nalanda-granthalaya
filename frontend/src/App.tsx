import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Database,
  Library,
  LogIn,
  LogOut,
  Menu,
  Shield,
  UserCircle2,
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
import type { Book, LibrarySettings, Member } from './schemas/index.ts';
import {
  DemoLibraryService,
  SupabaseLibraryService,
  type LibraryService,
  type LibrarySnapshot,
} from './services/libraryService.ts';
import { getSupabaseClient, isSupabaseConfigured } from './services/supabaseClient.ts';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { PatronPortalPage } from './pages/PatronPortalPage.tsx';
import { AuthPage, type AuthPortal, type UserAuthMode } from './pages/AuthPage.tsx';
import { BookDetailModal } from './components/BookDetailModal.tsx';
import { BookFormModal } from './components/BookFormModal.tsx';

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

type NavTab = 'catalog' | 'patron' | 'desk' | 'analytics' | 'auth';

interface RouteState {
  tab: NavTab;
  portal: AuthPortal;
  userMode: UserAuthMode;
}

function parseHashRoute(hashStr: string): RouteState | null {
  const cleaned = hashStr.replace(/^#\/?/, '').trim().toLowerCase();
  if (!cleaned || cleaned.includes('access_token=') || cleaned.includes('error=')) {
    return null;
  }
  switch (cleaned) {
    case 'catalog':
      return { tab: 'catalog', portal: 'user', userMode: 'signin' };
    case 'my-library':
    case 'patron':
      return { tab: 'patron', portal: 'user', userMode: 'signin' };
    case 'desk':
      return { tab: 'desk', portal: 'admin', userMode: 'signin' };
    case 'analytics':
      return { tab: 'analytics', portal: 'admin', userMode: 'signin' };
    case 'login':
    case 'user-login':
    case 'auth':
      return { tab: 'auth', portal: 'user', userMode: 'signin' };
    case 'register':
      return { tab: 'auth', portal: 'user', userMode: 'signup' };
    case 'admin-login':
      return { tab: 'auth', portal: 'admin', userMode: 'signin' };
    case 'connection':
      return { tab: 'auth', portal: 'connection', userMode: 'signin' };
    default:
      return null;
  }
}

function buildHashForRoute(tab: NavTab, portal: AuthPortal, userMode: UserAuthMode): string {
  if (tab === 'catalog') return '#catalog';
  if (tab === 'patron') return '#my-library';
  if (tab === 'desk') return '#desk';
  if (tab === 'analytics') return '#analytics';
  if (portal === 'admin') return '#admin-login';
  if (portal === 'connection') return '#connection';
  return userMode === 'signup' ? '#register' : '#login';
}

function createService(): LibraryService {
  return isSupabaseConfigured()
    ? new SupabaseLibraryService()
    : new DemoLibraryService();
}

export function App() {
  const initialRoute =
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : null;

  const [service, setService] = useState<LibraryService>(() => createService());
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute?.tab ?? 'catalog');
  const [authPortal, setAuthPortal] = useState<AuthPortal>(initialRoute?.portal ?? 'user');
  const [userAuthMode, setUserAuthMode] = useState<UserAuthMode>(
    initialRoute?.userMode ?? 'signin'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<LibrarySnapshot | null>(null);
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [kpis, setKpis] = useState<LibraryKPIs | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<CatalogFilterState>(DEFAULT_CATALOG_FILTERS);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [bookFormTarget, setBookFormTarget] = useState<Book | null | undefined>(
    undefined
  );

  const navigateTo = useCallback(
    (tab: NavTab, portal: AuthPortal = authPortal, userMode: UserAuthMode = userAuthMode) => {
      setActiveTab(tab);
      setAuthPortal(portal);
      setUserAuthMode(userMode);
      setMobileMenuOpen(false);
      if (typeof window !== 'undefined') {
        const nextHash = buildHashForRoute(tab, portal, userMode);
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
      }
    },
    [authPortal, userAuthMode]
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
        setMobileMenuOpen(false);
        return;
      }
      const parsed = parseHashRoute(h);
      if (parsed) {
        setActiveTab(parsed.tab);
        setAuthPortal(parsed.portal);
        setUserAuthMode(parsed.userMode);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshAll = useCallback(
    async (svc: LibraryService = service, activeFilters: CatalogFilterState = filters) => {
      try {
        setLoadError(null);
        const [member, snap] = await Promise.all([
          svc.getCurrentMember(),
          svc.loadSnapshot(activeFilters),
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
    [service, filters]
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (service.getMode() !== 'supabase') return;
    const sb = getSupabaseClient();
    if (!sb) return;
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void refreshAll(service, filters);
      }
    });
    return () => subscription.unsubscribe();
  }, [service, filters, refreshAll]);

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
        yearBounds: { min: 1900, max: 2026 },
      }
    );
  }, [localEngine]);

  const searchResult = useMemo(() => {
    if (!snapshot || !localEngine) {
      return { items: [] as EnrichedBook[], durationMs: 0 };
    }
    return localEngine.search(filters);
  }, [snapshot, localEngine, filters]);

  const selectedEnrichedBook = useMemo(() => {
    if (!selectedBookId || !snapshot) return null;
    return (
      snapshot.enrichedCatalog.find((e) => e.book.id === selectedBookId) ??
      localEngine?.getAll().find((e) => e.book.id === selectedBookId) ??
      null
    );
  }, [selectedBookId, snapshot, localEngine]);

  const relatedTitles = useMemo(() => {
    if (!selectedBookId || !localEngine) return [];
    return localEngine.getRelatedTitles(selectedBookId, 4);
  }, [selectedBookId, localEngine]);

  const bookmarkedIds = useMemo(
    () => new Set((snapshot?.reading_lists ?? []).map((r) => r.book_id)),
    [snapshot]
  );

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
    refreshAll(nextSvc, filters);
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-stone-900">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-50 rounded-lg bg-emerald-900 px-3 py-2 text-xs font-semibold text-white"
      >
        Skip to main content
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              aria-label="Go to Catalog home"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-900 text-white shadow-sm transition hover:bg-emerald-800"
            >
              <Library className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo('catalog')}
                  className="font-serif-display text-lg font-bold text-stone-900 hover:text-emerald-900"
                >
                  {snapshot?.library_settings.library_name ?? 'Nalanda Library'}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthPage('connection')}
                  title="Backend connection & Demo Sandbox settings"
                  className={`hidden shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition sm:inline-flex ${
                    service.getMode() === 'supabase'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Database className="h-3 w-3" aria-hidden="true" />
                  {service.getMode() === 'supabase' ? 'Supabase Live' : 'Demo Sandbox'}
                </button>
              </div>
              <p className="hidden text-xs text-stone-500 md:block">
                {snapshot?.library_settings.library_tagline ??
                  'Open Community Library · GitHub Pages + Supabase PostgreSQL'}
              </p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {(
              [
                ['catalog', 'Catalog', BookMarked, true],
                ['patron', 'My Library', UserCircle2, true],
                ['desk', 'Librarian Desk', Shield, isStaff],
                ['analytics', 'Analytics & Policies', BarChart3, isStaff],
              ] as const
            )
              .filter(([, , , visible]) => visible)
              .map(([tabId, label, Icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => navigateTo(tabId)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === tabId
                      ? 'bg-emerald-900 text-white shadow-sm'
                      : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                  {tabId === 'patron' && unreadNotifCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-stone-950">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>
              ))}
          </nav>

          <div className="flex items-center gap-2">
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
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 shadow-xs hover:bg-stone-50"
                >
                  <UserCircle2 className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  <span className="max-w-44 truncate">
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
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthPage('user', 'signin')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-xs transition ${
                    activeTab === 'auth' && authPortal === 'user'
                      ? 'border-emerald-900 bg-emerald-900 text-white'
                      : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  User Login / Register
                </button>
                <button
                  type="button"
                  onClick={() => openAuthPage('admin', 'signin')}
                  className={`hidden items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-xs transition sm:inline-flex ${
                    activeTab === 'auth' && authPortal === 'admin'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 text-emerald-900" aria-hidden="true" />
                  Admin Login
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
                ['catalog', 'Catalog', true],
                ['patron', 'My Library', true],
                ['desk', 'Librarian Desk', isStaff],
                ['analytics', 'Analytics & Policies', isStaff],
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
      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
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
                totalCatalogCount={
                  snapshot.books.filter((b) => filters.includeArchived || !b.is_archived)
                    .length
                }
                searchDurationMs={searchResult.durationMs}
                filters={filters}
                facetOptions={facetOptions}
                currentMember={currentMember}
                bookmarkedBookIds={bookmarkedIds}
                onFiltersChange={setFilters}
                onSelectBook={(item) => setSelectedBookId(item.book.id)}
                onToggleBookmark={async (bookId) => {
                  if (!currentMember) {
                    openAuthPage('user', 'signin');
                    return;
                  }
                  await service.toggleReadingList(bookId);
                  await refreshAll();
                }}
              />
            )}

            {activeTab === 'patron' && (
              <PatronPortalPage
                snapshot={snapshot}
                currentMember={currentMember}
                onOpenAuth={() => openAuthPage('user', 'signin')}
                onRenewLoan={async (loanId) => {
                  await service.renewLoan(loanId);
                  await refreshAll();
                }}
                onCancelHold={async (reservationId) => {
                  await service.cancelHold(reservationId);
                  await refreshAll();
                }}
                onToggleBookmark={async (bookId) => {
                  await service.toggleReadingList(bookId);
                  await refreshAll();
                }}
                onMarkNotificationRead={async (id) => {
                  await service.markNotificationRead(id);
                  await refreshAll();
                }}
                onUpdateProfile={async (updates) => {
                  await service.updateOwnProfile(updates);
                  await refreshAll();
                }}
              />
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
                  onOpenBookForm={(book) => setBookFormTarget(book)}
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
                  onBulkImportBooks={async (books) => {
                    const count = await service.bulkImportBooks(books);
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
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <BookDetailModal
        item={selectedEnrichedBook}
        relatedTitles={relatedTitles}
        currentMember={currentMember}
        isBookmarked={Boolean(
          selectedEnrichedBook && bookmarkedIds.has(selectedEnrichedBook.book.id)
        )}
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
        onClose={() => setSelectedBookId(null)}
        onSelectRelated={(rel) => setSelectedBookId(rel.book.id)}
        onToggleBookmark={async (bookId) => {
          await service.toggleReadingList(bookId);
          await refreshAll();
        }}
        onSubmitBorrowRequest={async (bookId, notes) => {
          await service.submitBorrowRequest(bookId, notes);
          await refreshAll();
        }}
        onPlaceHold={async (bookId) => {
          await service.placeHold(bookId);
          await refreshAll();
        }}
        onEditBook={(item) => setBookFormTarget(item.book)}
        onOpenAuth={() => openAuthPage('user', 'signin')}
      />

      <BookFormModal
        isOpen={bookFormTarget !== undefined}
        initialBook={bookFormTarget ?? null}
        useSupabaseStorage={service.getMode() === 'supabase'}
        onClose={() => setBookFormTarget(undefined)}
        onSave={async (book) => {
          await service.upsertBook(book);
          await refreshAll();
        }}
      />
    </div>
  );
}
