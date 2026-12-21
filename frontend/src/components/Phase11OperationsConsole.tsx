import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookCheck,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileCode2,
  GitBranch,
  Globe,
  Lock,
  Radio,
  Shield,
  Train,
  Wrench,
} from 'lucide-react';
import type {
  Book,
  BookDonation,
  BulkEditProfile,
  CounterUsageReport,
  IllRequest,
  KbartHolding,
  LibrarySettings,
  Loan,
  OralHistory,
  PatronIncident,
  PreservationTrain,
  Reservation,
  SerialRoutingList,
  SerialSubscription,
  ShiftHandover,
} from '../schemas/index.ts';
import {
  analyzeErmPackageOverlapAndCpu,
  buildIllAlternativeSuggestions,
  classifyIndicManuscriptRegions,
  computePseudonymizedLoanHash,
  computeResharePodAnalytics,
  convertIndicEraYearToGregorian,
  detectSemanticMarcDuplicates,
  evaluateFloatingBranchCap,
  evaluateNisoPrivacyCompliance,
  evaluateShelvingLocationHoldPolicy,
  evaluateStandingOrderFxVariance,
  formatSerialRoutingSlip,
  mineWebVttTranscriptEntities,
  parseEdifactMessageTree,
  predictNextSerialIssues,
  previewBulkEditProfileDryRun,
  reconcileBookClubKitReturn,
  summarizeDonorStewardshipImpact,
  validateKbartRp92026Compliance,
} from '../domain/index.ts';
import {
  fetchActivityPubOutbox,
  searchGokbRemotePackages,
} from '../services/phase11StandardsApis.ts';

interface Phase11OperationsConsoleProps {
  books: Book[];
  loans: Loan[];
  reservations: Reservation[];
  donations: BookDonation[];
  illRequests: IllRequest[];
  oralHistories: OralHistory[];
  serialSubs: SerialSubscription[];
  kbartHoldings: KbartHolding[];
  counterReports: CounterUsageReport[];
  settings: LibrarySettings;
  incidents: PatronIncident[];
  handovers: ShiftHandover[];
  routingLists: SerialRoutingList[];
  bulkProfiles: BulkEditProfile[];
  preservationTrains: PreservationTrain[];
  onFulfillBatchHold: (reservationId: string) => Promise<number>;
  onPseudonymizeLoans: () => Promise<number>;
  onRecordIncident: (input: Omit<PatronIncident, 'id' | 'reported_by' | 'created_at'>) => Promise<void>;
  onSaveHandover: (input: Omit<ShiftHandover, 'id' | 'staff_name' | 'created_at'>) => Promise<void>;
  onAdvanceTrain: (id: string) => Promise<void>;
  onSaveBulkProfile: (input: Omit<BulkEditProfile, 'id' | 'last_run_at' | 'created_at'>) => Promise<void>;
  onAdvanceRouting: (id: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<LibrarySettings>) => Promise<void>;
}

export const Phase11OperationsConsole: React.FC<Phase11OperationsConsoleProps> = ({
  books,
  loans,
  reservations,
  donations,
  illRequests,
  oralHistories,
  serialSubs,
  kbartHoldings,
  counterReports,
  settings,
  incidents,
  handovers,
  routingLists,
  bulkProfiles,
  preservationTrains,
  onFulfillBatchHold,
  onPseudonymizeLoans,
  onRecordIncident,
  onSaveHandover,
  onAdvanceTrain,
  onSaveBulkProfile,
  onAdvanceRouting,
  onUpdateSettings,
}) => {
  const [deskLocked, setDeskLocked] = useState(false);
  const [bulkFilter, setBulkFilter] = useState('Reference');
  const [bulkField, setBulkField] = useState<'language' | 'reading_level' | 'shelving_hold_policy' | 'is_cdl_restricted'>('shelving_hold_policy');
  const [bulkValue, setBulkValue] = useState('ReferenceBlocked');
  const [edifactSample, setEdifactSample] = useState(
    "UNH+1+ORDERS:D:96A:UN:EAN008'BGM+220+PO-2026-09+9'LIN+1++9781449373320:EN'QTY+21:2'PRI+AAA:450'UNT+6+1'"
  );
  const [kbartSample, setKbartSample] = useState(
    'publication_title\tprint_identifier\tonline_identifier\ttitle_url\tcoverage_depth\tpublication_type\nDesigning Data Systems\t9781449373320\t1449-3733\thttps://nalanda-library.org\tfulltext\tmonograph'
  );
  const [gokbQuery, setGokbQuery] = useState('DOAJ');
  const [gokbResult, setGokbResult] = useState('');
  const [fxAmount, setFxAmount] = useState(1200);
  const [fxCurrency, setFxCurrency] = useState<'USD' | 'EUR' | 'GBP'>('USD');
  const [eraYear, setEraYear] = useState(1945);
  const [eraCalendar, setEraCalendar] = useState<'VikramaSamvat' | 'Shaka'>('VikramaSamvat');
  const [colophonRaw, setColophonRaw] = useState('Chapter 1: Royal Policy\nIti Samvat 1945 Scribe Harishchandra\nRoyal Library Seal');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [bannerText, setBannerText] = useState(settings.global_alert_banner ?? '');
  const [activityPubPreview, setActivityPubPreview] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const dryRun = useMemo(
    () => previewBulkEditProfileDryRun(books, bulkFilter, bulkField, bulkValue),
    [books, bulkFilter, bulkField, bulkValue]
  );
  const edifactTree = useMemo(() => parseEdifactMessageTree(edifactSample), [edifactSample]);
  const kbartCheck = useMemo(() => validateKbartRp92026Compliance(kbartSample), [kbartSample]);
  const ermOverlap = useMemo(() => analyzeErmPackageOverlapAndCpu(kbartHoldings, counterReports), [kbartHoldings, counterReports]);
  const nisoPrivacy = useMemo(
    () =>
      evaluateNisoPrivacyCompliance({
        hasPseudonymization: true,
        kThreshold: 5,
        hasDpdpErasure: true,
        hasConsentTable: true,
        zeroAnonPiiExpose: true,
      }),
    []
  );
  const fxCalc = useMemo(() => evaluateStandingOrderFxVariance(fxAmount, fxCurrency, 84, 88.8), [fxAmount, fxCurrency]);
  const eraConverted = useMemo(() => convertIndicEraYearToGregorian(eraYear, eraCalendar), [eraYear, eraCalendar]);
  const layoutRegions = useMemo(() => classifyIndicManuscriptRegions(colophonRaw), [colophonRaw]);
  const distantListening = useMemo(
    () => (oralHistories[0] ? mineWebVttTranscriptEntities(oralHistories[0]) : null),
    [oralHistories]
  );
  const podStats = useMemo(() => computeResharePodAnalytics(illRequests), [illRequests]);
  const marcDups = useMemo(() => detectSemanticMarcDuplicates(books), [books]);
  const donorImpact = useMemo(() => summarizeDonorStewardshipImpact(donations, loans), [donations, loans]);
  const kitCheck = useMemo(() => reconcileBookClubKitReturn(10, 10, true), []);
  const serialPredictions = useMemo(
    () => (serialSubs[0] ? predictNextSerialIssues(serialSubs[0], serialSubs[0].volume, serialSubs[0].issue_number) : []),
    [serialSubs]
  );
  const groupHoldQueue = reservations.filter((r) => Boolean(r.hold_group_batch_id) && r.status === 'Queued');

  if (deskLocked) {
    return (
      <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-6 text-center space-y-3">
        <Lock className="mx-auto h-8 w-8 text-amber-800" />
        <h3 className="font-display text-lg font-bold text-amber-950">
          FOLIO Sunflower Staff Desk Locked (Idle Security Timeout)
        </h3>
        <p className="text-xs text-amber-900">
          Terminal suspended to protect patron records while unattended.
        </p>
        <button
          type="button"
          onClick={() => setDeskLocked(false)}
          className="rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white hover:bg-amber-900"
        >
          Unlock Staff Session
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-300 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            Enterprise Global Operations Console (FOLIO Trillium · Koha 26.05 · Evergreen 3.16 · Quipu PITS)
          </h3>
          <p className="text-xs text-slate-600">
            Repeatable Bulk Edit Dry-Run · EDIFACT Tree · GOKB / KBART RP-9-2026 · ERM Overlap &amp; CPU · Serial Routing · Pseudonymization · Quipu PITS · IndicDLP
          </p>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-800 px-3 py-1 text-xs font-semibold text-white">
              <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
            </span>
          )}
          <button
            type="button"
            onClick={() => setDeskLocked(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-950"
          >
            <Lock className="h-3.5 w-3.5" /> Lock Desk Terminal
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* 1. Global Alert Banner + Bulk Edit Dry-Run Profiles */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Globe className="h-4 w-4 text-emerald-700" /> VuFind Global Alert Banner &amp; FOLIO Trillium Bulk Edit
          </p>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              placeholder="Site-wide announcement (e.g. Exam Night Hours Extended till 23:00)"
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => void onUpdateSettings({ global_alert_banner: bannerText }).then(() => notify('Global notice updated.'))}
              className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Publish
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <input type="text" value={bulkFilter} onChange={(e) => setBulkFilter(e.target.value)} aria-label="Bulk query filter" className="rounded border border-slate-300 px-2 py-1 text-xs" />
            <select aria-label="Bulk target field" value={bulkField} onChange={(e) => setBulkField(e.target.value as typeof bulkField)} className="rounded border border-slate-300 px-1.5 py-1 text-xs">
              <option value="shelving_hold_policy">shelving_hold_policy</option>
              <option value="reading_level">reading_level</option>
              <option value="language">language</option>
            </select>
            <input type="text" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} aria-label="Bulk new value" className="rounded border border-slate-300 px-2 py-1 text-xs" />
          </div>
          <div className="rounded bg-slate-50 p-2 text-[11px] space-y-1">
            <p className="font-semibold">
              Dry-Run Matched: {dryRun.matchedCount} · Errors: {dryRun.errors.length} · Warnings: {dryRun.warnings.length}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void onSaveBulkProfile({
                    profile_name: `${bulkField}=${bulkValue}`,
                    target_type: 'Books',
                    query_filter: bulkFilter,
                    target_field: bulkField,
                    new_value: bulkValue,
                  }).then(() => notify(`Saved repeatable Bulk Edit profile (${bulkProfiles.length + 1}).`))
                }
                className="rounded border border-indigo-300 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-900"
              >
                Save Repeatable Profile ({bulkProfiles.length})
              </button>
              <button
                type="button"
                onClick={() => { setBulkFilter(''); setBulkValue(''); }}
                className="rounded border border-slate-300 px-2 py-0.5 text-slate-700"
              >
                Reset all
              </button>
            </div>
            <p className="text-[10px] text-slate-500">Semantic MARC duplicates flagged: {marcDups.length}</p>
          </div>
        </div>

        {/* 2. Batch Hold Group Fulfillment, Floating Caps & NISO Privacy Pseudonymization */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Shield className="h-4 w-4 text-sky-700" /> Hold Policies, Floating Caps &amp; NISO Privacy ({nisoPrivacy.scorePct}%)
          </p>
          <div className="rounded bg-sky-50/50 p-2 text-[11px] space-y-1">
            <p>
              Reference Shelf Check: {evaluateShelvingLocationHoldPolicy(books[0] ?? { format: 'Reference' }, 'patron').reason}
            </p>
            <p>
              {evaluateFloatingBranchCap('Main Library', 'Paperback', { 'Main Library::Paperback': 8 }, 25).reason}
            </p>
          </div>
          {groupHoldQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void onFulfillBatchHold(groupHoldQueue[0]!.id).then((c) => notify(`Fulfilled winner hold; auto-cancelled ${c} sibling(s).`))}
              className="rounded-lg bg-indigo-700 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Fulfill First Group Hold ({groupHoldQueue.length} queued)
            </button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <span className="text-[11px] text-slate-600">
              Sample Hash Token: <code>{computePseudonymizedLoanHash('patron-demo-id')}</code>
            </span>
            <button
              type="button"
              onClick={() => void onPseudonymizeLoans().then((n) => notify(`Pseudonymized ${n} closed loan record(s).`))}
              className="rounded-lg bg-sky-800 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Pseudonymize Closed Loans
            </button>
          </div>
        </div>

        {/* 3. EDIFACT Interactive Tree, GOKB Remote & KBART RP-9-2026 & ERM Overlap */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <FileCode2 className="h-4 w-4 text-indigo-700" /> EDIFACT Tree, GOKB Remote &amp; NISO RP-9-2026 KBART
          </p>
          <textarea rows={2} value={edifactSample} onChange={(e) => setEdifactSample(e.target.value)} aria-label="EDIFACT message input" className="w-full rounded border border-slate-300 p-1.5 font-mono text-[10px]" />
          <div className="max-h-20 overflow-y-auto rounded bg-slate-900 p-1.5 text-[10px] text-emerald-200">
            {edifactTree.segments.map((seg, i) => (
              <div key={`${seg.tag}-${i}`}>[{seg.tag}] {seg.meaning}: {seg.elements.join(' · ')}</div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px]">
            <input type="text" value={gokbQuery} onChange={(e) => setGokbQuery(e.target.value)} aria-label="GOKB search query" className="w-28 rounded border border-slate-300 px-2 py-0.5" />
            <button
              type="button"
              onClick={() => void searchGokbRemotePackages(gokbQuery).then((h) => setGokbResult(`GOKB hits: ${h.length} (${h[0]?.name ?? 'none'})`)).catch((e) => setGokbResult(e instanceof Error ? e.message : 'GOKB offline'))}
              className="rounded border border-indigo-300 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-900"
            >
              Query Remote GOKB
            </button>
            <button
              type="button"
              onClick={() => setKbartSample((s) => s)}
              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-900"
            >
              RP-9-2026: {kbartCheck.compliant ? 'Compliant' : 'Needs Review'}
            </button>
          </div>
          <p className="text-[11px] text-slate-600">
            ERM Overlap: {ermOverlap.overlapPct}% duplicates · Avg CPU ₹{ermOverlap.avgCostPerUseInr} {gokbResult ? `· ${gokbResult}` : ''}
          </p>
        </div>

        {/* 4. Serial Routing Lists, Standing Orders FX & Preservation Trains */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Train className="h-4 w-4 text-amber-700" /> Serial Routing, FX Hedging &amp; Preservation Trains
          </p>
          {serialPredictions.length > 0 && (
            <p className="rounded bg-amber-50/70 px-2 py-1 text-[11px] text-amber-950">
              Predicted Next Issues: {serialPredictions.map((p) => `${p.issueLabel} (${p.expectedDate})`).join(' · ')}
            </p>
          )}
          {routingLists.slice(0, 1).map((rl) => (
            <div key={rl.id} className="rounded border border-slate-200 p-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{rl.journal_title} ({rl.issue_label})</span>
                <button type="button" onClick={() => void onAdvanceRouting(rl.id).then(() => notify('Advanced serial routing holder.'))} className="rounded bg-amber-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Forward Next
                </button>
              </div>
              <pre className="whitespace-pre-wrap text-[10px] text-slate-600">
                {formatSerialRoutingSlip(rl.journal_title, rl.issue_label, rl.subscribers)}
              </pre>
            </div>
          ))}
          <div className="flex items-center gap-1.5 text-[11px]">
            <DollarSign className="h-3.5 w-3.5 text-emerald-700" />
            <input type="number" value={fxAmount} onChange={(e) => setFxAmount(Number(e.target.value))} aria-label="FX Standing order amount" className="w-20 rounded border border-slate-300 px-1.5 py-0.5" />
            <select value={fxCurrency} onChange={(e) => setFxCurrency(e.target.value as 'USD' | 'EUR' | 'GBP')} aria-label="FX currency" className="rounded border border-slate-300 px-1.5 py-0.5">
              <option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option>
            </select>
            <span className={fxCalc.hedgeAlert ? 'font-semibold text-rose-700' : 'text-slate-700'}>
              Spot ₹{fxCalc.spotInr.toLocaleString('en-IN')} ({fxCalc.varianceInr >= 0 ? '+' : ''}₹{fxCalc.varianceInr})
            </span>
          </div>
          {preservationTrains.slice(0, 2).map((tr) => (
            <div key={tr.id} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[11px]">
              <span><Wrench className="mr-1 inline h-3 w-3" /> {tr.train_name} · <strong>{tr.stage}</strong></span>
              <button type="button" onClick={() => void onAdvanceTrain(tr.id).then(() => notify('Advanced Preservation Train stage.'))} className="rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold">
                Next Stage
              </button>
            </div>
          ))}
        </div>

        {/* 5. Quipu PITS Incident Log & Shift Handover Ledger */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-rose-700" /> Patron Safety Incidents (`Quipu PITS`) &amp; Shift Handover
          </p>
          <div className="flex gap-1.5">
            <input type="text" value={incidentDesc} onChange={(e) => setIncidentDesc(e.target.value)} placeholder="Log desk safety or conduct event..." className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs" />
            <button
              type="button"
              onClick={() => {
                if (!incidentDesc.trim()) return;
                void onRecordIncident({
                  member_id: null,
                  patron_label: 'Reading Room Patron',
                  category: 'Conduct',
                  severity: 'Low',
                  description: incidentDesc.trim(),
                  suspension_until: null,
                  status: 'Open',
                }).then(() => { setIncidentDesc(''); notify('Incident logged.'); });
              }}
              className="rounded bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Log Incident ({incidents.length})
            </button>
          </div>
          <div className="flex gap-1.5">
            <input type="text" value={handoverNote} onChange={(e) => setHandoverNote(e.target.value)} placeholder="Bookdrop & shift handover note..." className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs" />
            <button
              type="button"
              onClick={() => {
                if (!handoverNote.trim()) return;
                void onSaveHandover({
                  shift_label: 'Evening Desk Handoff',
                  bookdrop_swept: true,
                  lockers_audited: true,
                  unreturned_keys_count: 0,
                  pinned_note: handoverNote.trim(),
                }).then(() => { setHandoverNote(''); notify('Shift handover recorded.'); });
              }}
              className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Save Handover ({handovers.length})
            </button>
          </div>
          <p className="text-[11px] text-slate-600">
            <ClipboardList className="mr-1 inline h-3 w-3" /> Donor Stewardship: {donorImpact.catalogedCount} endowed book(s), {donorImpact.linkedCheckouts} circulation(s) · Kit Audit: {kitCheck.statusNote}
          </p>
        </div>

        {/* 6. IndicDLP Samvat Colophon, Distant Listening, ReShare Pod & ActivityPub */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <BookCheck className="h-4 w-4 text-emerald-700" /> IndicDLP Colophon Era, Distant Listening &amp; ReShare Pods
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <input type="number" value={eraYear} onChange={(e) => setEraYear(Number(e.target.value))} aria-label="Indic era year" className="w-20 rounded border border-slate-300 px-2 py-0.5" />
            <select value={eraCalendar} onChange={(e) => setEraCalendar(e.target.value as 'VikramaSamvat' | 'Shaka')} aria-label="Indic calendar" className="rounded border border-slate-300 px-2 py-0.5">
              <option value="VikramaSamvat">Vikrama Samvat</option>
              <option value="Shaka">Shaka Era</option>
            </select>
            <span className="font-semibold text-emerald-800">{eraConverted.note}</span>
          </div>
          <textarea rows={2} value={colophonRaw} onChange={(e) => setColophonRaw(e.target.value)} aria-label="Indic manuscript colophon lines" className="w-full rounded border border-slate-300 p-1.5 text-[10px]" />
          <div className="flex flex-wrap gap-1">
            {layoutRegions.map((reg, idx) => (
              <span key={`${reg.regionType}-${idx}`} className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px]">
                <strong>{reg.regionType}:</strong> {reg.snippet.slice(0, 28)}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-1 text-[11px] text-slate-600">
            <span>
              <GitBranch className="mr-1 inline h-3 w-3" /> ReShare Fill Rate: <strong>{podStats.inNetworkFillRatePct}%</strong>
              {distantListening ? ` · Distant Listening Top Term: "${distantListening.extractedKeywords[0]?.term ?? 'oral'}"` : ''}
            </span>
            <button
              type="button"
              onClick={() => void fetchActivityPubOutbox().then((ap) => setActivityPubPreview(JSON.stringify(ap, null, 2).slice(0, 200)))}
              className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-900"
            >
              <Radio className="h-3 w-3" /> ActivityPub Outbox
            </button>
          </div>
          {activityPubPreview && <pre className="max-h-20 overflow-auto rounded bg-slate-900 p-1.5 text-[10px] text-emerald-200">{activityPubPreview}</pre>}
          {illRequests[0] && (
            <p className="text-[10px] text-indigo-900">
              <BarChart3 className="mr-1 inline h-3 w-3" /> Alma AI ILL Alt Match: {buildIllAlternativeSuggestions(illRequests[0].book_title, books).map((b) => b.title).join(' · ') || 'Catalog ready'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
