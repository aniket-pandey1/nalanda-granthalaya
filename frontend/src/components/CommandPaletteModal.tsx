import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  BookPlus,
  Building2,
  Languages,
  LogIn,
  Moon,
  Search,
  Shield,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { EnrichedBook } from '../domain/catalogQuery.ts';
import type { Member } from '../schemas/index.ts';
import { useI18n } from '../i18n/translations.ts';

interface CommandAction {
  id: string;
  label: string;
  subtitle: string;
  category: 'Navigation' | 'Catalog' | 'Branch' | 'Preferences' | 'Staff';
  onRun: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  books: EnrichedBook[];
  branches: string[];
  currentMember: Member | null;
  darkTheme: boolean;
  onClose: () => void;
  onSelectBook: (bookId: string) => void;
  onFilterBranch: (branch: string) => void;
  onNavigate: (tab: 'catalog' | 'patron' | 'community' | 'desk' | 'analytics') => void;
  onOpenAuth: (portal: 'user' | 'admin' | 'connection') => void;
  onAddBook?: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}

export function CommandPaletteModal({
  isOpen,
  books,
  branches,
  currentMember,
  darkTheme,
  onClose,
  onSelectBook,
  onFilterBranch,
  onNavigate,
  onOpenAuth,
  onAddBook,
  onToggleTheme,
  onToggleLanguage,
}: CommandPaletteModalProps) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setHighlightedIdx(0);
    inputRef.current?.focus();
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  const isStaff =
    currentMember?.role === 'librarian' || currentMember?.role === 'admin';

  const actions = useMemo<CommandAction[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandAction[] = [
      {
        id: 'nav-catalog',
        label: t('navCatalog'),
        subtitle: 'Browse searchable books & holdings',
        category: 'Navigation',
        onRun: () => onNavigate('catalog'),
      },
      {
        id: 'nav-patron',
        label: t('navPatron'),
        subtitle: 'Loans, holds, recommendations & certificates',
        category: 'Navigation',
        onRun: () => onNavigate('patron'),
      },
      {
        id: 'nav-community',
        label: t('navCommunity'),
        subtitle: 'Study pods, recurring bookings & book clubs',
        category: 'Navigation',
        onRun: () => onNavigate('community'),
      },
    ];

    if (isStaff) {
      list.push(
        {
          id: 'nav-desk',
          label: t('navDesk'),
          subtitle: 'Checkouts, returns, barcodes & claims',
          category: 'Staff',
          onRun: () => onNavigate('desk'),
        },
        {
          id: 'nav-analytics',
          label: t('navAnalytics'),
          subtitle: 'KPIs, CSV bulk import & settings',
          category: 'Staff',
          onRun: () => onNavigate('analytics'),
        }
      );
      if (onAddBook) {
        list.push({
          id: 'staff-add-book',
          label: t('addNewBook'),
          subtitle: 'Open catalog form for a new book or digital edition',
          category: 'Staff',
          onRun: () => onAddBook(),
        });
      }
    }

    list.push(
      {
        id: 'pref-theme',
        label: darkTheme ? t('lightMode') : t('darkMode'),
        subtitle: 'Toggle light / dark appearance',
        category: 'Preferences',
        onRun: () => onToggleTheme(),
      },
      {
        id: 'pref-lang',
        label: lang === 'en' ? t('switchToHindi') : t('switchToEnglish'),
        subtitle: 'Switch interface between English and हिन्दी',
        category: 'Preferences',
        onRun: () => onToggleLanguage(),
      },
      {
        id: 'auth-portal',
        label: currentMember ? `${currentMember.full_name} (${currentMember.role})` : t('userLoginRegister'),
        subtitle: 'Account login, password reset & connection mode',
        category: 'Navigation',
        onRun: () => onOpenAuth(isStaff ? 'admin' : 'user'),
      }
    );

    for (const branch of branches) {
      list.push({
        id: `branch-${branch}`,
        label: `${t('branchLabel')}: ${branch}`,
        subtitle: 'Filter catalog holdings by library branch',
        category: 'Branch',
        onRun: () => {
          onFilterBranch(branch);
          onNavigate('catalog');
        },
      });
    }

    const matchingBooks = (q
      ? books.filter(
          (item) =>
            item.book.title.toLowerCase().includes(q) ||
            item.book.authors.some((a) => a.toLowerCase().includes(q)) ||
            item.book.isbn_13.toLowerCase().includes(q) ||
            item.book.genres.some((g) => g.toLowerCase().includes(q))
        )
      : books.slice(0, 6)
    ).slice(0, 10);

    for (const item of matchingBooks) {
      list.push({
        id: `book-${item.book.id}`,
        label: item.book.title,
        subtitle: `${item.book.authors.join(', ')} · ${item.availableCopies}/${item.totalCopies} available`,
        category: 'Catalog',
        onRun: () => onSelectBook(item.book.id),
      });
    }

    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (act) =>
          act.label.toLowerCase().includes(q) ||
          act.subtitle.toLowerCase().includes(q) ||
          act.category.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [
    books,
    branches,
    currentMember,
    darkTheme,
    isStaff,
    lang,
    onAddBook,
    onFilterBranch,
    onNavigate,
    onOpenAuth,
    onSelectBook,
    onToggleLanguage,
    onToggleTheme,
    query,
    t,
  ]);

  if (!isOpen) return null;

  const clampedIdx = Math.min(highlightedIdx, Math.max(0, actions.length - 1));

  const getCategoryIcon = (cat: CommandAction['category']) => {
    switch (cat) {
      case 'Catalog':
        return <BookMarked className="h-4 w-4 text-emerald-700" />;
      case 'Branch':
        return <Building2 className="h-4 w-4 text-teal-700" />;
      case 'Staff':
        return <Shield className="h-4 w-4 text-stone-700" />;
      case 'Preferences':
        return darkTheme ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-indigo-600" />;
      default:
        return <Users className="h-4 w-4 text-stone-600" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/60 px-4 pt-16 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t('commandPaletteTitle')}
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-2xl overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-stone-200 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightedIdx((prev) => Math.min(actions.length - 1, prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightedIdx((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter' && actions[clampedIdx]) {
                e.preventDefault();
                actions[clampedIdx].onRun();
                onClose();
              }
            }}
            placeholder={t('commandPalettePlaceholder')}
            className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {actions.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-stone-500">
              {t('commandPaletteEmpty')}
            </p>
          ) : (
            actions.map((action, idx) => (
              <button
                key={action.id}
                type="button"
                onMouseEnter={() => setHighlightedIdx(idx)}
                onClick={() => {
                  action.onRun();
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  idx === clampedIdx
                    ? 'bg-emerald-50 text-emerald-950'
                    : 'text-stone-800 hover:bg-stone-50'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100">
                    {action.id === 'nav-analytics' ? (
                      <BarChart3 className="h-4 w-4 text-emerald-800" />
                    ) : action.id === 'nav-patron' ? (
                      <UserCircle2 className="h-4 w-4 text-emerald-800" />
                    ) : action.id === 'staff-add-book' ? (
                      <BookPlus className="h-4 w-4 text-emerald-800" />
                    ) : action.id === 'pref-lang' ? (
                      <Languages className="h-4 w-4 text-emerald-800" />
                    ) : action.id === 'auth-portal' ? (
                      <LogIn className="h-4 w-4 text-emerald-800" />
                    ) : (
                      getCategoryIcon(action.category)
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{action.label}</p>
                    <p className="truncate text-[11px] text-stone-500">{action.subtitle}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-500">
                  {action.category}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50 px-4 py-2 text-[11px] text-stone-500">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="font-mono">Ctrl+K / Cmd+K</span>
        </div>
      </div>
    </div>
  );
}
