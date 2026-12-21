import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  CreditCard,
  Disc,
  Download,
  Ear,
  Layers,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type {
  AlternativeFormatRequest,
  Book,
  DiyMemoryLabBooking,
  EquipmentBundle,
  EquipmentItem,
  Loan,
  Member,
  Reservation,
  StudySpace,
} from '../schemas/index.ts';
import {
  SIFT_LITERACY_SCENARIOS,
  checkEquipmentBundleAvailability,
  evaluateReadingBingoBoard,
  evaluateSiftScenarioChoice,
  issueW3cVerifiableBadgeJsonLd,
  resolvePatronNoticeChannels,
  type NoticeChannelMatrix,
} from '../domain/index.ts';
import { fetchOpdsAuthDocument } from '../services/phase11StandardsApis.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface Phase11PatronServicesPanelProps {
  currentMember: Member;
  books: Book[];
  loans: Loan[];
  reservations: Reservation[];
  studySpaces: StudySpace[];
  equipmentItems: EquipmentItem[];
  equipmentBundles: EquipmentBundle[];
  memoryLabBookings: DiyMemoryLabBooking[];
  altFormatRequests: AlternativeFormatRequest[];
  onIssueVirtualCard: () => Promise<void>;
  onSaveNoticePrefs: (prefs: Record<string, unknown>) => Promise<void>;
  onPlaceBatchHoldGroup: (bookIds: string[]) => Promise<void>;
  onBookMemoryLab: (input: {
    station_name: string;
    media_format: DiyMemoryLabBooking['media_format'];
    booking_date: string;
    slot: DiyMemoryLabBooking['slot'];
    usb_checklist_confirmed: boolean;
  }) => Promise<void>;
  onRequestAltFormat: (input: {
    bookId: string;
    requestedFormat: AlternativeFormatRequest['requested_format'];
  }) => Promise<void>;
}

export const Phase11PatronServicesPanel: React.FC<Phase11PatronServicesPanelProps> = ({
  currentMember,
  books,
  loans,
  studySpaces,
  equipmentItems,
  equipmentBundles,
  memoryLabBookings,
  altFormatRequests,
  onIssueVirtualCard,
  onSaveNoticePrefs,
  onPlaceBatchHoldGroup,
  onBookMemoryLab,
  onRequestAltFormat,
}) => {
  const [noticeState, setNoticeState] = useState<NoticeChannelMatrix>(() =>
    resolvePatronNoticeChannels(
      (currentMember.notice_preferences ?? {}) as Partial<NoticeChannelMatrix>,
      currentMember.role
    )
  );
  const [selectedHoldBookIds, setSelectedHoldBookIds] = useState<string[]>(() =>
    books.slice(0, 2).map((b) => b.id)
  );
  const [opdsAuthDoc, setOpdsAuthDoc] = useState<string>('');
  const [labFormat, setLabFormat] = useState<DiyMemoryLabBooking['media_format']>('VHS-to-MP4');
  const [labDate, setLabDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [usbChecked, setUsbChecked] = useState<boolean>(true);
  const [altBookId, setAltBookId] = useState<string>(books[0]?.id ?? '');
  const [altFmt, setAltFmt] = useState<AlternativeFormatRequest['requested_format']>('DAISY_Audio');
  const [sensoryFilter, setSensoryFilter] = useState<'All' | 'Silent' | 'Collaborative'>('All');
  const [wayfindShelf, setWayfindShelf] = useState<string>('Bay C · 005 Computer Science');
  const [siftIdx, setSiftIdx] = useState<number>(0);
  const [siftAnswer, setSiftAnswer] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const bingo = useMemo(() => evaluateReadingBingoBoard(loans, books), [loans, books]);
  const activeScenario = SIFT_LITERACY_SCENARIOS[siftIdx] ?? SIFT_LITERACY_SCENARIOS[0]!;
  const siftFeedback =
    siftAnswer !== null ? evaluateSiftScenarioChoice(activeScenario.id, siftAnswer) : null;

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            Digital Wallet, Accessibility Desk, Memory Lab &amp; SIFT Literacy
          </h3>
          <p className="text-xs text-slate-600">
            Palace Virtual Card · Notice Channel Matrix · Batch Hold Groups · 5×5 Reading Bingo &amp; W3C OpenBadges 3.0 · Sugamya/DAISY · DIY Memory Lab
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-800 px-3 py-1 text-xs font-semibold text-white">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* 1. Palace Virtual Library Card & OPDS Auth */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <CreditCard className="h-4 w-4 text-emerald-700" /> Instant Virtual Digital Library Card
            </span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
              {currentMember.virtual_card_code || 'Ready to Issue'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600">
            Instant self-service barcode for Readium/Palace OPDS 2.0 e-lending without desk visit.
            {currentMember.virtual_card_expires_at ? ` Expires: ${currentMember.virtual_card_expires_at}` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onIssueVirtualCard().then(() => notify('Virtual Digital Card issued (90d).'))}
              className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Issue / Renew Virtual Card
            </button>
            <button
              type="button"
              onClick={() => void fetchOpdsAuthDocument().then((d) => setOpdsAuthDoc(JSON.stringify(d, null, 2).slice(0, 260)))}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Inspect OPDS Auth v1.0
            </button>
          </div>
          {opdsAuthDoc && <pre className="max-h-20 overflow-auto rounded bg-slate-900 p-2 text-[10px] text-emerald-200">{opdsAuthDoc}</pre>}
        </div>

        {/* 2. Notice Channel Matrix */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Bell className="h-4 w-4 text-amber-600" /> Koha 25.05 Notice Channel Matrix
            </span>
            <button
              type="button"
              onClick={() =>
                void onSaveNoticePrefs(noticeState as unknown as Record<string, unknown>).then(() =>
                  notify('Notice preferences saved.')
                )
              }
              className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Save Channels
            </button>
          </div>
          <div className="space-y-1 text-[11px]">
            {(['dueSoon', 'overdueAlert', 'holdReady', 'expiryWarning'] as const).map((evKey) => (
              <div key={evKey} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1">
                <span className="font-semibold capitalize text-slate-700">{evKey.replace(/([A-Z])/g, ' $1')}</span>
                <div className="flex gap-2">
                  {(['email', 'push', 'smsDigest'] as const).map((ch) => (
                    <label key={ch} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noticeState[evKey][ch]}
                        onChange={(e) =>
                          setNoticeState((prev) => ({
                            ...prev,
                            [evKey]: { ...prev[evKey], [ch]: e.target.checked },
                          }))
                        }
                      />
                      <span>{ch === 'smsDigest' ? 'SMS' : ch}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Batch Hold Group ("Fill 1 -> Auto-Cancel Siblings") & Equipment Bundles */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Layers className="h-4 w-4 text-indigo-700" /> Batch Hold Groups &amp; Multi-Asset Bundles
          </p>
          <p className="text-[11px] text-slate-600">
            Select 2+ alternatives: once staff fills the first available copy, remaining holds auto-cancel.
          </p>
          <div className="max-h-24 overflow-y-auto space-y-1 rounded border border-slate-100 p-1.5">
            {books.slice(0, 5).map((b) => (
              <label key={b.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedHoldBookIds.includes(b.id)}
                  onChange={(e) =>
                    setSelectedHoldBookIds((prev) =>
                      e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                    )
                  }
                />
                <span className="truncate">{b.title}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={selectedHoldBookIds.length < 2}
            onClick={() =>
              void onPlaceBatchHoldGroup(selectedHoldBookIds).then(() =>
                notify(`Grouped ${selectedHoldBookIds.length} holds under one fill-first batch.`)
              )
            }
            className="rounded-lg bg-indigo-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
          >
            Place Batch Group Hold ({selectedHoldBookIds.length})
          </button>
          <div className="pt-1 border-t border-slate-100 text-[11px] space-y-1">
            {equipmentBundles.slice(0, 2).map((bun) => {
              const status = checkEquipmentBundleAvailability(bun.equipment_ids, equipmentItems);
              return (
                <div key={bun.id} className="flex items-center justify-between text-slate-700">
                  <span className="truncate font-medium">{bun.bundle_name}</span>
                  <span className={status.available ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                    {status.available ? 'Kit Ready' : 'Busy'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. 5x5 Reading Bingo & W3C OpenBadges 3.0 VCDM Credential Wallet */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Award className="h-4 w-4 text-purple-700" /> Reading Bingo ({bingo.completedCount}/5) &amp; W3C VCDM
            </span>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  issueW3cVerifiableBadgeJsonLd({
                    recipientName: currentMember.full_name,
                    recipientId: currentMember.id,
                    achievementTitle: 'Nalanda OpenBadges 3.0 Reading Scholar',
                    description: `Completed ${bingo.completedCount}/5 Reading Bingo milestones.`,
                    criteriaSummary: 'Verified loan & literacy activity via Nalanda Granthalaya.',
                  }),
                  `${currentMember.member_code}-openbadge3.jsonld`,
                  'application/ld+json'
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-900"
            >
              <Download className="h-3 w-3" /> Export OpenBadges 3.0 VC
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {bingo.cells.map((cell) => (
              <div
                key={cell.id}
                className={`rounded border px-2 py-1 text-[11px] ${
                  cell.completed ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold' : 'border-slate-200 text-slate-600'
                }`}
              >
                {cell.completed ? '✓ ' : '○ '}
                {cell.label}
              </div>
            ))}
          </div>
        </div>

        {/* 5. Sugamya / DAISY Alternative-Format Desk & DIY Memory Lab */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Ear className="h-4 w-4 text-teal-700" /> Sugamya / DAISY Accessible Format Desk
          </p>
          <div className="flex flex-wrap gap-1.5">
            <select aria-label="Accessible format title" value={altBookId} onChange={(e) => setAltBookId(e.target.value)} className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs">
              {books.slice(0, 8).map((b) => (
                <option key={b.id} value={b.id}>{b.title}</option>
              ))}
            </select>
            <select aria-label="Accessible format target" value={altFmt} onChange={(e) => setAltFmt(e.target.value as AlternativeFormatRequest['requested_format'])} className="rounded border border-slate-300 px-2 py-1 text-xs">
              <option value="DAISY_Audio">DAISY Audio</option>
              <option value="BRF_Braille">BRF Braille</option>
              <option value="LargePrint_EPUB">Large-Print EPUB</option>
              <option value="Tagged_PDF_UA2">PDF/UA-2</option>
            </select>
            <button
              type="button"
              onClick={() => void onRequestAltFormat({ bookId: altBookId, requestedFormat: altFmt }).then(() => notify('Sugamya/DAISY remediation request queued.'))}
              className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Request
            </button>
          </div>
          <p className="text-[11px] text-slate-500">{altFormatRequests.length} active accessible format request(s).</p>

          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Disc className="h-3.5 w-3.5 text-rose-700" /> Public DIY Memory Lab (VHS / Cassette / Film)
            </p>
            <div className="flex flex-wrap gap-1.5">
              <select aria-label="Memory Lab format" value={labFormat} onChange={(e) => setLabFormat(e.target.value as DiyMemoryLabBooking['media_format'])} className="rounded border border-slate-300 px-2 py-1 text-xs">
                <option value="VHS-to-MP4">VHS-to-MP4</option>
                <option value="AudioCassette-to-WAV">Audio Cassette-to-WAV</option>
                <option value="SlideFilm-Scan">Slide Film Scanner</option>
                <option value="8mm-Reel">8mm Reel</option>
              </select>
              <input type="date" aria-label="Memory Lab date" value={labDate} onChange={(e) => setLabDate(e.target.value)} className="rounded border border-slate-300 px-2 py-1 text-xs" />
              <label className="inline-flex items-center gap-1 text-[11px]">
                <input type="checkbox" checked={usbChecked} onChange={(e) => setUsbChecked(e.target.checked)} /> Bring USB (32GB+)
              </label>
              <button
                type="button"
                onClick={() =>
                  void onBookMemoryLab({
                    station_name: `Memory Lab · ${labFormat}`,
                    media_format: labFormat,
                    booking_date: labDate,
                    slot: 'Afternoon',
                    usb_checklist_confirmed: usbChecked,
                  }).then(() => notify('Memory Lab station booked.'))
                }
                className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white"
              >
                Book Lab ({memoryLabBookings.length})
              </button>
            </div>
          </div>
        </div>

        {/* 6. Sensory Zone Floor Map & SIFT Information/AI Literacy Lab */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-sky-700" /> Sensory Floor Map &amp; Turn-by-Turn Wayfinder
            </span>
            <select aria-label="Sensory zone filter" value={sensoryFilter} onChange={(e) => setSensoryFilter(e.target.value as 'All' | 'Silent' | 'Collaborative')} className="rounded border border-slate-300 px-2 py-0.5 text-[11px]">
              <option value="All">All Sensory Zones</option>
              <option value="Silent">Silent / Low-Glare</option>
              <option value="Collaborative">Collaborative</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1">
            {studySpaces
              .filter((sp) => sensoryFilter === 'All' || (sensoryFilter === 'Silent' ? sp.space_type === 'SilentDesk' : sp.space_type === 'GroupPod'))
              .slice(0, 4)
              .map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setWayfindShelf(`Floor ${sp.floor} · ${sp.wing} -> ${sp.name}`)}
                  className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900"
                >
                  {sp.name} ({sp.space_type === 'SilentDesk' ? 'Silent · Low Light' : 'Active Group'})
                </button>
              ))}
          </div>
          <p className="rounded bg-sky-50/70 px-2 py-1 text-[11px] text-sky-950">
            Route: Main Gate → North Staircase → {wayfindShelf}
          </p>

          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" /> Gamified SIFT AI-Literacy Lab
              </span>
              <button
                type="button"
                onClick={() => {
                  setSiftIdx((i) => (i + 1) % SIFT_LITERACY_SCENARIOS.length);
                  setSiftAnswer(null);
                }}
                className="text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Next Case
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-800">{activeScenario.question}</p>
            <div className="space-y-1">
              {activeScenario.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSiftAnswer(idx)}
                  className={`block w-full rounded border px-2 py-1 text-left text-[11px] ${
                    siftAnswer === idx ? 'border-emerald-600 bg-emerald-50 font-semibold' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {siftFeedback && (
              <p className={`text-[11px] font-semibold ${siftFeedback.passed ? 'text-emerald-700' : 'text-amber-700'}`}>
                {siftFeedback.feedback}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
