import React, { useMemo, useState } from 'react';
import {
  Compass,
  Download,
  Globe,
  HardDrive,
  Mic,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Book, OralHistory } from '../schemas/index.ts';
import type { EnrichedBook } from '../domain/index.ts';
import {
  buildKiwixZimManifestJson,
  buildVirtualShelfNeighbors,
  evaluateTasteQuizMatches,
  rerankCalibratedFairRecommendations,
  splitSanskritSandhiCompounds,
} from '../domain/index.ts';
import {
  queryNlwebAsk,
  resolveOpenUrlQuery,
  startBrowserVoiceSearch,
} from '../services/phase11StandardsApis.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import { UI_LANGUAGE_OPTIONS, useI18n, type UiLanguage } from '../i18n/translations.ts';

interface Phase11DiscoveryLabModalProps {
  books: Book[];
  oralHistories: OralHistory[];
  enrichedCatalog: EnrichedBook[];
  kidsMode: boolean;
  onToggleKidsMode: (next: boolean) => void;
  onApplySearchQuery: (query: string) => void;
  onSelectBook: (item: EnrichedBook) => void;
  onClose: () => void;
}

export const Phase11DiscoveryLabModal: React.FC<Phase11DiscoveryLabModalProps> = ({
  books,
  oralHistories,
  enrichedCatalog,
  kidsMode,
  onToggleKidsMode,
  onApplySearchQuery,
  onSelectBook,
  onClose,
}) => {
  const { lang, setLang } = useI18n();
  const [centerBookId, setCenterBookId] = useState<string>(books[0]?.id ?? '');
  const [quizMood, setQuizMood] = useState<string>('Analytical');
  const [quizPace, setQuizPace] = useState<Book['pace'] | 'Any'>('Any');
  const [quizFormat, setQuizFormat] = useState<Book['format'] | 'Any'>('Any');
  const [sandhiInput, setSandhiInput] = useState<string>('अर्थशास्त्रनीति');
  const [voiceLang, setVoiceLang] = useState<string>('hi-IN');
  const [voiceStatus, setVoiceStatus] = useState<string>('');
  const [nlwebQuery, setNlwebQuery] = useState<string>('distributed systems consensus');
  const [nlwebOutput, setNlwebOutput] = useState<string>('');
  const [openUrlIsbn, setOpenUrlIsbn] = useState<string>('9781449373320');
  const [openUrlResult, setOpenUrlResult] = useState<string>('');

  const shelfNeighbors = useMemo(
    () => buildVirtualShelfNeighbors(books, centerBookId, 3),
    [books, centerBookId]
  );

  const quizMatches = useMemo(
    () => evaluateTasteQuizMatches(books, { mood: quizMood, pace: quizPace, format: quizFormat }),
    [books, quizMood, quizPace, quizFormat]
  );

  const fairRecs = useMemo(
    () => rerankCalibratedFairRecommendations(books, ['Computer Science', 'Classics'], 4),
    [books]
  );

  const sandhiStems = useMemo(() => splitSanskritSandhiCompounds(sandhiInput), [sandhiInput]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Discovery & Indic NLP Lab"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Global Discovery, Virtual Shelf Browse &amp; Indic Speech Lab
            </h2>
            <p className="text-xs text-slate-500">
              DSpace 10 Languages · Evergreen Kid&apos;s OPAC · VuFind Call-Number Carousel · AI4Bharat Sandhi · NLWeb /ask · OpenURL Z39.88 · Kiwix ZIM
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Global Discovery Lab"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Regional UI Pack Switcher (DSpace 10 Languages) & Kid's OPAC */}
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
              <Globe className="h-4 w-4" /> Indian Regional UI Packs (DSpace 10 Standard) &amp; Kid&apos;s OPAC
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={kidsMode}
                onChange={(e) => onToggleKidsMode(e.target.checked)}
                className="rounded border-emerald-400"
              />
              Kid&apos;s OPAC Discovery Mode (Evergreen 3.16)
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {UI_LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLang(opt.code as UiLanguage)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border ${
                  lang === opt.code
                    ? 'border-emerald-700 bg-emerald-800 text-white'
                    : 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50'
                }`}
              >
                {opt.native} ({opt.code.toUpperCase()})
              </button>
            ))}
          </div>
        </section>

        {/* 2. Sequential Virtual Call-Number Shelf Carousel */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Compass className="h-4 w-4 text-emerald-700" /> Virtual Call-Number Shelf Range Carousel
            </span>
            <select
              aria-label="Center call number title"
              value={centerBookId}
              onChange={(e) => setCenterBookId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.call_number} — {b.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {shelfNeighbors.map((b) => {
              const enriched = enrichedCatalog.find((e) => e.book.id === b.id);
              const isCenter = b.id === centerBookId;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    if (enriched) {
                      onSelectBook(enriched);
                      onClose();
                    }
                  }}
                  className={`w-44 shrink-0 rounded-xl border p-2.5 text-left transition ${
                    isCenter
                      ? 'border-emerald-600 bg-emerald-50 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-emerald-400'
                  }`}
                >
                  <p className="font-mono text-[10px] font-bold text-emerald-800">{b.call_number}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-900">{b.title}</p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {enriched ? `${enriched.availableCopies}/${enriched.totalCopies} avail` : b.format}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Indic Sandhi Compound Splitter & Bhashini / Web Speech Voice Search */}
        <section className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
            <p className="text-xs font-bold text-indigo-950">
              AI4Bharat Sanskrit Sandhi / Samāsa Query Splitter
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={sandhiInput}
                onChange={(e) => setSandhiInput(e.target.value)}
                aria-label="Sanskrit Sandhi input"
                className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onApplySearchQuery(sandhiStems.join(' '));
                  onClose();
                }}
                className="rounded-lg bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-800"
              >
                Search Stems
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {sandhiStems.map((s) => (
                <span key={s} className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-900">
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950">
              <Mic className="h-3.5 w-3.5" /> Multilingual Indic Voice Search (Bhashini / Web Speech)
            </p>
            <div className="flex gap-2">
              <select
                aria-label="Voice ASR language"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs"
              >
                <option value="hi-IN">Hindi (hi-IN)</option>
                <option value="en-IN">Indian English (en-IN)</option>
                <option value="ta-IN">Tamil (ta-IN)</option>
                <option value="bn-IN">Bengali (bn-IN)</option>
                <option value="mr-IN">Marathi (mr-IN)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setVoiceStatus('Listening for spoken query...');
                  startBrowserVoiceSearch(
                    voiceLang,
                    (transcript) => {
                      setVoiceStatus(`Recognized: "${transcript}"`);
                      onApplySearchQuery(transcript);
                      onClose();
                    },
                    (errMsg) => setVoiceStatus(errMsg)
                  );
                }}
                className="rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Speak Query
              </button>
            </div>
            {voiceStatus && <p className="text-[11px] text-amber-900">{voiceStatus}</p>}
          </div>
        </section>

        {/* 4. Zero-History Visual Taste Quiz & P-Fair / Calibrated Recommendations */}
        <section className="rounded-xl border border-purple-200 bg-purple-50/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-950">
              <Sparkles className="h-4 w-4" /> Zero-History Taste Quiz (&quot;Reading Roulette&quot;) &amp; P-Fair Calibrator
            </span>
            <span className="text-[11px] text-purple-800">{fairRecs.calibrationNote}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select aria-label="Taste mood" value={quizMood} onChange={(e) => setQuizMood(e.target.value)} className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-xs">
              <option value="Analytical">Analytical</option>
              <option value="Inspiring">Inspiring</option>
              <option value="Reflective">Reflective</option>
              <option value="Warm">Warm</option>
            </select>
            <select aria-label="Taste pace" value={quizPace ?? 'Any'} onChange={(e) => setQuizPace((e.target.value === 'Any' ? 'Any' : e.target.value) as Book['pace'] | 'Any')} className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-xs">
              <option value="Any">Any Pace</option>
              <option value="Fast">Fast Pace</option>
              <option value="Medium">Medium Pace</option>
              <option value="Slow">Deep / Slow</option>
            </select>
            <select aria-label="Taste format" value={quizFormat} onChange={(e) => setQuizFormat((e.target.value === 'Any' ? 'Any' : e.target.value) as Book['format'] | 'Any')} className="rounded-lg border border-purple-200 bg-white px-2 py-1 text-xs">
              <option value="Any">Any Format</option>
              <option value="Ebook">Ebook</option>
              <option value="Paperback">Paperback</option>
              <option value="Hardcover">Hardcover</option>
            </select>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {quizMatches.map((b) => {
              const enr = enrichedCatalog.find((e) => e.book.id === b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    if (enr) {
                      onSelectBook(enr);
                      onClose();
                    }
                  }}
                  className="flex items-center justify-between rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-left text-xs hover:bg-purple-50"
                >
                  <span className="truncate font-semibold text-slate-900">{b.title}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-purple-700">{b.format}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Microsoft NLWeb /ask, Inbound OpenURL Z39.88 & Kiwix/OpenZIM */}
        <section className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Search className="h-3.5 w-3.5 text-emerald-700" /> Microsoft NLWeb <code>/ask</code> Schema.org Endpoint
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={nlwebQuery}
                onChange={(e) => setNlwebQuery(e.target.value)}
                aria-label="NLWeb query"
                className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => void queryNlwebAsk(nlwebQuery).then((res) => setNlwebOutput(JSON.stringify(res, null, 2).slice(0, 420)))}
                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Ask NLWeb
              </button>
            </div>
            {nlwebOutput && (
              <pre className="max-h-28 overflow-auto rounded bg-slate-900 p-2 text-[10px] text-emerald-200">
                {nlwebOutput}
              </pre>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <p className="text-xs font-bold text-slate-800">
              Inbound OpenURL (Z39.88) Resolver &amp; Kiwix/OpenZIM Rural Bundle
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={openUrlIsbn}
                onChange={(e) => setOpenUrlIsbn(e.target.value)}
                aria-label="OpenURL ISBN"
                className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => void resolveOpenUrlQuery({ isbn: openUrlIsbn }).then((r) => setOpenUrlResult(JSON.stringify(r, null, 2).slice(0, 320)))}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                Resolve OpenURL
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    buildKiwixZimManifestJson(books, oralHistories),
                    'nalanda-kiwix-openzim-manifest.json',
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900"
              >
                <HardDrive className="h-3 w-3" /> <Download className="h-3 w-3" /> Kiwix ZIM
              </button>
            </div>
            {openUrlResult && (
              <pre className="max-h-24 overflow-auto rounded bg-slate-900 p-2 text-[10px] text-amber-200">
                {openUrlResult}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
