import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Headphones,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type { Book, Member, PatronBookNote, WebAnnotation } from '../schemas/index.ts';
import {
  formatTimeMMSS,
  parseSmilMediaOverlays,
  searchOcrPages,
} from '../services/ocrAndMedia.ts';
import { saveBookToOpfsCabinet } from '../services/opfsOfflineCabinet.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import {
  queryIiifContentSearch,
  resolveBookIiifManifestUrl,
  type IiifContentSearchResponse,
} from '../services/phase10StandardsApis.ts';
import {
  computeReadabilityScore,
  inspectEpubAccessibility12,
  parseLatexSegmentsToAccessibleMath,
  searchOcrPagesFuzzy,
  segmentIndicManuscriptParallelFolio,
} from '../domain/index.ts';
import { useI18n } from '../i18n/translations.ts';

interface DigitalReaderModalProps {
  book: Book;
  member: Member | null;
  existingNote: PatronBookNote | null;
  webAnnotations?: WebAnnotation[];
  onSaveWebAnnotation?: (input: {
    bookId: string;
    motivation: WebAnnotation['motivation'];
    selector: WebAnnotation['target_selector'];
    bodyValue: string;
    visibility: 'Private' | 'Public';
  }) => Promise<WebAnnotation>;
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

interface EpubRenditionLike {
  display: (target?: string | number) => Promise<void>;
  prev: () => Promise<void>;
  next: () => Promise<void>;
  destroy?: () => void;
  on?: (event: string, cb: (loc: { start?: { displayed?: { page?: number; total?: number } } }) => void) => void;
}

export const DigitalReaderModal: React.FC<DigitalReaderModalProps> = ({
  book,
  member,
  existingNote,
  webAnnotations = [],
  onSaveWebAnnotation,
  onSaveNote,
  onOpenAuth,
  onClose,
}) => {
  const { t, l } = useI18n();
  const [currentPage, setCurrentPage] = useState<number>(existingNote?.current_page ?? 1);
  const [totalPages, setTotalPages] = useState<number>(existingNote?.total_pages || 240);
  const [quotesNotes, setQuotesNotes] = useState<string>(existingNote?.quotes_notes ?? '');
  const [bookmarks, setBookmarks] = useState<number[]>(existingNote?.bookmarks ?? []);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // EPUB state & refs
  const epubContainerRef = useRef<HTMLDivElement | null>(null);
  const renditionRef = useRef<EpubRenditionLike | null>(null);
  const [epubError, setEpubError] = useState<string | null>(null);
  const [epubReady, setEpubReady] = useState(false);

  // Audiobook state & refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [audioSeconds, setAudioSeconds] = useState<number>(0);
  const [sleepTimerMins, setSleepTimerMins] = useState<number>(0);

  // Accessibility typography, Bionic Reading, TTS & IIIF (#11, #12, #16)
  const [dyslexiaFont, setDyslexiaFont] = useState<boolean>(false);
  const [bionicReading, setBionicReading] = useState<boolean>(false);
  const [iiifApiHits, setIiifApiHits] = useState<IiifContentSearchResponse | null>(null);
  const [readerTheme, setReaderTheme] = useState<'warm' | 'light' | 'contrast' | 'deuteranopia' | 'protanopia'>('warm');
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [ttsSpeaking, setTtsSpeaking] = useState<boolean>(false);
  const [iiifZoom, setIiifZoom] = useState<number>(1);
  const [iiifSearchQuery, setIiifSearchQuery] = useState<string>('');
  const [fuzzyOcr, setFuzzyOcr] = useState<boolean>(true);
  const [miradorCompareOpen, setMiradorCompareOpen] = useState<boolean>(false);
  const [allmapsOpacity, setAllmapsOpacity] = useState<number>(75);
  const [indicLayoutOpen, setIndicLayoutOpen] = useState<boolean>(false);
  const [activeSmilIdx, setActiveSmilIdx] = useState<number>(0);
  const [annBody, setAnnBody] = useState<string>('');
  const [annQuote, setAnnQuote] = useState<string>('');
  const [annVisibility, setAnnVisibility] = useState<'Private' | 'Public'>('Public');
  const [annUseRegion, setAnnUseRegion] = useState<boolean>(false);
  const [annXywh, setAnnXywh] = useState<string>('12,18,64,22');

  const smilSegments = useMemo(
    () => (book.media_overlay_smil ? parseSmilMediaOverlays(book.media_overlay_smil) : []),
    [book.media_overlay_smil]
  );

  const ocrHits = useMemo(
    () => searchOcrPages(book.ocr_pages ?? [], iiifSearchQuery),
    [book.ocr_pages, iiifSearchQuery]
  );

  const fuzzyOcrHits = useMemo(
    () => (fuzzyOcr ? searchOcrPagesFuzzy(book.ocr_pages ?? [], iiifSearchQuery) : []),
    [book.ocr_pages, iiifSearchQuery, fuzzyOcr]
  );

  const readabilityReport = useMemo(
    () => computeReadabilityScore(book.synopsis || book.title),
    [book.synopsis, book.title]
  );

  const epubA11y12 = useMemo(() => {
    const res = inspectEpubAccessibility12(book);
    return {
      ...res,
      conformanceLevel: res.scorePct >= 75 ? 'WCAG 2.2 AA' : 'Needs Review',
    };
  }, [book]);

  const stemVerbalized = useMemo(
    () => parseLatexSegmentsToAccessibleMath('$E = mc^2 + \\frac{\\alpha}{\\beta}$').spokenMathSummary,
    []
  );

  const resolvedManifestUrl = useMemo(
    () => resolveBookIiifManifestUrl(book.id, book.iiif_manifest_url),
    [book.id, book.iiif_manifest_url]
  );

  const bookAnnotations = useMemo(
    () => webAnnotations.filter((a) => a.book_id === book.id),
    [webAnnotations, book.id]
  );

  useEffect(() => {
    if (sleepTimerMins <= 0) return;
    const id = window.setTimeout(() => {
      audioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setTtsSpeaking(false);
      setSleepTimerMins(0);
    }, sleepTimerMins * 60_000);
    return () => window.clearTimeout(id);
  }, [sleepTimerMins]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const renderBionicWords = (text: string) => {
    if (!bionicReading) return text;
    return text.split(/(\s+)/).map((token, idx) => {
      if (/^\s+$/.test(token) || token.length < 2) return token;
      const splitAt = Math.max(1, Math.ceil(token.length * 0.45));
      return (
        <React.Fragment key={idx}>
          <strong className="font-bold">{token.slice(0, splitAt)}</strong>
          {token.slice(splitAt)}
        </React.Fragment>
      );
    });
  };

  const toggleSpeech = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (ttsSpeaking) {
      window.speechSynthesis.cancel();
      setTtsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = book.language === 'Hindi' ? 'hi-IN' : 'en-IN';
    utter.rate = playbackSpeed;
    utter.onend = () => setTtsSpeaking(false);
    utter.onerror = () => setTtsSpeaking(false);
    setTtsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const lowerUrl = book.digital_url.trim().toLowerCase();

  const mediaMode = useMemo<'audio' | 'epub' | 'pdf' | 'companion'>(() => {
    if (!lowerUrl) return 'companion';
    if (
      book.format === 'Audiobook' ||
      /\.(mp3|m4a|m4b|ogg|wav)(\?|$)/i.test(lowerUrl)
    ) {
      return 'audio';
    }
    if (/\.epub(\?|$)/i.test(lowerUrl)) {
      return 'epub';
    }
    if (
      lowerUrl.endsWith('.pdf') ||
      lowerUrl.includes('/storage/v1/object/public/book-files/')
    ) {
      return 'pdf';
    }
    return 'companion';
  }, [book.format, lowerUrl]);

  useEffect(() => {
    if (mediaMode !== 'epub' || !epubContainerRef.current || !book.digital_url) return;
    let cancelled = false;
    setEpubError(null);
    setEpubReady(false);

    (async () => {
      try {
        const mod = await import('epubjs');
        const ePubFn = (mod.default ?? mod) as unknown as (
          url: string
        ) => {
          renderTo: (el: HTMLElement, opts: { width: string; height: number }) => EpubRenditionLike;
          destroy?: () => void;
        };
        if (cancelled || !epubContainerRef.current) return;
        const epubBook = ePubFn(book.digital_url);
        const rendition = epubBook.renderTo(epubContainerRef.current, {
          width: '100%',
          height: 410,
        });
        renditionRef.current = rendition;
        rendition.on?.('relocated', (loc) => {
          const displayed = loc?.start?.displayed;
          if (displayed?.page && !cancelled) {
            setCurrentPage(displayed.page);
          }
          if (displayed?.total && displayed.total > 0 && !cancelled) {
            setTotalPages(displayed.total);
          }
        });
        await rendition.display();
        if (!cancelled) setEpubReady(true);
      } catch (err) {
        if (!cancelled) {
          setEpubError(
            err instanceof Error
              ? err.message
              : 'EPUB stream blocked by CORS or unavailable. Use external link above.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        renditionRef.current?.destroy?.();
      } catch {
        // Ignore teardown issues
      }
      renditionRef.current = null;
    };
  }, [book.digital_url, mediaMode]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const progressPct =
    totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;

  const unitPrefix = mediaMode === 'audio' ? 'min ' : 'p.';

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
      setSavedToast(
        l(
          'Progress & private notes saved to your library.',
          'प्रगति और निजी नोट्स आपकी लाइब्रेरी में सहेजे गए।'
        )
      );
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
              {mediaMode === 'audio' ? (
                <>
                  <Headphones className="h-4 w-4" /> {t('audiobookPlayerBadge')}
                </>
              ) : mediaMode === 'epub' ? (
                <>
                  <BookOpen className="h-4 w-4" /> {t('epubViewerBadge')}
                </>
              ) : (
                <>
                  <BookOpen className="h-4 w-4" />{' '}
                  {l('In-App Digital Reader & Margin Notes', 'डिजिटल रीडर व निजी नोट्स')}
                </>
              )}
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
                <ExternalLink className="h-3.5 w-3.5" />{' '}
                {l('Open External', 'बाहरी टैब में खोलें')}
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
          {/* Left Reading / Audio Pane */}
          <div
            className={`border-b border-slate-200 p-6 lg:col-span-7 lg:border-b-0 lg:border-r ${
              readerTheme === 'contrast'
                ? 'bg-slate-950 text-amber-100'
                : readerTheme === 'light'
                  ? 'bg-white text-slate-900'
                  : readerTheme === 'deuteranopia'
                    ? 'bg-sky-50 text-slate-950'
                    : readerTheme === 'protanopia'
                      ? 'bg-indigo-50 text-slate-950'
                      : 'bg-amber-50/35 text-slate-900'
            }`}
            style={{
              fontFamily: dyslexiaFont
                ? "'OpenDyslexic', 'Comic Sans MS', Verdana, sans-serif"
                : undefined,
              letterSpacing: dyslexiaFont ? '0.04em' : undefined,
              lineHeight: dyslexiaFont ? '1.85' : undefined,
            }}
          >
            {/* Accessibility Typography, Bionic Reading, TTS & Sleep Controls */}
            <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/95 p-2 text-[11px] text-slate-800 shadow-2xs">
              <button
                type="button"
                aria-pressed={dyslexiaFont}
                onClick={() => setDyslexiaFont((v) => !v)}
                className={`rounded-lg px-2 py-1 font-semibold transition ${
                  dyslexiaFont ? 'bg-emerald-800 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                {t('dyslexiaFontLabel')}
              </button>
              <button
                type="button"
                aria-pressed={bionicReading}
                onClick={() => setBionicReading((v) => !v)}
                className={`rounded-lg px-2 py-1 font-semibold transition ${
                  bionicReading ? 'bg-indigo-700 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                {t('bionicReadingLabel')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setReaderTheme((th) =>
                    th === 'warm'
                      ? 'light'
                      : th === 'light'
                        ? 'contrast'
                        : th === 'contrast'
                          ? 'deuteranopia'
                          : th === 'deuteranopia'
                            ? 'protanopia'
                            : 'warm'
                  )
                }
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold capitalize hover:bg-slate-100"
              >
                Palette: {readerTheme}
              </button>
              <button
                type="button"
                aria-pressed={fuzzyOcr}
                onClick={() => setFuzzyOcr((v) => !v)}
                className={`rounded-lg px-2 py-1 font-semibold transition ${
                  fuzzyOcr ? 'bg-amber-700 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                OCR Repair: {fuzzyOcr ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                aria-pressed={miradorCompareOpen}
                onClick={() => setMiradorCompareOpen((v) => !v)}
                className={`rounded-lg px-2 py-1 font-semibold transition ${
                  miradorCompareOpen ? 'bg-teal-800 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                Mirador 4 Compare
              </button>
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-900">
                EPUB A11y 1.2: {epubA11y12.scorePct}% ({epubA11y12.conformanceLevel}) · FK Grade {readabilityReport.gradeLevel}
              </span>
              <button
                type="button"
                onClick={() => setFontScale((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold hover:bg-slate-100"
              >
                Size: {fontScale.toUpperCase()}
              </button>
              <button
                type="button"
                aria-pressed={ttsSpeaking}
                onClick={() =>
                  toggleSpeech(
                    `${book.title}, by ${book.authors.join(', ')}. ${book.synopsis || ''}`
                  )
                }
                className={`rounded-lg px-2 py-1 font-semibold transition ${
                  ttsSpeaking ? 'bg-rose-700 text-white' : 'border border-slate-200 bg-white hover:bg-slate-100'
                }`}
              >
                {ttsSpeaking ? 'Stop Audio TTS' : t('ttsReadAloudLabel')}
              </button>
              {book.print_page_map && book.print_page_map.length > 0 && (
                <select
                  aria-label="Print Edition Page-List Sync"
                  defaultValue=""
                  onChange={(e) => {
                    const chosen = book.print_page_map?.find((p) => p.printPage === e.target.value);
                    if (chosen) {
                      const num = Number.parseInt(chosen.printPage, 10);
                      setCurrentPage(Number.isFinite(num) ? Math.max(1, num) : 1);
                      setSavedToast(`Jumped to Print p.${chosen.printPage}: ${chosen.label}`);
                    }
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                >
                  <option value="">Print Page Sync</option>
                  {book.print_page_map.map((pm) => (
                    <option key={pm.printPage} value={pm.printPage}>
                      p.{pm.printPage} — {pm.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={async () => {
                  await saveBookToOpfsCabinet(
                    {
                      bookId: book.id,
                      title: book.title,
                      format: book.format,
                      sourceUrl: book.digital_url || '',
                    },
                    `${book.title}\n${book.authors.join(', ')}\n\n${book.synopsis}`
                  );
                  setSavedToast('Cached edition offline in browser OPFS cabinet!');
                }}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Save OPFS
              </button>
            </div>

            {mediaMode === 'audio' ? (
              <div className="flex h-full flex-col justify-between rounded-xl border border-emerald-200 bg-white p-6 shadow-sm">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <Headphones className="h-3.5 w-3.5" /> {t('audiobookPlayerBadge')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.floor(audioSeconds / 60)}m {Math.floor(audioSeconds % 60)}s
                    </span>
                  </div>

                  <audio
                    ref={audioRef}
                    controls
                    src={book.digital_url}
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) {
                        setTotalPages(Math.max(1, Math.ceil(dur / 60)));
                      }
                      if (currentPage > 0) {
                        e.currentTarget.currentTime = currentPage * 60;
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const cur = e.currentTarget.currentTime;
                      setAudioSeconds(cur);
                      setCurrentPage(Math.floor(cur / 60));
                    }}
                    className="w-full"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (audioRef.current) {
                            audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 15);
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        -15s
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (audioRef.current) {
                            audioRef.current.currentTime = audioRef.current.currentTime + 30;
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        +30s
                      </button>
                      <select
                        aria-label="Audiobook sleep timer"
                        value={sleepTimerMins}
                        onChange={(e) => setSleepTimerMins(Number(e.target.value))}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
                      >
                        <option value={0}>Sleep: Off</option>
                        <option value={15}>Sleep: 15m</option>
                        <option value={30}>Sleep: 30m</option>
                        <option value={60}>Sleep: 60m</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-700">
                        {t('playbackSpeed')}:
                      </span>
                      {[1, 1.25, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            playbackSpeed === spd
                              ? 'bg-emerald-800 text-white'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                    <p className="mb-1 font-semibold text-slate-900">{book.title}</p>
                    <p>{book.synopsis || l('Listen and capture timestamped notes.', 'सुनें और समय-चिह्नित नोट्स सहेजें।')}</p>
                  </div>
                </div>
              </div>
            ) : mediaMode === 'epub' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <BookOpen className="h-3.5 w-3.5" /> {t('epubViewerBadge')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!epubReady}
                      onClick={() => void renditionRef.current?.prev()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> {t('chapterPrev')}
                    </button>
                    <button
                      type="button"
                      disabled={!epubReady}
                      onClick={() => void renditionRef.current?.next()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {t('chapterNext')} <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {epubError ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    <p className="font-semibold">{epubError}</p>
                  </div>
                ) : (
                  <div
                    ref={epubContainerRef}
                    className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200 bg-white"
                  />
                )}
              </div>
            ) : mediaMode === 'pdf' ? (
              <div className="space-y-3">
                <iframe
                  title={`PDF Reader — ${book.title}`}
                  src={`${book.digital_url}#page=${Math.max(1, currentPage)}`}
                  className="h-[460px] w-full rounded-xl border border-slate-200 bg-white"
                />
                <p className="text-xs text-slate-500">
                  {l(
                    'Direct cloud PDF preview served from open-access vault.',
                    'ओपन-एक्सेस संग्रह से प्रत्यक्ष PDF पूर्वावलोकन।'
                  )}
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      <FileText className="h-3.5 w-3.5" />
                      {l(`Page ${currentPage} of ${totalPages}`, `पृष्ठ ${currentPage} / ${totalPages}`)}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{book.language}</span>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900">{book.title}</h3>
                  <p className="text-sm font-medium text-slate-600">
                    {book.authors.join(', ')} ({book.pub_year})
                  </p>

                  <div
                    className={`rounded-xl border p-4 leading-relaxed ${
                      readerTheme === 'contrast'
                        ? 'border-slate-700 bg-slate-900 text-amber-100'
                        : 'border-slate-100 bg-slate-50 text-slate-700'
                    } ${fontScale === 'lg' ? 'text-base' : fontScale === 'sm' ? 'text-xs' : 'text-sm'}`}
                  >
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-70">
                      {l('Edition Companion & Chapter Excerpt', 'संस्करण सारांश व अंश')}
                    </p>
                    <p>
                      {renderBionicWords(
                        book.synopsis ||
                          l(
                            'Open this edition using the reader link above or log your chapter notes alongside physical reading.',
                            'इस पुस्तक के पठन नोट्स और पृष्ठ प्रगति यहाँ दर्ज करें।'
                          )
                      )}
                    </p>
                    {(resolvedManifestUrl || (book.ocr_pages?.length ?? 0) > 0) && (
                      <div className="mt-4 rounded-lg border border-amber-200 bg-white p-3 text-slate-800 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-amber-900">
                            IIIF Archival Folio &amp; Content Search ({Math.round(iiifZoom * 100)}%)
                          </span>
                          <div className="flex items-center gap-1">
                            <input
                              type="search"
                              value={iiifSearchQuery}
                              onChange={(e) => setIiifSearchQuery(e.target.value)}
                              placeholder="Search OCR inside plate..."
                              aria-label="IIIF Content Search inside volume"
                              className="w-36 rounded border border-amber-300 px-2 py-0.5 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void queryIiifContentSearch(book.id, iiifSearchQuery)
                                  .then(setIiifApiHits)
                                  .catch(() => setIiifApiHits({ id: 'err', type: 'AnnotationPage', hitsCount: 0, items: [] }))
                              }
                              className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                            >
                              IIIF Search 2.0
                            </button>
                            <button
                              type="button"
                              onClick={() => setIiifZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                              className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              onClick={() => setIiifZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                              className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold"
                            >
                              +
                            </button>
                            {resolvedManifestUrl && (
                              <a
                                href={resolvedManifestUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                              >
                                Manifest JSON
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="relative max-h-44 overflow-auto rounded border border-slate-200 bg-stone-50 p-2 text-center">
                          <div
                            className="relative mx-auto inline-block transition-transform"
                            style={{ transform: `scale(${iiifZoom})`, transformOrigin: 'center top' }}
                          >
                            <img
                              src={book.cover_url}
                              alt={`IIIF deep zoom plate for ${book.title}`}
                              className="h-36 rounded object-contain"
                            />
                            {ocrHits.flatMap((h) => h.boxes).map((box, bIdx) => (
                              <div
                                key={`${box.text}-${bIdx}`}
                                title={`OCR Hit: "${box.text}"`}
                                style={{
                                  left: `${box.x}%`,
                                  top: `${box.y}%`,
                                  width: `${box.w}%`,
                                  height: `${box.h}%`,
                                }}
                                className="pointer-events-none absolute rounded-xs border border-amber-500 bg-yellow-300/50"
                              />
                            ))}
                          </div>
                        </div>
                        {iiifSearchQuery.trim() && (
                          <p className="text-[11px] text-amber-900">
                            {ocrHits.length > 0
                              ? `${ocrHits.length} folio hit(s): ${ocrHits[0]?.snippet ?? ''}`
                              : 'No OCR text hits on stored folios (try "Consensus", "factory", or "Raft").'}
                          </p>
                        )}
                        {iiifApiHits && (
                          <div className="rounded border border-indigo-200 bg-indigo-50/50 p-2 text-[10px] text-indigo-950 space-y-1">
                            <p className="font-semibold">
                              IIIF Content Search API 2.0 ({iiifApiHits.hitsCount} annotation hit(s))
                            </p>
                            {iiifApiHits.items.slice(0, 3).map((hit) => (
                              <div key={hit.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">{hit.body.value}</span>
                                <button
                                  type="button"
                                  onClick={() => hit.page && setCurrentPage(hit.page)}
                                  className="shrink-0 rounded bg-indigo-900 px-1.5 py-0.5 font-semibold text-white"
                                >
                                  Folio p.{hit.page ?? 1}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* EPUB 3 SMIL Media Overlay Synchronized Read-Along (#16) */}
                    {smilSegments.length > 0 && (
                      <div className="mt-4 rounded-lg border border-indigo-200 bg-white p-3 text-xs text-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-indigo-900">
                            EPUB 3 SMIL Media Overlay Read-Along
                          </span>
                          <div className="flex items-center gap-1">
                            {smilSegments.map((seg, sIdx) => (
                              <button
                                key={seg.id}
                                type="button"
                                onClick={() => setActiveSmilIdx(sIdx)}
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                                  activeSmilIdx === sIdx
                                    ? 'bg-indigo-800 text-white'
                                    : 'bg-indigo-50 text-indigo-900'
                                }`}
                              >
                                {formatTimeMMSS(seg.clipBeginSec)}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1">
                          {smilSegments.map((seg, sIdx) => (
                            <p
                              key={seg.id}
                              onClick={() => setActiveSmilIdx(sIdx)}
                              className={`cursor-pointer rounded px-2 py-1 transition ${
                                activeSmilIdx === sIdx
                                  ? 'bg-amber-100 font-semibold text-stone-900 ring-1 ring-amber-400'
                                  : 'text-stone-600 hover:bg-stone-50'
                              }`}
                            >
                              <span className="mr-1.5 font-mono text-[10px] text-indigo-700">
                                [{formatTimeMMSS(seg.clipBeginSec)}–{formatTimeMMSS(seg.clipEndSec)}]
                              </span>
                              {seg.excerpt}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Allmaps Historical Map Georeferencing Tie-Points Overlay (#11) */}
                    {book.georef_gcps && book.georef_gcps.length > 0 && (
                      <div className="mt-4 rounded-lg border border-teal-200 bg-white p-3 text-xs text-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-teal-900">
                            Allmaps Historical Georeferenced Overlay ({book.georef_gcps.length} GCPs)
                          </span>
                          <label className="flex items-center gap-1.5 text-[11px]">
                            Opacity {allmapsOpacity}%
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={allmapsOpacity}
                              onChange={(e) => setAllmapsOpacity(Number(e.target.value))}
                            />
                          </label>
                        </div>
                        <div className="grid gap-1.5 sm:grid-cols-3" style={{ opacity: allmapsOpacity / 100 }}>
                          {book.georef_gcps.map((gcp) => (
                            <div
                              key={gcp.label}
                              className="rounded border border-teal-100 bg-teal-50/60 p-2 text-[11px]"
                            >
                              <p className="font-semibold text-teal-950">{gcp.label}</p>
                              <p className="font-mono text-[10px] text-teal-800">
                                {gcp.lonLat[1].toFixed(4)}°N, {gcp.lonLat[0].toFixed(4)}°E
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Phase 11: Mirador 4 Edition Comparator & STEM MathML Verbalizer */}
                    {miradorCompareOpen && (
                      <div className="mt-4 rounded-lg border border-teal-200 bg-white p-3 text-xs text-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-teal-900">
                            Mirador 4 Dual-Pane Edition Comparator
                          </span>
                          <span className="font-mono text-[10px] text-teal-700">
                            Sync folio p.{currentPage}
                          </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px]">
                            <p className="font-bold text-slate-900">Edition A (Active Folio)</p>
                            <p className="mt-1 text-slate-700">{book.title} ({book.pub_year}) · {book.edition || 'Primary'}</p>
                            <p className="mt-1 text-slate-600 line-clamp-3">{book.synopsis}</p>
                          </div>
                          <div className="rounded border border-amber-200 bg-amber-50/50 p-2 text-[11px]">
                            <p className="font-bold text-amber-950">Edition B (Critical Apparatus / OCR)</p>
                            <p className="mt-1 text-amber-900">
                              Manifest: {(resolvedManifestUrl ?? 'Internal IIIF v3/v4 Manifest').slice(0, 48)}… ({fuzzyOcrHits.length} fuzzy OCR hit(s))
                            </p>
                            <p className="mt-1 text-stone-700">
                              STEM Audio MathML: <span className="font-mono text-[10px]">{stemVerbalized}</span>
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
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
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-amber-950">
                          IndicDocLayout · Parallel Bilingual Manuscript Alignment
                        </span>
                        <button
                          type="button"
                          onClick={() => setIndicLayoutOpen((v) => !v)}
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          {indicLayoutOpen ? 'Hide Folio Blocks' : 'Inspect IndicDocLayout Blocks'}
                        </button>
                      </div>
                      {indicLayoutOpen && (
                        <div className="grid gap-1.5">
                          {segmentIndicManuscriptParallelFolio(
                            book.synopsis || `${book.title}\n${book.authors.join(', ')}\n[Margin] Bilingual critical commentary`,
                            quotesNotes
                          ).map((blk) => (
                            <div
                              key={blk.blockId}
                              className="grid gap-2 rounded-lg border border-amber-200 bg-white p-2 sm:grid-cols-2"
                            >
                              <div>
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                                  {blk.regionLabel} · {blk.bboxPercent}
                                </span>
                                <p className="mt-1 text-[11px] font-medium text-stone-800">{blk.sourceText}</p>
                              </div>
                              <p className="text-[11px] text-slate-600">{blk.englishGloss}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {l('Previous Page', 'पिछला पृष्ठ')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages || 5000, p + 1))}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {l('Next Page', 'अगला पृष्ठ')}
                    </button>
                  </div>
                  {book.digital_url && (
                    <a
                      href={book.digital_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />{' '}
                      {l('Launch External Full Edition', 'पूर्ण संस्करण खोलें')}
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
                <span className="font-semibold">
                  {l('Private Reading Log:', 'निजी पठन लॉग:')}
                </span>{' '}
                {l(
                  'Your progress, bookmarks, and quotes are protected by owner-only RLS and visible only to you.',
                  'आपकी प्रगति, बुकमार्क और नोट्स केवल आपको दिखाई देते हैं (RLS सुरक्षित)।'
                )}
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
                  <span>{l('Reading Progress', 'पठन प्रगति')}</span>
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
                  {mediaMode === 'audio'
                    ? l('Current Minute', 'वर्तमान मिनट')
                    : l('Current Page', 'वर्तमान पृष्ठ')}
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
                  {mediaMode === 'audio'
                    ? l('Total Minutes', 'कुल मिनट')
                    : l('Total Pages', 'कुल पृष्ठ')}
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
                  <span className="text-xs font-semibold text-slate-700">
                    {l('Bookmarks', 'बुकमार्क')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleBookmarkPage}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Bookmark className="h-3 w-3 text-amber-500" />
                    {bookmarks.includes(currentPage)
                      ? `Remove ${unitPrefix}${currentPage}`
                      : `Bookmark ${unitPrefix}${currentPage}`}
                  </button>
                </div>
                {bookmarks.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {bookmarks.map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => {
                          setCurrentPage(pg);
                          if (mediaMode === 'audio' && audioRef.current) {
                            audioRef.current.currentTime = pg * 60;
                          }
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          pg === currentPage
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {unitPrefix}
                        {pg}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    {l('No bookmarks saved yet.', 'अभी तक कोई बुकमार्क नहीं सहेजा गया।')}
                  </p>
                )}
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                {l('Favorite Quotes & Personal Notes', 'पसंदीदा उद्धरण व निजी नोट्स')}
                <textarea
                  rows={5}
                  maxLength={10000}
                  value={quotesNotes}
                  onChange={(e) => setQuotesNotes(e.target.value)}
                  placeholder={l(
                    'Capture memorable quotes, key arguments, or personal reflections…',
                    'महत्वपूर्ण उद्धरण, मुख्य विचार या निजी टिप्पणियाँ लिखें…'
                  )}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800"
                />
              </label>

              {/* W3C Web Annotations (oa:Annotation JSON-LD #8) */}
              {onSaveWebAnnotation && (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-950">
                      W3C Web Annotations ({bookAnnotations.length})
                    </span>
                    {bookAnnotations.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            JSON.stringify(
                              bookAnnotations.map((a) => ({
                                '@context': 'http://www.w3.org/ns/anno.jsonld',
                                id: `urn:uuid:${a.id}`,
                                type: 'Annotation',
                                motivation: a.motivation,
                                body: { type: 'TextualBody', value: a.body_value, format: a.body_format },
                                target: { source: book.id, selector: a.target_selector },
                              })),
                              null,
                              2
                            ),
                            `${book.id.slice(0, 8)}-annotations.jsonld`,
                            'application/ld+json'
                          )
                        }
                        className="font-semibold text-sky-800 underline"
                      >
                        Export JSON-LD
                      </button>
                    )}
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={annQuote}
                      onChange={(e) => setAnnQuote(e.target.value)}
                      placeholder="Selected quote / fragment"
                      className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px]"
                    />
                    <select
                      aria-label="Annotation visibility"
                      value={annVisibility}
                      onChange={(e) => setAnnVisibility(e.target.value as 'Private' | 'Public')}
                      className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="Public">Public Scholarly Note</option>
                      <option value="Private">Private Highlight</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-900">
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={annUseRegion}
                        onChange={(e) => setAnnUseRegion(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-sky-300"
                      />
                      Pin 2D Folio Region (<code className="font-mono">#xywh=percent</code>)
                    </label>
                    {annUseRegion && (
                      <input
                        type="text"
                        aria-label="Fragment x,y,w,h percentages"
                        value={annXywh}
                        onChange={(e) => setAnnXywh(e.target.value)}
                        placeholder="12,18,64,22"
                        className="w-32 rounded border border-sky-200 bg-white px-2 py-0.5 font-mono text-[11px]"
                      />
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Commentary or tag..."
                      className="flex-1 rounded border border-sky-200 bg-white px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!member) {
                          onOpenAuth();
                          return;
                        }
                        if (!annBody.trim()) return;
                        const cleanXywh = annXywh.trim().replace(/[^0-9.,]/g, '') || '12,18,64,22';
                        await onSaveWebAnnotation({
                          bookId: book.id,
                          motivation: annUseRegion ? 'describing' : annQuote.trim() ? 'highlighting' : 'commenting',
                          selector: annUseRegion
                            ? {
                                type: 'FragmentSelector',
                                value: `xywh=percent:${cleanXywh}`,
                                exact: annQuote.trim() || undefined,
                                page: currentPage,
                              }
                            : {
                                type: 'TextQuoteSelector',
                                exact: annQuote.trim() || undefined,
                                page: currentPage,
                              },
                          bodyValue: annBody.trim(),
                          visibility: annVisibility,
                        });
                        setAnnBody('');
                        setAnnQuote('');
                        setSavedToast(
                          annUseRegion
                            ? 'Hypothesis 2D Fragment Annotation published!'
                            : 'W3C Web Annotation published!'
                        );
                      }}
                      className="rounded bg-sky-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                    >
                      Annotate
                    </button>
                  </div>
                  {bookAnnotations.slice(0, 3).map((a) => (
                    <div key={a.id} className="rounded border border-sky-100 bg-white p-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sky-900">p.{a.target_selector.page ?? 1}</span>
                        <button
                          type="button"
                          onClick={() => setAnnBody(`Reply to "${a.body_value.slice(0, 28)}…": `)}
                          className="text-[10px] font-semibold text-sky-700 hover:underline"
                        >
                          Thread Reply
                        </button>
                      </div>
                      {a.target_selector.type === 'FragmentSelector' && a.target_selector.value && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
                          {a.target_selector.value}
                        </span>
                      )}
                      {a.target_selector.exact && (
                        <span className="italic text-stone-500"> &ldquo;{a.target_selector.exact}&rdquo;</span>
                      )}
                      <p className="text-stone-800">{a.body_value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {l('Close', 'बंद करें')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {member
                  ? saving
                    ? l('Saving…', 'सहेजा जा रहा है…')
                    : l('Save Progress & Notes', 'प्रगति व नोट्स सहेजें')
                  : l('Sign In to Save Notes', 'नोट्स सहेजने हेतु लॉगिन करें')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
