import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Cpu,
  FileCode2,
  Globe,
  HardDrive,
  Printer,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  ArchivalEadNode,
  ErmLicense,
  HomeboundDelivery,
  MakerspaceJob,
  OralHistory,
} from '../schemas/index.ts';
import { suggestAnnifSubjects } from '../domain/scholarlyIR.ts';
import { parseIso2709BinaryRecords, serializeBooksToIso2709 } from '../services/marc21Binary.ts';
import { buildBagItZipArchive } from '../services/preservationBagIt.ts';
import {
  buildCounterR51JsonReport,
  parseKbartPhase3Tsv,
  reconcileWikidataAndViaf,
  type AuthorityReconcileHit,
} from '../services/openApisExtended.ts';
import { reconcileOcrWithCatalog, runBrowserTesseractOcr } from '../services/ocrAndMedia.ts';
import { buildEscPosPlainPreview, printViaWebUsb } from '../services/hardwareAndAuthApis.ts';
import { assessPreservationFormatRisk } from '../domain/phase8Governance.ts';
import { renderNoticeTemplate } from '../services/phase8StandardsApis.ts';
import { buildOcflObjectPackage, validateOcflInventoryJson } from '../services/phase9StandardsApis.ts';
import {
  evaluateConservationEnvironmentRisk,
  extractUrlsFromText,
} from '../domain/phase10Governance.ts';
import { checkUrlWaybackAvailability } from '../services/phase10StandardsApis.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface Phase46OperationsWorkbenchProps {
  snapshot: LibrarySnapshot;
  sushiEndpointUrl?: string;
  onReturnCopyWithBranch: (
    copyId: string,
    returnBranch: string
  ) => Promise<{ copy: { copy_code: string; branch?: string; transit_status?: string; transit_slip_code?: string | null; is_floating?: boolean } }>;
  onStageMarcRecords: (
    filename: string,
    rawFormat: 'ISO2709' | 'MARCXML',
    records: Array<Record<string, unknown>>
  ) => Promise<unknown>;
  onSaveErmLicense: (input: {
    packageName: string;
    vendorName: string;
    startDate: string;
    endDate: string;
    annualCost: number;
    illElectronicPermitted: boolean;
    perpetualAccess: boolean;
    termsSummary: string;
  }) => Promise<ErmLicense>;
  onImportKbartHoldings: (
    licenseId: string | null,
    rows: ReturnType<typeof parseKbartPhase3Tsv>
  ) => Promise<number>;
  onRunPremisAudit: () => Promise<{ checkedObjects: number }>;
  onVerifyMarrakeshMember: (memberId: string, docNote: string) => Promise<unknown>;
  onUpdateHomeboundStatus: (deliveryId: string, status: HomeboundDelivery['status']) => Promise<unknown>;
  onUpdateMakerspaceJobStatus: (jobId: string, status: MakerspaceJob['status']) => Promise<unknown>;
  onSaveOralHistory: (input: {
    title: string;
    interviewee: string;
    interviewer: string;
    mediaUrl: string;
    vttTranscript: string;
    entities: string[];
  }) => Promise<OralHistory>;
  onSaveArchivalEadNode: (input: {
    collectionCode: string;
    parentId?: string | null;
    level: ArchivalEadNode['level'];
    unitTitle: string;
    unitDate: string;
    extent: string;
    scopeNote: string;
  }) => Promise<ArchivalEadNode>;
  onReplyReferenceTicket?: (
    ticketId: string,
    staffReply: string,
    status?: 'Open' | 'Answered' | 'Closed'
  ) => Promise<unknown>;
  onSaveSubjectGuide?: (input: {
    title: string;
    subjectArea: string;
    summary: string;
    featuredBookIds: string[];
    externalLinks: Array<{ label: string; url: string }>;
  }) => Promise<unknown>;
  onSaveWebArchiveQa?: (input: {
    title: string;
    sourceUrl: string;
    mementoUrl: string;
    waczChecksum?: string;
    qaGrade: 'Excellent' | 'Fair' | 'NeedsFix';
    linkHealth: 'Healthy' | 'Redirected' | 'Broken';
    qaNotes: string;
  }) => Promise<unknown>;
  onSaveLibraryHoliday?: (input: {
    holidayDate: string;
    title: string;
    branch?: string;
    isRecurringYearly?: boolean;
    closedWeekday?: number | null;
  }) => Promise<unknown>;
  onDeleteLibraryHoliday?: (id: string) => Promise<void>;
  onLogEquipmentMaintenance?: (input: {
    equipmentId: string;
    actionType: import('../schemas/index.ts').EquipmentMaintenanceLog['action_type'];
    notes: string;
    nextDueDate?: string | null;
  }) => Promise<unknown>;
  onSaveNoticeTemplate?: (input: {
    templateKey: string;
    subjectTemplate: string;
    bodyTemplate: string;
    channel?: 'Email' | 'SMS' | 'InApp';
    isActive?: boolean;
  }) => Promise<unknown>;
  onReviewEmbargoRequest?: (
    id: string,
    status: 'Pending' | 'Approved' | 'Declined',
    reviewerNotes: string,
    expiresAt?: string | null
  ) => Promise<unknown>;
  onUpdateAppointmentStatus?: (
    id: string,
    status: 'Scheduled' | 'Completed' | 'Cancelled'
  ) => Promise<unknown>;
  onUpdateReadingRoomCallStatus?: (
    id: string,
    status: import('../schemas/index.ts').ReadingRoomCall['status'],
    tableAssignment?: string
  ) => Promise<unknown>;
  onRecordConservationTreatment?: (input: {
    bookId?: string | null;
    copyId?: string | null;
    archivalNodeId?: string | null;
    treatmentType: import('../schemas/index.ts').ConservationTreatment['treatment_type'];
    vaultTempC: number;
    vaultRhPct: number;
    conditionBefore: string;
    conditionAfter: string;
    notes: string;
  }) => Promise<unknown>;
  onLogLinkRotAudit?: (
    input: Omit<import('../schemas/index.ts').LinkRotAudit, 'id' | 'checked_at'>
  ) => Promise<unknown>;
}

export function Phase46OperationsWorkbench({
  snapshot,
  sushiEndpointUrl,
  onReturnCopyWithBranch,
  onStageMarcRecords,
  onSaveErmLicense,
  onImportKbartHoldings,
  onRunPremisAudit,
  onVerifyMarrakeshMember,
  onUpdateHomeboundStatus,
  onUpdateMakerspaceJobStatus,
  onSaveOralHistory,
  onSaveArchivalEadNode,
  onReplyReferenceTicket,
  onSaveSubjectGuide,
  onSaveWebArchiveQa,
  onSaveLibraryHoliday,
  onDeleteLibraryHoliday,
  onLogEquipmentMaintenance,
  onSaveNoticeTemplate,
  onReviewEmbargoRequest,
  onUpdateAppointmentStatus,
  onUpdateReadingRoomCallStatus,
  onRecordConservationTreatment,
  onLogLinkRotAudit,
}: Phase46OperationsWorkbenchProps) {
  const [vaultTempC, setVaultTempC] = useState(19.5);
  const [vaultRhPct, setVaultRhPct] = useState(44);
  const [consType, setConsType] = useState<import('../schemas/index.ts').ConservationTreatment['treatment_type']>('Deacidification');
  const [consNotes, setConsNotes] = useState('');
  const [linkAuditUrl, setLinkAuditUrl] = useState('https://dataintensive.net/');
  const [section, setSection] = useState<'consortia' | 'cataloging_ocr' | 'erm_sushi' | 'preservation_archival' | 'ref_webqa_guides' | 'cal_notices_trace'>('consortia');
  const [holDate, setHolDate] = useState('2027-01-26');
  const [holTitle, setHolTitle] = useState('');
  const [holBranch, setHolBranch] = useState('All');
  const [tplKey, setTplKey] = useState('hold_ready');
  const [tplSubject, setTplSubject] = useState('Hold Ready for Pickup: {{book_title}}');
  const [tplBody, setTplBody] = useState('Dear {{patron_name}}, copy {{copy_code}} of "{{book_title}}" is held at {{branch}} Desk until {{expires_at}}.');
  const [maintEquipId, setMaintEquipId] = useState(snapshot.equipment_items?.[0]?.id ?? '');
  const [maintAction, setMaintAction] = useState<'Calibration' | 'Repair' | 'Cleaning' | 'SafetyCheck'>('Calibration');
  const [maintNote, setMaintNote] = useState('');
  const [maintNextDate, setMaintNextDate] = useState('2027-03-01');
  const [refReplyDrafts, setRefReplyDrafts] = useState<Record<string, string>>({});
  const [guideTitle, setGuideTitle] = useState('');
  const [guideSubject, setGuideSubject] = useState('Computer Science & Systems');
  const [guideSummary, setGuideSummary] = useState('');
  const [waczTitle, setWaczTitle] = useState('');
  const [waczUrl, setWaczUrl] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Floating Collections & Transit (#20, #40)
  const activeLoans = snapshot.loans.filter((l) => l.status === 'Active' || l.status === 'Overdue');
  const [selectedCopyId, setSelectedCopyId] = useState(activeLoans[0]?.copy_id ?? '');
  const [returnBranch, setReturnBranch] = useState('STEM Annex');
  const [lastTransitSlip, setLastTransitSlip] = useState<string | null>(null);

  // Cataloging: Annif (#6), Wikidata (#27), Tesseract OCR (#12)
  const [annifTitle, setAnnifTitle] = useState('Distributed Consensus & Indian Heritage Archives');
  const [annifAbstract, setAnnifAbstract] = useState(
    'Examines Raft replication, IIIF archival search, and Sanskrit statecraft manuscripts.'
  );
  const [wdQuery, setWdQuery] = useState('Rabindranath Tagore');
  const [wdHits, setWdHits] = useState<AuthorityReconcileHit[]>([]);
  const [ocrInputText, setOcrInputText] = useState(
    'Thls 1st editlon of ArthaShastra & Distributcd Systcms fn Nalanda.'
  );
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);

  // ERM & KBART (#31, #32)
  const [pkgName, setPkgName] = useState('INFLIBNET Open Engineering Tier 2026');
  const [pkgVendor, setPkgVendor] = useState('Shroff / Open Consortium');
  const [kbartTsv, setKbartTsv] = useState(
    'publication_title\tprint_identifier\tonline_identifier\tdate_first_issue_online\tcoverage_depth\tembargo_info\taccess_type\till_electronic_permitted\n' +
      'Journal of South Asian Digital Libraries\t2456-0001\t2456-0002\t2023\tfulltext\t\tOA_Gold\ttrue'
  );

  // Archival OHMS + EAD Quick Forms (#10, #13)
  const [ohTitle, setOhTitle] = useState('');
  const [ohInterviewee, setOhInterviewee] = useState('');
  const [eadUnitTitle, setEadUnitTitle] = useState('');

  const annifSuggestions = useMemo(
    () => suggestAnnifSubjects(annifTitle, annifAbstract, snapshot.authority_terms ?? []),
    [annifTitle, annifAbstract, snapshot.authority_terms]
  );

  const ocrProofread = useMemo(
    () =>
      reconcileOcrWithCatalog(
        ocrInputText,
        snapshot.books.flatMap((b) => [b.title, ...b.authors, ...b.genres])
      ),
    [ocrInputText, snapshot.books]
  );

  const clearAlerts = () => {
    setToast(null);
    setErrMsg(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Sparkles className="h-4 w-4 text-emerald-800" />
            Standards, Consortia, ERM &amp; OAIS Preservation Workbench
          </h2>
          <p className="text-xs text-stone-600">
            Floating collections, ISO 2709 binary MARC21, Annif/Wikidata, Tesseract OCR, COUNTER R5.1/KBART, PREMIS/BagIt, and Homebound/Marrakesh administration.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['consortia', 'Floating · Marrakesh · Makerspace'],
              ['cataloging_ocr', 'MARC21 .mrc · Annif · Wikidata · OCR'],
              ['erm_sushi', 'ERM · KBART III · COUNTER R5.1'],
              ['preservation_archival', 'PREMIS · BagIt · OHMS · EAD3'],
              ['ref_webqa_guides', 'Reference · COAR · Web QA · Guides'],
              ['cal_notices_trace', 'Calendars · Notices · TRACE · PRONOM'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                section === id
                  ? 'bg-emerald-900 text-white'
                  : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-950">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" /> {toast}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-900">
          {errMsg}
        </div>
      )}

      {/* SECTION 1: Floating Collections (#20), ESC/POS Slip (#40), Marrakesh (#19), Homebound (#25), Makerspace (#41) */}
      {section === 'consortia' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <Truck className="h-4 w-4 text-emerald-800" />
              Floating Collections Return &amp; Courier Transit Slips (#20)
            </h3>
            <div className="grid gap-2 text-xs sm:grid-cols-3">
              <select
                value={selectedCopyId}
                onChange={(e) => setSelectedCopyId(e.target.value)}
                aria-label="Active loaned copy to return"
                className="sm:col-span-2 rounded-lg border border-stone-300 px-2.5 py-1.5"
              >
                <option value="">Select active loaned copy…</option>
                {activeLoans.map((l) => {
                  const cp = snapshot.copies.find((c) => c.id === l.copy_id);
                  const bk = snapshot.books.find((b) => b.id === l.book_id);
                  return (
                    <option key={l.id} value={l.copy_id ?? ''}>
                      {cp?.copy_code ?? l.copy_id} ({cp?.is_floating ? 'Floating' : `Home: ${cp?.branch}`}) — {bk?.title}
                    </option>
                  );
                })}
              </select>
              <select
                value={returnBranch}
                onChange={(e) => setReturnBranch(e.target.value)}
                aria-label="Receiving return branch"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              >
                <option value="Main Granthalaya">Main Granthalaya</option>
                <option value="STEM Annex">STEM Annex</option>
                <option value="Digital Commons">Digital Commons</option>
              </select>
            </div>
            <button
              type="button"
              disabled={!selectedCopyId}
              onClick={async () => {
                clearAlerts();
                try {
                  const res = await onReturnCopyWithBranch(selectedCopyId, returnBranch);
                  const msg =
                    res.copy.transit_status === 'Floating'
                      ? `${res.copy.copy_code} floated cleanly to ${returnBranch}.`
                      : res.copy.transit_status === 'InTransit'
                        ? `${res.copy.copy_code} marked InTransit → Home branch (Slip ${res.copy.transit_slip_code}).`
                        : `${res.copy.copy_code} shelved at home branch.`;
                  setToast(msg);
                  if (res.copy.transit_slip_code) {
                    setLastTransitSlip(
                      buildEscPosPlainPreview({
                        libraryName: snapshot.library_settings.library_name,
                        receiptType: 'TRANSIT_SLIP',
                        memberName: 'Courier Tote',
                        memberCode: res.copy.transit_slip_code,
                        itemTitle: res.copy.copy_code,
                        barcode: res.copy.copy_code,
                        branch: `${returnBranch} -> ${res.copy.branch ?? 'Home'}`,
                        dueDateLabel: 'Route Today',
                        transactionId: res.copy.transit_slip_code,
                      })
                    );
                  }
                } catch (e) {
                  setErrMsg(e instanceof Error ? e.message : 'Return failed.');
                }
              }}
              className="rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Process Branch Return &amp; Routing
            </button>
            {lastTransitSlip && (
              <div className="space-y-2 rounded-xl bg-stone-950 p-3 text-xs text-emerald-300">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300">80mm ESC/POS Courier Transit Slip</span>
                  <button
                    type="button"
                    onClick={() =>
                      void printViaWebUsb({
                        libraryName: snapshot.library_settings.library_name,
                        receiptType: 'TRANSIT_SLIP',
                        memberName: 'Courier Tote',
                        memberCode: 'TRANSIT',
                        itemTitle: selectedCopyId.slice(0, 8),
                        barcode: 'TRANSIT',
                        branch: returnBranch,
                        dueDateLabel: 'Dispatch',
                        transactionId: 'TRN-01',
                      }).catch((er) => setErrMsg(er instanceof Error ? er.message : 'WebUSB error'))
                    }
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[11px] text-white"
                  >
                    <Printer className="h-3 w-3" /> Send WebUSB
                  </button>
                </div>
                <pre className="font-mono text-[10px]">{lastTransitSlip}</pre>
              </div>
            )}
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <p className="text-xs font-bold text-stone-800">
                Closed-Stack Reading Room Call Slips ({(snapshot.reading_room_calls ?? []).length}) — Aeon / FOLIO Reading Room
              </p>
              {(snapshot.reading_room_calls ?? []).slice(0, 4).map((rc) => (
                <div key={rc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px]">
                  <span>
                    <strong>{rc.member_name}</strong> · Call {rc.call_number} ({rc.table_assignment}) · <StatusBadge tone="sky">{rc.status}</StatusBadge>
                  </span>
                  {onUpdateReadingRoomCallStatus && rc.status !== 'ReturnedToVault' && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateReadingRoomCallStatus(rc.id, 'InReadingRoom', 'Table R-2').then(() =>
                            setToast(`Checked call slip ${rc.call_number} into Reading Room Table R-2.`)
                          )
                        }
                        className="rounded bg-emerald-800 px-2 py-0.5 font-semibold text-white"
                      >
                        Seat Table R-2
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateReadingRoomCallStatus(rc.id, 'ReturnedToVault').then(() =>
                            setToast(`Returned ${rc.call_number} safely to closed vault.`)
                          )
                        }
                        className="rounded border border-stone-300 bg-white px-2 py-0.5 font-semibold text-stone-800"
                      >
                        Vault Return
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <ShieldCheck className="h-4 w-4 text-emerald-800" />
              Marrakesh Treaty Verification (#19), Homebound (#25) &amp; Makerspace Queue (#41)
            </h3>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-stone-700">Patrons Pending / Verified for Marrakesh Accessible Texts:</p>
              {snapshot.members.slice(0, 3).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5">
                  <span>
                    {m.full_name} ({m.member_code}) {m.marrakesh_verified ? '· Verified' : ''}
                  </span>
                  {!m.marrakesh_verified ? (
                    <button
                      type="button"
                      onClick={() =>
                        void onVerifyMarrakeshMember(m.id, 'Verified Authorized Print-Disabled Status').then(() =>
                          setToast(`Marrakesh Treaty status enabled for ${m.full_name}.`)
                        )
                      }
                      className="rounded bg-indigo-800 px-2.5 py-0.5 font-semibold text-white"
                    >
                      Verify Marrakesh
                    </button>
                  ) : (
                    <StatusBadge tone="emerald">Authorized</StatusBadge>
                  )}
                </div>
              ))}
            </div>
            {(snapshot.homebound_deliveries ?? []).length > 0 && (
              <div className="space-y-1.5 border-t border-stone-100 pt-2 text-xs">
                <p className="font-semibold text-stone-700">Homebound Delivery Dispatch Queue:</p>
                {(snapshot.homebound_deliveries ?? []).slice(0, 3).map((hb) => (
                  <div key={hb.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5">
                    <span className="truncate">{hb.book_title} · {hb.route_name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateHomeboundStatus(hb.id, 'Dispatched').then(() =>
                          setToast(`Marked ${hb.book_title} as Dispatched.`)
                        )
                      }
                      className="shrink-0 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-900"
                    >
                      {hb.status} → Dispatch
                    </button>
                  </div>
                ))}
              </div>
            )}
            {(snapshot.makerspace_jobs ?? []).length > 0 && (
              <div className="space-y-1.5 border-t border-stone-100 pt-2 text-xs">
                <p className="font-semibold text-stone-700">Makerspace Jobs:</p>
                {(snapshot.makerspace_jobs ?? []).slice(0, 3).map((mj) => (
                  <div key={mj.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5">
                    <span className="truncate">{mj.job_title} (INR {mj.calculated_fee})</span>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateMakerspaceJobStatus(mj.id, 'ReadyForPickup').then(() =>
                          setToast(`Marked "${mj.job_title}" ready for pickup.`)
                        )
                      }
                      className="shrink-0 rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold"
                    >
                      {mj.status} → Ready
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: ISO 2709 Binary MARC (#26), Annif Indexing (#6), Wikidata (#27), Tesseract WASM + BiblioPage (#12) */}
      {section === 'cataloging_ocr' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <FileCode2 className="h-4 w-4 text-emerald-800" />
              ISO 2709 Binary MARC21 (.mrc) Workbench &amp; Annif Subject Suggester (#6, #26)
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 font-semibold text-stone-800 hover:bg-stone-100">
                Stage .mrc Binary File
                <input
                  type="file"
                  accept=".mrc,.marc"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const buf = new Uint8Array(await file.arrayBuffer());
                    const parsed = parseIso2709BinaryRecords(buf);
                    await onStageMarcRecords(
                      file.name,
                      'ISO2709',
                      parsed as unknown as Array<Record<string, unknown>>
                    );
                    setToast(`Staged ${parsed.length} ISO 2709 MARC21 record(s) from ${file.name}.`);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const bin = serializeBooksToIso2709(snapshot.books);
                  triggerFileDownload('nalanda-catalog.mrc', bin, 'application/marc');
                }}
                className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                Export Full Catalog (.mrc Binary)
              </button>
              <span className="text-[11px] text-stone-500">
                Staged Batches: {(snapshot.marc_staging_batches ?? []).length}
              </span>
            </div>

            <div className="space-y-2 border-t border-stone-100 pt-3 text-xs">
              <p className="font-bold text-stone-800">Annif Multi-Algorithm Subject Indexing Suggester</p>
              <input
                value={annifTitle}
                onChange={(e) => setAnnifTitle(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <textarea
                rows={2}
                value={annifAbstract}
                onChange={(e) => setAnnifAbstract(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <div className="flex flex-wrap gap-1.5">
                {annifSuggestions.map((s) => (
                  <span
                    key={s.subject}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-950"
                  >
                    {s.subject} {s.deweyHint ? `(DDC ${s.deweyHint})` : ''} · {Math.round(s.confidence * 100)}%
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <Globe className="h-4 w-4 text-emerald-800" />
              Wikidata Authority Reconciliation (#27) &amp; Tesseract WASM OCR Proofreader (#12)
            </h3>
            <div className="flex gap-2 text-xs">
              <input
                value={wdQuery}
                onChange={(e) => setWdQuery(e.target.value)}
                className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                placeholder="Author / concept name for Wikidata..."
              />
              <button
                type="button"
                onClick={() =>
                  void reconcileWikidataAndViaf(wdQuery)
                    .then(setWdHits)
                    .catch((e) => setErrMsg(e instanceof Error ? e.message : 'Wikidata failed'))
                }
                className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-white"
              >
                Reconcile Wikidata
              </button>
            </div>
            {wdHits.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {wdHits.slice(0, 4).map((h) => (
                  <a
                    key={h.id}
                    href={h.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-950"
                  >
                    {h.label} ({h.id})
                  </a>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-stone-100 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-stone-800">Tesseract WASM + BiblioPage Historical OCR Repair</p>
                <label className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950">
                  {ocrProgress !== null ? `OCR ${ocrProgress}%` : 'Upload Plate for WASM OCR'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      clearAlerts();
                      try {
                        setOcrProgress(1);
                        const out = await runBrowserTesseractOcr(f, 'eng', setOcrProgress);
                        setOcrInputText(out.text);
                        setToast(`Extracted OCR (${out.confidence}% confidence) cleanly in browser.`);
                      } catch (er) {
                        setErrMsg(er instanceof Error ? er.message : 'OCR failed.');
                      } finally {
                        setOcrProgress(null);
                      }
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                value={ocrInputText}
                onChange={(e) => setOcrInputText(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono text-[11px]"
              />
              <p className="rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-950">
                <strong>BiblioPage Catalog-Aligned Repair:</strong> {ocrProofread.correctedText}
              </p>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: ERM Licenses, KBART Phase III, COUNTER R5.1 & Vendor SLAs (#31, #32, #35) */}
      {section === 'erm_sushi' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <Cpu className="h-4 w-4 text-emerald-800" />
              ERM License Tracker &amp; KBART Phase III TSV Importer (#32)
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void (async () => {
                  clearAlerts();
                  const lic = await onSaveErmLicense({
                    packageName: pkgName,
                    vendorName: pkgVendor,
                    startDate: '2026-01-01',
                    endDate: '2026-12-31',
                    annualCost: 0,
                    illElectronicPermitted: true,
                    perpetualAccess: true,
                    termsSummary: 'KBART Phase III verified open consortium terms',
                  });
                  const rows = parseKbartPhase3Tsv(kbartTsv);
                  const count = rows.length > 0 ? await onImportKbartHoldings(lic.id, rows) : 0;
                  setToast(`Saved ERM License "${lic.package_name}" & imported ${count} KBART row(s).`);
                })();
              }}
              className="space-y-2 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="Package / License Name"
                  className="rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
                <input
                  value={pkgVendor}
                  onChange={(e) => setPkgVendor(e.target.value)}
                  placeholder="Vendor"
                  className="rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <textarea
                rows={3}
                value={kbartTsv}
                onChange={(e) => setKbartTsv(e.target.value)}
                aria-label="KBART Phase III TSV rows"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono text-[10px]"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-900 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                Save ERM License &amp; Import KBART TSV
              </button>
            </form>
            <div className="text-[11px] text-stone-600">
              Active ERM Licenses: <strong>{(snapshot.erm_licenses ?? []).length}</strong> · KBART Holdings:{' '}
              <strong>{(snapshot.kbart_holdings ?? []).length}</strong>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              COUNTER R5.1 / SUSHI Usage &amp; Vendor SLA Scorecards (#31, #35)
            </h3>
            <div className="flex flex-wrap gap-2 text-xs">
              {(['TR_B1', 'TR_J1', 'IR'] as const).map((rep) => (
                <button
                  key={rep}
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      JSON.stringify(
                        buildCounterR51JsonReport(rep, snapshot.anonymous_circulation_stats ?? []),
                        null,
                        2
                      ),
                      `counter-r51-${rep.toLowerCase()}.json`,
                      'application/json'
                    )
                  }
                  className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 font-semibold text-stone-800 hover:bg-stone-100"
                >
                  Download COUNTER 5.1 {rep} JSON
                </button>
              ))}
              {sushiEndpointUrl && (
                <a
                  href={`${sushiEndpointUrl}?report=tr_b1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-indigo-900 px-3 py-1.5 font-semibold text-white"
                >
                  Live SUSHI Endpoint
                </a>
              )}
            </div>
            <div className="space-y-1.5 pt-2 text-xs">
              <p className="font-semibold text-stone-700">Vendor SLA Metrics:</p>
              {(snapshot.vendors ?? []).map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5">
                  <span className="font-medium text-stone-900">{v.name}</span>
                  <span className="font-mono text-[11px] text-emerald-900">
                    Lead: {v.avg_lead_days ?? 7}d · Fulfillment: {v.fulfillment_rate ?? 98}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 4: OAIS PREMIS Fixity (#36), BagIt (#37), Quick OHMS/EAD3 Authoring (#10, #13) */}
      {section === 'preservation_archival' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <HardDrive className="h-4 w-4 text-emerald-800" />
              OAIS PREMIS SHA-256 Fixity &amp; RFC 8493 BagIt Builder (#36, #37)
            </h3>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={async () => {
                  clearAlerts();
                  try {
                    const res = await onRunPremisAudit();
                    setToast(`PREMIS Fixity Audit verified ${res.checkedObjects} preservation object(s).`);
                  } catch (e) {
                    setErrMsg(e instanceof Error ? e.message : 'Fixity audit failed.');
                  }
                }}
                className="rounded-lg bg-emerald-900 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                Run SHA-256 Fixity Audit
              </button>
              <button
                type="button"
                onClick={async () => {
                  const zipBytes = await buildBagItZipArchive('nalanda-oais-bag', [
                    {
                      relativePath: 'metadata/catalog-inventory.json',
                      content: JSON.stringify(snapshot.books, null, 2),
                    },
                    {
                      relativePath: 'metadata/premis-events.json',
                      content: JSON.stringify(snapshot.premis_events ?? [], null, 2),
                    },
                  ]);
                  triggerFileDownload('nalanda-rfc8493-bagit.zip', zipBytes, 'application/zip');
                  setToast('Downloaded standards-compliant RFC 8493 BagIt .zip archive!');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 font-semibold text-stone-900 hover:bg-stone-100"
              >
                <Archive className="h-3.5 w-3.5" /> Export BagIt (.zip)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const pkg = await buildOcflObjectPackage({
                    objectId: 'nalanda-catalog-preservation',
                    title: 'Nalanda Catalog & PREMIS Master Snapshot',
                    filename: 'catalog-inventory.json',
                    content: JSON.stringify({ books: snapshot.books, premis: snapshot.premis_events ?? [] }, null, 2),
                  });
                  const check = validateOcflInventoryJson(pkg.inventoryJson);
                  triggerFileDownload('nalanda-ocfl-v1.1.zip', pkg.zipBytes, 'application/zip');
                  setToast(`Exported OCFL v1.1 package (${check.valid ? 'Validated SHA-512 inventory' : check.errors.join(', ')})!`);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                <Archive className="h-3.5 w-3.5" /> Export OCFL v1.1 (.zip)
              </button>
            </div>
            {(snapshot.preservation_objects ?? []).map((po) => (
              <div key={po.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-stone-900">{po.object_label}</strong>
                  <StatusBadge tone="emerald">{po.fixity_status}</StatusBadge>
                </div>
                <p className="mt-1 truncate font-mono text-[10px] text-stone-600">
                  SHA-256: {po.sha256_checksum}
                </p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Publish Oral History (OHMS) &amp; EAD3 Archival Node (#10, #13)
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ohTitle.trim()) return;
                void onSaveOralHistory({
                  title: ohTitle,
                  interviewee: ohInterviewee || 'Community Scholar',
                  interviewer: 'Nalanda Archivist',
                  mediaUrl: 'https://archive.org/download/testmp3testfile/mpthreetest.mp3',
                  vttTranscript: 'WEBVTT\n\n00:00:01.000 --> 00:00:10.000\nArchival recording initialized.',
                  entities: ['Community Archive'],
                }).then(() => {
                  setOhTitle('');
                  setOhInterviewee('');
                  setToast('Published Oral History recording to Academic Commons!');
                });
              }}
              className="flex gap-2 text-xs"
            >
              <input
                value={ohTitle}
                onChange={(e) => setOhTitle(e.target.value)}
                placeholder="Oral history interview title"
                className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <input
                value={ohInterviewee}
                onChange={(e) => setOhInterviewee(e.target.value)}
                placeholder="Interviewee"
                className="w-36 rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <button type="submit" className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-white">
                Add OHMS
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!eadUnitTitle.trim()) return;
                void onSaveArchivalEadNode({
                  collectionCode: 'ARC-NAL-01',
                  level: 'folder',
                  unitTitle: eadUnitTitle,
                  unitDate: '2026',
                  extent: '1 folder',
                  scopeNote: 'Staff-indexed archival unit.',
                }).then(() => {
                  setEadUnitTitle('');
                  setToast('Added EAD3 archival finding-aid node!');
                });
              }}
              className="flex gap-2 text-xs"
            >
              <input
                value={eadUnitTitle}
                onChange={(e) => setEadUnitTitle(e.target.value)}
                placeholder="EAD3 Folder / Item Unit Title"
                className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <button type="submit" className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white">
                Add EAD3 Node
              </button>
            </form>

            {/* Phase 10: Physical Conservation Lab & JCDL Scholarly URL Link-Rot Checker */}
            <div className="mt-3 border-t border-stone-100 pt-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-stone-900">
                  Conservation &amp; Bindery Vault Log ({(snapshot.conservation_treatments ?? []).length})
                </p>
                {(() => {
                  const env = evaluateConservationEnvironmentRisk(vaultTempC, vaultRhPct);
                  return (
                    <StatusBadge tone={env.grade === 'Optimal' ? 'emerald' : env.grade === 'Monitor' ? 'amber' : 'rose'}>
                      ASHRAE {env.grade}
                    </StatusBadge>
                  );
                })()}
              </div>
              {onRecordConservationTreatment && (
                <div className="grid grid-cols-4 gap-1.5">
                  <select
                    value={consType}
                    onChange={(e) =>
                      setConsType(
                        e.target.value as import('../schemas/index.ts').ConservationTreatment['treatment_type']
                      )
                    }
                    className="col-span-2 rounded border border-stone-300 px-2 py-1"
                  >
                    <option value="Deacidification">Deacidification</option>
                    <option value="Rebinding">Rebinding</option>
                    <option value="MylarEncapsulation">Mylar Encapsulation</option>
                    <option value="MoldRemediation">Mold Remediation</option>
                    <option value="BinderyBatch">Bindery Batch</option>
                  </select>
                  <input
                    type="number"
                    step="0.5"
                    value={vaultTempC}
                    onChange={(e) => setVaultTempC(Number(e.target.value) || 0)}
                    aria-label="Vault temperature C"
                    className="rounded border border-stone-300 px-2 py-1"
                  />
                  <input
                    type="number"
                    step="1"
                    value={vaultRhPct}
                    onChange={(e) => setVaultRhPct(Number(e.target.value) || 0)}
                    aria-label="Vault relative humidity percent"
                    className="rounded border border-stone-300 px-2 py-1"
                  />
                  <input
                    value={consNotes}
                    onChange={(e) => setConsNotes(e.target.value)}
                    placeholder="Treatment summary / archival shelf rack..."
                    className="col-span-3 rounded border border-stone-300 px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onRecordConservationTreatment({
                        bookId: snapshot.books[0]?.id ?? null,
                        treatmentType: consType,
                        vaultTempC,
                        vaultRhPct,
                        conditionBefore: 'Pre-treatment inspection',
                        conditionAfter: 'Stabilized in Rare Vault',
                        notes: consNotes || `${consType} completed (${vaultTempC}°C / ${vaultRhPct}% RH).`,
                      }).then(() => {
                        setConsNotes('');
                        setToast('Recorded Conservation Treatment & ASHRAE telemetry!');
                      })
                    }
                    className="rounded bg-stone-900 px-2 py-1 font-semibold text-white"
                  >
                    Log Lab
                  </button>
                </div>
              )}

              <div className="border-t border-stone-100 pt-2 space-y-1.5">
                <p className="font-bold text-stone-900">
                  JCDL 2026 URL Link-Rot Extractor &amp; Wayback Audit ({(snapshot.link_rot_audits ?? []).length})
                </p>
                <p className="text-[10px] text-stone-600">
                  Extracted URLs across catalog &amp; repository:{' '}
                  {
                    extractUrlsFromText(
                      snapshot.books.map((b) => `${b.digital_url} ${b.synopsis}`).join(' ') +
                        ' ' +
                        (snapshot.repository_items ?? []).map((r) => `${r.file_url} ${r.abstract}`).join(' ')
                    ).length
                  }{' '}
                  unique URLs detected.
                </p>
                <div className="flex gap-1.5">
                  <input
                    value={linkAuditUrl}
                    onChange={(e) => setLinkAuditUrl(e.target.value)}
                    placeholder="URL to probe in Wayback..."
                    className="flex-1 rounded border border-stone-300 px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void checkUrlWaybackAvailability(linkAuditUrl)
                        .then(async (res) => {
                          if (onLogLinkRotAudit) {
                            await onLogLinkRotAudit({
                              source_type: 'Book',
                              source_id: snapshot.books[0]?.id ?? null,
                              url: res.url,
                              http_status: res.status === 'Healthy' ? 200 : 0,
                              wayback_snapshot_url: res.waybackSnapshotUrl,
                              wayback_timestamp: res.waybackTimestamp,
                              status: res.status,
                            });
                          }
                          setToast(`Link Audit: ${res.status}${res.waybackSnapshotUrl ? ` (Wayback snapshot ${res.waybackTimestamp})` : ''}`);
                        })
                    }
                    className="rounded bg-indigo-900 px-2.5 py-1 font-semibold text-white"
                  >
                    Audit Wayback
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 5: Phase 7 Virtual Reference, COAR Notify LDN, Browsertrix Web Archive QA & Subject Guides */}
      {section === 'ref_webqa_guides' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Ask a Librarian Virtual Reference Queue ({(snapshot.reference_tickets ?? []).length})
            </h3>
            <div className="space-y-2.5 text-xs">
              {(snapshot.reference_tickets ?? []).map((tk) => (
                <div key={tk.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-stone-900">
                      {tk.subject} · <span className="font-normal text-stone-600">{tk.member_name}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <StatusBadge tone={tk.priority === 'Urgent' ? 'rose' : 'slate'}>{tk.category}</StatusBadge>
                      <StatusBadge tone={tk.status === 'Answered' ? 'emerald' : 'amber'}>{tk.status}</StatusBadge>
                    </div>
                  </div>
                  <p className="text-stone-700">{tk.question}</p>
                  <p className="text-[11px] text-sky-900">{tk.auto_triage_note}</p>
                  {onReplyReferenceTicket && (
                    <div className="flex gap-2">
                      <input
                        value={refReplyDrafts[tk.id] ?? tk.staff_reply ?? ''}
                        onChange={(e) =>
                          setRefReplyDrafts((prev) => ({ ...prev, [tk.id]: e.target.value }))
                        }
                        placeholder="Staff guidance or shelf directions..."
                        className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const replyText = (refReplyDrafts[tk.id] ?? tk.staff_reply ?? '').trim();
                          if (!replyText) return;
                          void onReplyReferenceTicket(tk.id, replyText, 'Answered').then(() =>
                            setToast(`Answered ticket "${tk.subject}".`)
                          );
                        }}
                        className="rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                      >
                        Send Reply
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              COAR Notify W3C LDN Ledger ({(snapshot.coar_notifications ?? []).length})
            </h3>
            <div className="space-y-2 text-xs">
              {(snapshot.coar_notifications ?? []).map((cn) => (
                <div key={cn.id} className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-stone-900">
                      {cn.direction} · {cn.pattern}
                    </span>
                    <StatusBadge tone="emerald">{cn.status}</StatusBadge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-stone-600">
                    Inbox: {cn.target_inbox} · Object: {cn.object_uri}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Browsertrix Web Archive QA &amp; Memento Ledger ({(snapshot.web_archive_qa ?? []).length})
            </h3>
            <div className="space-y-2 text-xs">
              {(snapshot.web_archive_qa ?? []).map((qa) => (
                <div key={qa.id} className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">{qa.title}</span>
                    <div className="flex gap-1">
                      <StatusBadge tone={qa.qa_grade === 'Excellent' ? 'emerald' : 'amber'}>{qa.qa_grade}</StatusBadge>
                      <StatusBadge tone={qa.link_health === 'Healthy' ? 'sky' : 'rose'}>{qa.link_health}</StatusBadge>
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-stone-600">{qa.qa_notes}</p>
                </div>
              ))}
            </div>
            {onSaveWebArchiveQa && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!waczTitle.trim() || !waczUrl.trim()) return;
                  void onSaveWebArchiveQa({
                    title: waczTitle.trim(),
                    sourceUrl: waczUrl.trim(),
                    mementoUrl: `https://web.archive.org/web/20260101000000/${waczUrl.trim()}`,
                    qaGrade: 'Excellent',
                    linkHealth: 'Healthy',
                    qaNotes: 'Staff Browsertrix WACZ & replay verified.',
                  }).then(() => {
                    setWaczTitle('');
                    setWaczUrl('');
                    setToast('Logged Browsertrix Web Archive QA audit!');
                  });
                }}
                className="flex flex-wrap gap-2 pt-1 text-xs"
              >
                <input
                  value={waczTitle}
                  onChange={(e) => setWaczTitle(e.target.value)}
                  placeholder="Archived source title"
                  className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
                <input
                  value={waczUrl}
                  onChange={(e) => setWaczUrl(e.target.value)}
                  placeholder="https://example.org/resource"
                  className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
                <button type="submit" className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-white">
                  Log WACZ QA
                </button>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              SubjectsPlus Research Guides Publisher ({(snapshot.subject_guides ?? []).length})
            </h3>
            {onSaveSubjectGuide && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!guideTitle.trim()) return;
                  void onSaveSubjectGuide({
                    title: guideTitle.trim(),
                    subjectArea: guideSubject.trim() || 'General Research',
                    summary: guideSummary.trim() || 'Curated faculty librarian starting guide.',
                    featuredBookIds: snapshot.books.slice(0, 2).map((b) => b.id),
                    externalLinks: [],
                  }).then(() => {
                    setGuideTitle('');
                    setGuideSummary('');
                    setToast('Published Subject Research Guide to Catalog!');
                  });
                }}
                className="space-y-2 text-xs"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={guideTitle}
                    onChange={(e) => setGuideTitle(e.target.value)}
                    placeholder="Guide title (e.g., Algorithmic Classics)"
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                  <input
                    value={guideSubject}
                    onChange={(e) => setGuideSubject(e.target.value)}
                    placeholder="Subject area"
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={guideSummary}
                    onChange={(e) => setGuideSummary(e.target.value)}
                    placeholder="One-line guide description..."
                    className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                  <button type="submit" className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white">
                    Publish Guide
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}

      {/* SECTION 6: Phase 8 Holiday Calendar, Notice Templates, Embargo Requests, PRONOM & NISO TRACE */}
      {section === 'cal_notices_trace' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Holiday &amp; Branch Closure Calendar ({(snapshot.library_holidays ?? []).length})
            </h3>
            <div className="max-h-40 space-y-1.5 overflow-y-auto text-xs">
              {(snapshot.library_holidays ?? []).map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5">
                  <span>
                    <strong className="font-mono">{h.holiday_date}</strong> · {h.title} ({h.branch})
                  </span>
                  {onDeleteLibraryHoliday && (
                    <button
                      type="button"
                      onClick={() =>
                        void onDeleteLibraryHoliday(h.id).then(() =>
                          setToast(`Removed holiday "${h.title}".`)
                        )
                      }
                      className="text-rose-700 underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            {onSaveLibraryHoliday && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!holTitle.trim()) return;
                  void onSaveLibraryHoliday({
                    holidayDate: holDate,
                    title: holTitle.trim(),
                    branch: holBranch.trim() || 'All',
                    isRecurringYearly: false,
                  }).then(() => {
                    setHolTitle('');
                    setToast('Added service-point holiday closure!');
                  });
                }}
                className="flex flex-wrap gap-2 text-xs"
              >
                <input
                  type="date"
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="rounded-lg border border-stone-300 px-2 py-1"
                />
                <input
                  value={holTitle}
                  onChange={(e) => setHolTitle(e.target.value)}
                  placeholder="Holiday / Inventory Closure Title"
                  className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1"
                />
                <input
                  value={holBranch}
                  onChange={(e) => setHolBranch(e.target.value)}
                  placeholder="Branch (All)"
                  className="w-28 rounded-lg border border-stone-300 px-2 py-1"
                />
                <button type="submit" className="rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white">
                  Add Closure
                </button>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Patron Notice Templates ({(snapshot.notice_templates ?? []).length})
            </h3>
            {onSaveNoticeTemplate && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onSaveNoticeTemplate({
                    templateKey: tplKey,
                    subjectTemplate: tplSubject,
                    bodyTemplate: tplBody,
                  }).then(() => setToast(`Saved "${tplKey}" notice template!`));
                }}
                className="space-y-2 text-xs"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={tplKey}
                    onChange={(e) => setTplKey(e.target.value)}
                    placeholder="template_key"
                    className="rounded-lg border border-stone-300 px-2.5 py-1 font-mono"
                  />
                  <input
                    value={tplSubject}
                    onChange={(e) => setTplSubject(e.target.value)}
                    placeholder="Subject template"
                    className="rounded-lg border border-stone-300 px-2.5 py-1"
                  />
                </div>
                <textarea
                  rows={2}
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
                <p className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-950">
                  <strong>Preview:</strong>{' '}
                  {renderNoticeTemplate(tplBody, {
                    patron_name: 'Ananya Iyer',
                    book_title: 'Effective Java',
                    copy_code: 'COPY-1001',
                    branch: 'Main Branch',
                    expires_at: '2026-12-28 17:00',
                    due_date: '2026-12-26',
                  })}
                </p>
                <button type="submit" className="rounded-lg bg-stone-900 px-3 py-1 font-semibold text-white">
                  Save Notice Template
                </button>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              PRONOM Format Obsolescence Monitor ({(snapshot.preservation_objects ?? []).length})
            </h3>
            <div className="space-y-1.5 text-xs">
              {(snapshot.preservation_objects ?? []).map((obj) => {
                const risk = assessPreservationFormatRisk(obj);
                return (
                  <div key={obj.id} className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900">{obj.object_label}</span>
                      <div className="flex gap-1">
                        <span className="rounded bg-stone-200 px-1.5 py-0.5 font-mono text-[10px]">{obj.pronom_puid || risk.puid}</span>
                        <StatusBadge tone={risk.risk === 'Low' ? 'emerald' : risk.risk === 'Watch' ? 'amber' : 'rose'}>
                          {risk.risk} Risk
                        </StatusBadge>
                      </div>
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-600">
                      Target: <strong>{obj.normalization_target || risk.normalizationTarget}</strong> · {risk.notes}
                    </p>
                  </div>
                );
              })}
            </div>

            {onLogEquipmentMaintenance && (snapshot.equipment_items ?? []).length > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!maintEquipId) return;
                  void onLogEquipmentMaintenance({
                    equipmentId: maintEquipId,
                    actionType: maintAction,
                    notes: maintNote.trim() || 'Routine calibration & safety inspection',
                    nextDueDate: maintNextDate || null,
                  }).then(() => {
                    setMaintNote('');
                    setToast('Logged preventative equipment maintenance check!');
                  });
                }}
                className="space-y-2 border-t border-stone-100 pt-2 text-xs"
              >
                <p className="font-bold text-stone-800">
                  Equipment Calibration &amp; Repair Log ({(snapshot.equipment_maintenance_logs ?? []).length})
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    aria-label="Equipment asset"
                    value={maintEquipId}
                    onChange={(e) => setMaintEquipId(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1"
                  >
                    {(snapshot.equipment_items ?? []).map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.asset_code} · {eq.name.slice(0, 22)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Maintenance action"
                    value={maintAction}
                    onChange={(e) => setMaintAction(e.target.value as typeof maintAction)}
                    className="rounded-lg border border-stone-300 px-2 py-1"
                  >
                    <option value="Calibration">Calibration</option>
                    <option value="Repair">Repair</option>
                    <option value="Cleaning">Cleaning</option>
                    <option value="SafetyCheck">SafetyCheck</option>
                  </select>
                  <input
                    type="date"
                    value={maintNextDate}
                    onChange={(e) => setMaintNextDate(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={maintNote}
                    onChange={(e) => setMaintNote(e.target.value)}
                    placeholder="Service notes..."
                    className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1"
                  />
                  <button type="submit" className="rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white">
                    Log Service
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h3 className="text-sm font-bold text-stone-900">
              Embargo Access Queue ({(snapshot.repository_access_requests ?? []).length}) · NISO TRACE Telemetry ({(snapshot.ai_provenance_telemetry ?? []).length})
            </h3>
            <div className="space-y-2 text-xs">
              {(snapshot.repository_access_requests ?? []).map((req) => (
                <div key={req.id} className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">
                      {req.requester_name} ({req.requester_email})
                    </span>
                    <StatusBadge tone={req.status === 'Approved' ? 'emerald' : req.status === 'Declined' ? 'rose' : 'amber'}>
                      {req.status}
                    </StatusBadge>
                  </div>
                  <p className="text-[11px] text-stone-600">{req.justification}</p>
                  {req.status === 'Pending' && onReviewEmbargoRequest && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          void onReviewEmbargoRequest(
                            req.id,
                            'Approved',
                            'Scoped research copy access approved for 14 days.',
                            new Date(Date.now() + 14 * 86_400_000).toISOString()
                          ).then(() => setToast('Approved repository access request!'))
                        }
                        className="rounded bg-emerald-800 px-2.5 py-0.5 font-semibold text-white"
                      >
                        Approve Copy Access
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onReviewEmbargoRequest(req.id, 'Declined', 'Insufficient institutional justification.')
                            .then(() => setToast('Declined request.'))
                        }
                        className="rounded border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-800"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}

              <div className="space-y-1 border-t border-stone-100 pt-2">
                <p className="font-bold text-stone-800">
                  1-on-1 Consultations ({(snapshot.librarian_appointments ?? []).length}) &amp; NISO TRACE Events
                </p>
                {(snapshot.librarian_appointments ?? []).slice(0, 3).map((ap) => (
                  <div key={ap.id} className="flex items-center justify-between gap-2 rounded bg-stone-50 px-2.5 py-1 text-[11px]">
                    <span>
                      <strong>{ap.member_name}</strong> · {ap.topic} ({ap.appointment_date} {ap.slot_time})
                    </span>
                    {ap.status === 'Scheduled' && onUpdateAppointmentStatus ? (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateAppointmentStatus(ap.id, 'Completed').then(() =>
                            setToast('Marked consultation completed.')
                          )
                        }
                        className="rounded bg-emerald-800 px-2 py-0.5 font-semibold text-white"
                      >
                        Mark Done
                      </button>
                    ) : (
                      <StatusBadge tone="slate">{ap.status}</StatusBadge>
                    )}
                  </div>
                ))}
                {(snapshot.ai_provenance_telemetry ?? []).slice(0, 4).map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between rounded bg-indigo-50/60 px-2.5 py-1 text-[11px]">
                    <span className="truncate font-medium text-indigo-950">
                      [{ev.event_type}] {ev.query_topic}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-indigo-800">{ev.verification_grade}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
