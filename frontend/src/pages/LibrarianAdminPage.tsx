import { lazy, Suspense, useState } from 'react';
import {
  ArrowLeftRight,
  BookPlus,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Download,
  FileWarning,
  Gift,
  Layers,
  Lightbulb,
  Play,
  Plus,
  Printer,
  QrCode,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  Book,
  BookDonation,
  BookRelationType,
  BookSuggestion,
  ConditionSeverity,
  Copy,
  CopyCondition,
  CopyConditionEventType,
  CopyStatus,
  DonationStatus,
  Fine,
  Member,
  MemberRole,
  SerialFrequency,
  StudySlot,
  SuggestionStatus,
} from '../schemas/index.ts';
import { checkBorrowEligibility, getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import {
  evaluateLostReplacementBilling,
  runCatalogIntegrityAudit,
} from '../domain/phase10Governance.ts';
import { StatusBadge, copyStatusTone } from '../components/StatusBadge.tsx';
import {
  buildUpiPaymentUri,
  generateCode128DataUrl,
  generateQrDataUrl,
} from '../services/barcodePrint.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import { uploadCopyConditionPhoto } from '../services/coverUpload.ts';
import { getSupabaseClient } from '../services/supabaseClient.ts';
import { useI18n } from '../i18n/translations.ts';

const BarcodeScannerModal = lazy(() =>
  import('../components/BarcodeScannerModal.tsx').then((m) => ({
    default: m.BarcodeScannerModal,
  }))
);

const AcquisitionsOperationsPanel = lazy(() =>
  import('../components/AcquisitionsOperationsPanel.tsx').then((m) => ({
    default: m.AcquisitionsOperationsPanel,
  }))
);
const Phase46OperationsWorkbench = lazy(() =>
  import('../components/Phase46OperationsWorkbench.tsx').then((m) => ({
    default: m.Phase46OperationsWorkbench,
  }))
);

const Phase11OperationsConsole = lazy(() =>
  import('../components/Phase11OperationsConsole.tsx').then((m) => ({
    default: m.Phase11OperationsConsole,
  }))
);

const Phase12GovernanceLab = lazy(() =>
  import('../components/Phase12GovernanceLab.tsx').then((m) => ({
    default: m.Phase12GovernanceLab,
  }))
);

const Phase13OperationsLab = lazy(() =>
  import('../components/Phase13OperationsLab.tsx').then((m) => ({
    default: m.Phase13OperationsLab,
  }))
);

interface LibrarianAdminPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  useSupabaseStorage?: boolean;
  onOpenBookForm: (book: Book | null) => void;
  onSaveBook: (book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }) => Promise<void>;
  onSaveCopy: (copy: Omit<Copy, 'id' | 'created_at'> & { id?: string }) => Promise<void>;
  onDeleteCopy: (copyId: string) => Promise<void>;
  onCheckout: (input: { copyId?: string; bookId?: string; memberId: string }) => Promise<void>;
  onReturn: (copyId: string) => Promise<{ assignedHoldMemberId?: string }>;
  onApproveRequest: (loanId: string) => Promise<void>;
  onRejectRequest: (loanId: string, reason: string) => Promise<void>;
  onUpdateMember: (
    memberId: string,
    updates: Partial<Pick<Member, 'status' | 'role' | 'max_loans_override'>>
  ) => Promise<void>;
  onRecordPayment: (fineId: string, amount: number, notes: string) => Promise<void>;
  onWaiveFine: (fineId: string, notes: string) => Promise<void>;
  onRunOverdueScan: () => Promise<{ newlyOverdue: number; finesUpdated: number; expiredHolds: number }>;
  onUpdateSuggestion?: (
    suggestionId: string,
    status: SuggestionStatus,
    staffNotes: string
  ) => Promise<void>;
  onCatalogSuggestion?: (suggestion: BookSuggestion) => void;
  onUpdateDonationStatus?: (
    donationId: string,
    status: DonationStatus,
    staffNotes: string
  ) => Promise<void>;
  onCatalogDonation?: (donation: BookDonation) => void;
  onSaveStocktakeAudit?: (input: {
    wingFilter: string;
    totalExpected: number;
    scannedBarcodes: string[];
    missingBarcodes: string[];
    misplacedBarcodes: string[];
    notes: string;
  }) => Promise<void>;
  onRecordCopyDamageClaim?: (input: {
    copyId: string;
    loanId?: string | null;
    eventType: CopyConditionEventType;
    condition: CopyCondition;
    severity: ConditionSeverity;
    damageFee: number;
    photoUrl: string;
    notes: string;
  }) => Promise<void>;
  onBlockSpaceMaintenance?: (input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    reason: string;
  }) => Promise<void>;
  onCreatePurchaseOrder?: (input: {
    vendorId: string;
    budgetId: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }) => Promise<void>;
  onReceivePurchaseOrder?: (poId: string) => Promise<void>;
  onCreateSerialSubscription?: (input: {
    issn: string;
    title: string;
    vendorId?: string | null;
    frequency: SerialFrequency;
    branch: string;
    volume: number;
    issueNumber: number;
  }) => Promise<void>;
  onReceiveSerialIssue?: (issueId: string) => Promise<void>;
  onReturnEquipment?: (equipmentId: string) => Promise<void>;
  onCreateExhibit?: (input: {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
    bookIds: string[];
  }) => Promise<void>;
  onSaveBookRelation?: (input: {
    sourceBookId: string;
    targetBookId: string;
    relationType: BookRelationType;
    notes: string;
  }) => Promise<void>;
  onSaveAuthorityTerm?: (input: {
    termType: 'Author' | 'Subject' | 'Title';
    variantTerm: string;
    authorizedTerm: string;
    seeAlso: string[];
  }) => Promise<void>;
  onOpenAdminLogin?: () => void;
  sushiEndpointUrl?: string;
  onReturnCopyWithBranch?: (
    copyId: string,
    returnBranch: string
  ) => Promise<{
    copy: {
      copy_code: string;
      branch?: string;
      transit_status?: string;
      transit_slip_code?: string | null;
      is_floating?: boolean;
    };
  }>;
  onStageMarcRecords?: (
    filename: string,
    rawFormat: 'ISO2709' | 'MARCXML',
    records: Array<Record<string, unknown>>
  ) => Promise<unknown>;
  onSaveErmLicense?: (input: {
    packageName: string;
    vendorName: string;
    startDate: string;
    endDate: string;
    annualCost: number;
    illElectronicPermitted: boolean;
    perpetualAccess: boolean;
    termsSummary: string;
  }) => Promise<import('../schemas/index.ts').ErmLicense>;
  onImportKbartHoldings?: (
    licenseId: string | null,
    rows: ReturnType<typeof import('../services/openApisExtended.ts').parseKbartPhase3Tsv>
  ) => Promise<number>;
  onRunPremisAudit?: () => Promise<{ checkedObjects: number }>;
  onVerifyMarrakeshMember?: (memberId: string, docNote: string) => Promise<unknown>;
  onUpdateHomeboundStatus?: (
    deliveryId: string,
    status: import('../schemas/index.ts').HomeboundDelivery['status']
  ) => Promise<unknown>;
  onUpdateMakerspaceJobStatus?: (
    jobId: string,
    status: import('../schemas/index.ts').MakerspaceJob['status']
  ) => Promise<unknown>;
  onSaveOralHistory?: (input: {
    title: string;
    interviewee: string;
    interviewer: string;
    mediaUrl: string;
    vttTranscript: string;
    entities: string[];
  }) => Promise<import('../schemas/index.ts').OralHistory>;
  onSaveArchivalEadNode?: (input: {
    collectionCode: string;
    parentId?: string | null;
    level: import('../schemas/index.ts').ArchivalEadNode['level'];
    unitTitle: string;
    unitDate: string;
    extent: string;
    scopeNote: string;
  }) => Promise<import('../schemas/index.ts').ArchivalEadNode>;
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
  onBatchUpdateMemberStatus?: (
    memberIds: string[],
    status: Member['status']
  ) => Promise<number>;
  onBatchUpdateCopies?: (
    copyIds: string[],
    patch: {
      branch?: string;
      shelfLocation?: string;
      status?: Copy['status'];
      isFloating?: boolean;
    }
  ) => Promise<number>;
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
  onCreateAcquisitionClaim?: (input: {
    targetType: 'PurchaseOrder' | 'SerialIssue';
    targetId: string;
    vendorId?: string | null;
    claimNumber: string;
    edifactMessage: string;
  }) => Promise<unknown>;
  onStageHoldFulfillment?: (
    reservationId: string,
    mode: 'Desk' | 'SmartLocker' | 'Curbside',
    lockerCode?: string,
    curbsideBay?: string
  ) => Promise<unknown>;
  onIssueItemRecall?: (loanId: string, reason: string) => Promise<unknown>;
  onRecordCirculationOverride?: (input: {
    memberId?: string | null;
    bookId?: string | null;
    copyId?: string | null;
    overrideCode: import('../schemas/index.ts').CirculationOverride['override_code'];
    reason: string;
  }) => Promise<unknown>;
  onUpdateReadingRoomCallStatus?: (
    id: string,
    status: import('../schemas/index.ts').ReadingRoomCall['status'],
    tableAssignment?: string
  ) => Promise<unknown>;
  onUpdateLoanClaimStatus?: (
    loanId: string,
    action: 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'FoundInLibrary' | 'PaidReplacement',
    replacementFee?: number
  ) => Promise<unknown>;
  onMoveHoldTarget?: (reservationId: string, targetBookId: string, targetCopyId?: string | null) => Promise<unknown>;
  onOpenPosShift?: (input: { registerName: string; openingFloat: number; notes?: string }) => Promise<unknown>;
  onClosePosShift?: (id: string, actualCountedCash: number, notes?: string) => Promise<unknown>;
  onExecuteFiscalRollover?: (
    targetYear: string,
    rolloverEncumbrances: boolean,
    carryOverPct: number,
    inflationPct?: number
  ) => Promise<unknown>;
  onSoftDeleteBook?: (bookId: string) => Promise<unknown>;
  onRestoreDeletedBook?: (bookId: string) => Promise<unknown>;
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
  onUpdateArticleRequestStatus?: (
    id: string,
    status: import('../schemas/index.ts').ArticleRequest['status'],
    scanUrl?: string
  ) => Promise<unknown>;
  onFulfillBatchHold?: (reservationId: string) => Promise<number>;
  onPseudonymizeLoans?: () => Promise<number>;
  onRecordIncident?: (
    input: Omit<import('../schemas/index.ts').PatronIncident, 'id' | 'reported_by' | 'created_at'>
  ) => Promise<void>;
  onSaveHandover?: (
    input: Omit<import('../schemas/index.ts').ShiftHandover, 'id' | 'staff_name' | 'created_at'>
  ) => Promise<void>;
  onAdvanceTrain?: (id: string) => Promise<void>;
  onSaveBulkProfile?: (
    input: Omit<import('../schemas/index.ts').BulkEditProfile, 'id' | 'last_run_at' | 'created_at'>
  ) => Promise<void>;
  onAdvanceRouting?: (id: string) => Promise<void>;
  onSaveConspectus?: (
    input: Omit<import('../schemas/index.ts').CollectionConspectusEntry, 'id' | 'updated_at'>
  ) => Promise<void>;
  onSaveRiskEntry?: (
    input: Omit<import('../schemas/index.ts').RiskRegisterEntry, 'id' | 'updated_at'>
  ) => Promise<void>;
  onResolveRisk?: (id: string, status: import('../schemas/index.ts').RiskRegisterEntry['status']) => Promise<void>;
  onConsumeDpBudget?: (epsilon: number) => Promise<void>;
  onSendEmailReceipt?: (input: {
    memberId: string;
    actionType: import('../schemas/index.ts').CirculationEmailReceipt['action_type'];
    bookTitle: string;
    dueDate: string | null;
  }) => Promise<void>;
  onSaveArmRecord?: (
    input: Omit<import('../schemas/index.ts').AccessibilityRemediationRecord, 'id' | 'created_at'>
  ) => Promise<void>;
  onSaveEbaAllocation?: (
    input: Omit<import('../schemas/index.ts').EbaSelectionAllocation, 'id' | 'updated_at'>
  ) => Promise<void>;
  onSelectEbaPermanent?: (id: string) => Promise<void>;
  onUpdateSettings?: (patch: Partial<import('../schemas/index.ts').LibrarySettings>) => Promise<void>;
}

export function LibrarianAdminPage({
  snapshot,
  currentMember,
  useSupabaseStorage = false,
  onOpenBookForm,
  onSaveBook,
  onSaveCopy,
  onDeleteCopy,
  onCheckout,
  onReturn,
  onApproveRequest,
  onRejectRequest,
  onUpdateMember,
  onRecordPayment,
  onWaiveFine,
  onRunOverdueScan,
  onUpdateSuggestion,
  onCatalogSuggestion,
  onUpdateDonationStatus,
  onCatalogDonation,
  onSaveStocktakeAudit,
  onRecordCopyDamageClaim,
  onBlockSpaceMaintenance,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
  onCreateSerialSubscription,
  onReceiveSerialIssue,
  onReturnEquipment,
  onCreateExhibit,
  onSaveBookRelation,
  onSaveAuthorityTerm,
  onOpenAdminLogin,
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
  onBatchUpdateMemberStatus,
  onBatchUpdateCopies,
  onSaveLibraryHoliday,
  onDeleteLibraryHoliday,
  onLogEquipmentMaintenance,
  onSaveNoticeTemplate,
  onReviewEmbargoRequest,
  onUpdateAppointmentStatus,
  onCreateAcquisitionClaim,
  onStageHoldFulfillment,
  onIssueItemRecall,
  onRecordCirculationOverride,
  onUpdateReadingRoomCallStatus,
  onUpdateLoanClaimStatus,
  onMoveHoldTarget,
  onOpenPosShift,
  onClosePosShift,
  onExecuteFiscalRollover,
  onSoftDeleteBook,
  onRestoreDeletedBook,
  onRecordConservationTreatment,
  onLogLinkRotAudit,
  onUpdateArticleRequestStatus,
  onFulfillBatchHold,
  onPseudonymizeLoans,
  onRecordIncident,
  onSaveHandover,
  onAdvanceTrain,
  onSaveBulkProfile,
  onAdvanceRouting,
  onSaveConspectus,
  onSaveRiskEntry,
  onResolveRisk,
  onConsumeDpBudget,
  onSendEmailReceipt,
  onSaveArmRecord,
  onSaveEbaAllocation,
  onSelectEbaPermanent,
  onUpdateSettings,
}: LibrarianAdminPageProps) {
  const [posFloatDraft, setPosFloatDraft] = useState('1000');
  const [posCountDraft, setPosCountDraft] = useState('1250');
  const [moveHoldTargetBookId, setMoveHoldTargetBookId] = useState('');
  const [showIntegrityAudit, setShowIntegrityAudit] = useState(false);
  const { t, l } = useI18n();
  const [subTab, setSubTab] = useState<
    | 'desk'
    | 'inventory'
    | 'ops'
    | 'standards'
    | 'phase11'
    | 'phase12'
    | 'phase13'
    | 'claims'
    | 'suggestions'
    | 'donations'
    | 'stocktake'
    | 'members'
    | 'fines'
  >('desk');
  const [scannerTarget, setScannerTarget] = useState<
    'checkout-copy' | 'checkout-member' | 'return' | 'stocktake' | null
  >(null);

  const [checkoutCopyId, setCheckoutCopyId] = useState('');
  const [checkoutMemberId, setCheckoutMemberId] = useState('');
  const [returnCopyId, setReturnCopyId] = useState('');

  const [inventorySearch, setInventorySearch] = useState('');
  const [showArchivedInventory, setShowArchivedInventory] = useState(true);
  const [labelBookTarget, setLabelBookTarget] = useState<Book | null>(null);

  // Batch Barcode Queue (F6) & Koha-Style Batch Copy Modification
  const [queuedCopyIds, setQueuedCopyIds] = useState<string[]>([]);
  const [showBatchLabelsModal, setShowBatchLabelsModal] = useState(false);
  const [batchBranch, setBatchBranch] = useState('Main Branch');
  const [batchShelf, setBatchShelf] = useState('');
  const [batchStatus, setBatchStatus] = useState<CopyStatus | ''>('');

  // Condition Logs, Damage Claims & Maintenance Blackouts (F5, F7)
  const [claimCopyId, setClaimCopyId] = useState('');
  const [claimLoanId, setClaimLoanId] = useState('');
  const [claimEventType, setClaimEventType] = useState<CopyConditionEventType>('DamageClaim');
  const [claimCondition, setClaimCondition] = useState<CopyCondition>('Damaged');
  const [claimSeverity, setClaimSeverity] = useState<ConditionSeverity>('Moderate');
  const [claimFee, setClaimFee] = useState('150');
  const [claimPhotoUrl, setClaimPhotoUrl] = useState('');
  const [claimPhotoStat, setClaimPhotoStat] = useState<string | null>(null);
  const [claimNotes, setClaimNotes] = useState('');
  const [maintSpaceId, setMaintSpaceId] = useState(snapshot.study_spaces[0]?.id ?? '');
  const [maintDate, setMaintDate] = useState(new Date().toISOString().slice(0, 10));
  const [maintSlot, setMaintSlot] = useState<StudySlot>('Morning');
  const [maintReason, setMaintReason] = useState('Scheduled AC / Electrical Inspection');

  // Stocktake Audit & Donation Triage State (#3, #8)
  const [donationNotes, setDonationNotes] = useState<Record<string, string>>({});
  const [stocktakeWing, setStocktakeWing] = useState<string>('All Floors');
  const [stocktakeInput, setStocktakeInput] = useState('');
  const [scannedBarcodes, setScannedBarcodes] = useState<string[]>([]);

  // Phase 9 Desk Override & Hold Fulfillment State
  const [overrideCode, setOverrideCode] = useState<import('../schemas/index.ts').CirculationOverride['override_code']>('FACULTY_COURTESY');
  const [overrideMemberId, setOverrideMemberId] = useState(snapshot.members[0]?.id ?? '');
  const [overrideReason, setOverrideReason] = useState('');
  const [stocktakeAuditNotes, setStocktakeAuditNotes] = useState('');
  const [receiptFineTarget, setReceiptFineTarget] = useState<Fine | null>(null);
  const [upiPreviewFine, setUpiPreviewFine] = useState<{ fine: Fine; qrUrl: string } | null>(null);
  const [suggestionNotes, setSuggestionNotes] = useState<Record<string, string>>({});

  const [selectedBookForCopies, setSelectedBookForCopies] = useState<string | null>(null);
  const [newCopyCode, setNewCopyCode] = useState('');
  const [newBarcode, setNewBarcode] = useState('');
  const [newBranch, setNewBranch] = useState('Main Granthalaya');
  const [newShelf, setNewShelf] = useState('Floor 1 · General · A1');
  const [newCondition, setNewCondition] = useState<CopyCondition>('New');

  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [fineFilter, setFineFilter] = useState<'all' | 'Unpaid' | 'Paid' | 'Waived'>('Unpaid');
  const [fineAmounts, setFineAmounts] = useState<Record<string, string>>({});
  const [fineNotes, setFineNotes] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  if (
    !currentMember ||
    (currentMember.role !== 'librarian' && currentMember.role !== 'admin')
  ) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-700" aria-hidden="true" />
        <h1 className="mt-3 font-serif-display text-2xl font-bold text-stone-900">
          Librarian Access Required
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          This workspace requires <code className="font-mono">librarian</code> or{' '}
          <code className="font-mono">admin</code> privileges enforced by PostgreSQL Row-Level Security.
        </p>
        {onOpenAdminLogin && (
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="mt-5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800"
          >
            Go to Admin Login
          </button>
        )}
      </div>
    );
  }

  const isAdmin = currentMember.role === 'admin';
  const bookMap = new Map(snapshot.books.map((b) => [b.id, b]));
  const copyMap = new Map(snapshot.copies.map((c) => [c.id, c]));
  const memberMap = new Map(snapshot.members.map((m) => [m.id, m]));

  const issuableCopies = snapshot.copies.filter(
    (c) => c.status === 'Available' || c.status === 'Reserved'
  );
  const checkedOutCopies = snapshot.copies.filter((c) => c.status === 'CheckedOut');
  const pendingRequests = snapshot.loans.filter((l) => l.status === 'Pending');

  const pseudoDb = {
    ...snapshot,
    audit_logs: snapshot.audit_logs,
  };

  const selectedCheckoutCopy = copyMap.get(checkoutCopyId);
  const checkoutEligibility =
    selectedCheckoutCopy && checkoutMemberId
      ? checkBorrowEligibility(
          pseudoDb,
          checkoutMemberId,
          selectedCheckoutCopy.book_id,
          selectedCheckoutCopy.id
        )
      : null;

  const handleAction = async (fn: () => Promise<void>, okMessage: string) => {
    setBusy(true);
    setBanner(null);
    try {
      await fn();
      setBanner({ tone: 'ok', text: okMessage });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const recordStocktakeBarcode = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const matched = snapshot.copies.find(
      (c) =>
        c.barcode.toLowerCase() === clean.toLowerCase() ||
        c.copy_code.toLowerCase() === clean.toLowerCase()
    );
    const canonical = matched?.barcode ?? clean;
    setScannedBarcodes((prev) => (prev.includes(canonical) ? prev : [...prev, canonical]));
    setBanner({
      tone: matched ? 'ok' : 'err',
      text: matched
        ? `Scanned ${matched.barcode} (${matched.copy_code} · ${matched.shelf_location}).`
        : `Scanned unknown barcode "${clean}" — flagged in discrepancy report.`,
    });
  };

  const handleBarcodeScan = (code: string) => {
    if (scannerTarget === 'stocktake') {
      recordStocktakeBarcode(code);
      return;
    }
    const normalized = code.trim().toLowerCase();
    if (scannerTarget === 'checkout-member') {
      const matchedMember = snapshot.members.find(
        (m) =>
          m.member_code.toLowerCase() === normalized ||
          m.id.toLowerCase() === normalized
      );
      if (!matchedMember) {
        setBanner({ tone: 'err', text: `No member matches QR/code "${code}".` });
        return;
      }
      setCheckoutMemberId(matchedMember.id);
      setBanner({
        tone: 'ok',
        text: `Selected member ${matchedMember.full_name} (${matchedMember.member_code}).`,
      });
      return;
    }

    const matchedCopy = snapshot.copies.find(
      (c) =>
        c.barcode.toLowerCase() === normalized ||
        c.copy_code.toLowerCase() === normalized
    );
    if (!matchedCopy) {
      setBanner({ tone: 'err', text: `No copy matches barcode "${code}".` });
      return;
    }
    if (scannerTarget === 'checkout-copy') {
      setCheckoutCopyId(matchedCopy.id);
    } else if (scannerTarget === 'return') {
      setReturnCopyId(matchedCopy.id);
    }
    setBanner({
      tone: 'ok',
      text: `Scanned ${matchedCopy.copy_code} (${bookMap.get(matchedCopy.book_id)?.title ?? ''}).`,
    });
  };

  const filteredBooks = snapshot.books.filter((book) => {
    if (!showArchivedInventory && book.is_archived) return false;
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      book.title.toLowerCase().includes(q) ||
      book.authors.some((a) => a.toLowerCase().includes(q)) ||
      book.call_number.toLowerCase().includes(q) ||
      (book.isbn_13 && book.isbn_13.toLowerCase().includes(q))
    );
  });

  const pendingSuggestionsCount = snapshot.book_suggestions.filter(
    (s) => s.status === 'Pending'
  ).length;

  const sortedSuggestions = [...snapshot.book_suggestions].sort((a, b) => {
    const aVotes = snapshot.suggestion_upvotes.filter((u) => u.suggestion_id === a.id).length;
    const bVotes = snapshot.suggestion_upvotes.filter((u) => u.suggestion_id === b.id).length;
    if (aVotes !== bVotes) return bVotes - aVotes;
    return b.created_at.localeCompare(a.created_at);
  });

  const filteredMembers = snapshot.members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
    );
  });

  const toggleQueueCopy = (copyId: string) => {
    setQueuedCopyIds((prev) =>
      prev.includes(copyId) ? prev.filter((id) => id !== copyId) : [...prev, copyId]
    );
  };

  const queuedCopiesList = queuedCopyIds
    .map((id) => copyMap.get(id))
    .filter((c): c is Copy => Boolean(c));

  const filteredFines = snapshot.fines.filter((f) =>
    fineFilter === 'all' ? true : f.status === fineFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div>
          <h1 className="font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            {l('Librarian Operations Desk', 'पुस्तकालय संचालन डेस्क')}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {l(
              'Atomic PostgreSQL RPC circulation, multi-branch inventory, condition claims, patron directory, and fine ledger.',
              'परमाणु परिसंचरण, बहु-शाखा संग्रह, क्षति दावे, पाठक निर्देशिका व जुर्माना प्रबंधन।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-stone-200/80 bg-stone-100/90 p-1">
          {(
            [
              ['desk', l('Checkout & Requests', 'निर्गम व अनुरोध'), ArrowLeftRight],
              ['inventory', l('Catalog & Copies', 'कैटलॉग व प्रतियाँ'), Layers],
              ['ops', t('acquisitionsHeading'), Sparkles],
              ['standards', l('ERM · PREMIS · Consortia', 'ईआरएम · प्रिमिस · कंसोर्टिया'), Sparkles],
              ['phase11', l('Global Federation & Safety', 'ग्लोबल फेडरेशन व सुरक्षा'), ShieldAlert],
              ['phase12', l('Conspectus · Risk · DP · SROI', 'संग्रह · जोखिम · गोपनीयता · SROI'), Sparkles],
              ['phase13', l('EBA · ARM · ERM · ISBDM', 'ईबीए · सुगम्यता · ईआरएम · ISBDM'), Layers],
              ['claims', t('conditionClaimsTab'), FileWarning],
              ['suggestions', l('Book Requests', 'पुस्तक सुझाव'), Lightbulb],
              ['donations', l('Donations', 'पुस्तक दान'), Gift],
              ['stocktake', l('Stocktake Audit', 'स्टॉकटेक'), ClipboardCheck],
              ['members', l('Members', 'सदस्य'), Users],
              ['fines', l('Fines Ledger', 'जुर्माना खाता'), Coins],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                subTab === id
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
              {id === 'desk' && pendingRequests.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {pendingRequests.length}
                </span>
              )}
              {id === 'suggestions' && pendingSuggestionsCount > 0 && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {pendingSuggestionsCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-sm font-medium ${
            banner.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {banner.text}
        </div>
      )}

      {subTab === 'ops' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-stone-500">Loading Operations Module…</div>}>
          <AcquisitionsOperationsPanel
            snapshot={snapshot}
            onCreatePurchaseOrder={async (input) => {
              if (onCreatePurchaseOrder) await onCreatePurchaseOrder(input);
            }}
            onReceivePurchaseOrder={async (poId) => {
              if (onReceivePurchaseOrder) await onReceivePurchaseOrder(poId);
            }}
            onCreateSerialSubscription={async (input) => {
              if (onCreateSerialSubscription) await onCreateSerialSubscription(input);
            }}
            onReceiveSerialIssue={async (id) => {
              if (onReceiveSerialIssue) await onReceiveSerialIssue(id);
            }}
            onReturnEquipment={async (id) => {
              if (onReturnEquipment) await onReturnEquipment(id);
            }}
            onCreateExhibit={async (input) => {
              if (onCreateExhibit) await onCreateExhibit(input);
            }}
            onSaveBookRelation={async (input) => {
              if (onSaveBookRelation) await onSaveBookRelation(input);
            }}
            onSaveAuthorityTerm={async (input) => {
              if (onSaveAuthorityTerm) await onSaveAuthorityTerm(input);
            }}
            onReplayOfflineStocktake={async (payload) => {
              if (!onSaveStocktakeAudit) return;
              await onSaveStocktakeAudit({
                wingFilter: String(payload.wingFilter ?? 'All'),
                totalExpected: Number(payload.totalExpected ?? 0),
                scannedBarcodes: (payload.scannedBarcodes as string[]) ?? [],
                missingBarcodes: (payload.missingBarcodes as string[]) ?? [],
                misplacedBarcodes: (payload.misplacedBarcodes as string[]) ?? [],
                notes: String(payload.notes ?? 'Synced from offline outbox'),
              });
            }}
            onCreateAcquisitionClaim={onCreateAcquisitionClaim}
            onExecuteFiscalRollover={onExecuteFiscalRollover}
          />
        </Suspense>
      )}

      {subTab === 'standards' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-stone-500">Loading ERM, PREMIS &amp; Consortia Workbench…</div>}>
          <Phase46OperationsWorkbench
            snapshot={snapshot}
            sushiEndpointUrl={sushiEndpointUrl}
            onReturnCopyWithBranch={
              onReturnCopyWithBranch ??
              (async () => ({ copy: { copy_code: 'N/A' } }))
            }
            onStageMarcRecords={onStageMarcRecords ?? (async () => ({}))}
            onSaveErmLicense={
              onSaveErmLicense ??
              (async () => {
                throw new Error('ERM handler unavailable');
              })
            }
            onImportKbartHoldings={onImportKbartHoldings ?? (async () => 0)}
            onRunPremisAudit={onRunPremisAudit ?? (async () => ({ checkedObjects: 0 }))}
            onVerifyMarrakeshMember={onVerifyMarrakeshMember ?? (async () => ({}))}
            onUpdateHomeboundStatus={onUpdateHomeboundStatus ?? (async () => ({}))}
            onUpdateMakerspaceJobStatus={onUpdateMakerspaceJobStatus ?? (async () => ({}))}
            onSaveOralHistory={
              onSaveOralHistory ??
              (async () => {
                throw new Error('Oral history handler unavailable');
              })
            }
            onSaveArchivalEadNode={
              onSaveArchivalEadNode ??
              (async () => {
                throw new Error('Archival EAD handler unavailable');
              })
            }
            onReplyReferenceTicket={onReplyReferenceTicket}
            onSaveSubjectGuide={onSaveSubjectGuide}
            onSaveWebArchiveQa={onSaveWebArchiveQa}
            onSaveLibraryHoliday={onSaveLibraryHoliday}
            onDeleteLibraryHoliday={onDeleteLibraryHoliday}
            onLogEquipmentMaintenance={onLogEquipmentMaintenance}
            onSaveNoticeTemplate={onSaveNoticeTemplate}
            onReviewEmbargoRequest={onReviewEmbargoRequest}
            onUpdateAppointmentStatus={onUpdateAppointmentStatus}
            onUpdateReadingRoomCallStatus={onUpdateReadingRoomCallStatus}
            onRecordConservationTreatment={onRecordConservationTreatment}
            onLogLinkRotAudit={onLogLinkRotAudit}
          />
        </Suspense>
      )}

      {subTab === 'phase11' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-stone-500">Loading Phase 11 Operations Console…</div>}>
          <Phase11OperationsConsole
            books={snapshot.books}
            loans={snapshot.loans}
            reservations={snapshot.reservations}
            donations={snapshot.book_donations}
            illRequests={snapshot.ill_requests ?? []}
            oralHistories={snapshot.oral_histories ?? []}
            serialSubs={snapshot.serial_subscriptions ?? []}
            kbartHoldings={snapshot.kbart_holdings ?? []}
            counterReports={snapshot.counter_usage_reports ?? []}
            settings={snapshot.library_settings}
            incidents={snapshot.patron_incidents ?? []}
            handovers={snapshot.shift_handovers ?? []}
            routingLists={snapshot.serial_routing_lists ?? []}
            bulkProfiles={snapshot.bulk_edit_profiles ?? []}
            preservationTrains={snapshot.preservation_trains ?? []}
            onFulfillBatchHold={async (reservationId) => (onFulfillBatchHold ? onFulfillBatchHold(reservationId) : 0)}
            onPseudonymizeLoans={async () => (onPseudonymizeLoans ? onPseudonymizeLoans() : 0)}
            onRecordIncident={async (input) => {
              if (onRecordIncident) await onRecordIncident(input);
            }}
            onSaveHandover={async (input) => {
              if (onSaveHandover) await onSaveHandover(input);
            }}
            onAdvanceTrain={async (id) => {
              if (onAdvanceTrain) await onAdvanceTrain(id);
            }}
            onSaveBulkProfile={async (input) => {
              if (onSaveBulkProfile) await onSaveBulkProfile(input);
            }}
            onAdvanceRouting={async (id) => {
              if (onAdvanceRouting) await onAdvanceRouting(id);
            }}
            onUpdateSettings={async (patch) => {
              if (onUpdateSettings) await onUpdateSettings(patch);
            }}
          />
        </Suspense>
      )}

      {subTab === 'phase12' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-stone-500">Loading Phase 12 Governance Lab…</div>}>
          <Phase12GovernanceLab
            books={snapshot.books}
            copies={snapshot.copies}
            members={snapshot.members}
            loans={snapshot.loans}
            eventRsvps={snapshot.event_rsvps ?? []}
            treatments={snapshot.conservation_treatments ?? []}
            settings={snapshot.library_settings}
            conspectus={snapshot.collection_conspectus ?? []}
            riskEntries={snapshot.risk_register_entries ?? []}
            emailReceipts={snapshot.circulation_email_receipts ?? []}
            onSaveConspectus={async (input) => {
              if (onSaveConspectus) await onSaveConspectus(input);
            }}
            onSaveRiskEntry={async (input) => {
              if (onSaveRiskEntry) await onSaveRiskEntry(input);
            }}
            onResolveRisk={async (id, status) => {
              if (onResolveRisk) await onResolveRisk(id, status);
            }}
            onConsumeDpBudget={async (epsilon) => {
              if (onConsumeDpBudget) await onConsumeDpBudget(epsilon);
            }}
            onSendEmailReceipt={async (input) => {
              if (onSendEmailReceipt) await onSendEmailReceipt(input);
            }}
            onUpdateSettings={async (patch) => {
              if (onUpdateSettings) await onUpdateSettings(patch);
            }}
          />
        </Suspense>
      )}

      {subTab === 'phase13' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-stone-500">Loading Phase 13 Operations Lab…</div>}>
          <Phase13OperationsLab
            books={snapshot.books}
            loans={snapshot.loans}
            ermLicenses={snapshot.erm_licenses ?? []}
            counterReports={snapshot.counter_usage_reports ?? []}
            repositoryItems={snapshot.repository_items ?? []}
            illRequests={snapshot.ill_requests ?? []}
            settings={snapshot.library_settings}
            armRecords={snapshot.accessibility_remediation_records ?? []}
            ebaAllocations={snapshot.eba_selection_allocations ?? []}
            onSaveArmRecord={async (input) => {
              if (onSaveArmRecord) await onSaveArmRecord(input);
            }}
            onSaveEbaAllocation={async (input) => {
              if (onSaveEbaAllocation) await onSaveEbaAllocation(input);
            }}
            onSelectEbaPermanent={async (id) => {
              if (onSelectEbaPermanent) await onSelectEbaPermanent(id);
            }}
          />
        </Suspense>
      )}

      {subTab === 'desk' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Direct Checkout */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900">
                  Direct Desk Checkout (<code className="font-mono text-xs">checkout_copy</code>)
                </h2>
                <button
                  type="button"
                  onClick={() => setScannerTarget('checkout-copy')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Scan Copy
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAction(async () => {
                    await onCheckout({
                      copyId: checkoutCopyId,
                      memberId: checkoutMemberId,
                    });
                    setCheckoutCopyId('');
                  }, 'Copy checked out atomically.');
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label htmlFor="co-copy" className="block text-xs font-medium text-stone-700">
                    Copy to Issue (Available / Reserved)
                  </label>
                  <select
                    id="co-copy"
                    required
                    value={checkoutCopyId}
                    onChange={(e) => setCheckoutCopyId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select copy...</option>
                    {issuableCopies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.copy_code} · {bookMap.get(c.book_id)?.title ?? c.book_id} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="co-member" className="block text-xs font-medium text-stone-700">
                      Patron Member
                    </label>
                    <button
                      type="button"
                      onClick={() => setScannerTarget('checkout-member')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline"
                    >
                      <QrCode className="h-3 w-3" aria-hidden="true" />
                      Scan Card QR
                    </button>
                  </div>
                  <select
                    id="co-member"
                    required
                    value={checkoutMemberId}
                    onChange={(e) => setCheckoutMemberId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select member...</option>
                    {snapshot.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.member_code} · {m.full_name} ({m.status})
                      </option>
                    ))}
                  </select>
                </div>

                {checkoutEligibility && !checkoutEligibility.eligible && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">
                    {checkoutEligibility.reasons.join(' ')}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    !checkoutCopyId ||
                    !checkoutMemberId ||
                    Boolean(checkoutEligibility && !checkoutEligibility.eligible)
                  }
                  className="w-full rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Issue Copy
                </button>
              </form>
            </section>

            {/* Direct Return */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900">
                  Return Copy (<code className="font-mono text-xs">return_copy</code>)
                </h2>
                <button
                  type="button"
                  onClick={() => setScannerTarget('return')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Scan Barcode
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAction(async () => {
                    const res = await onReturn(returnCopyId);
                    setReturnCopyId('');
                    if (res.assignedHoldMemberId) {
                      const holder = memberMap.get(res.assignedHoldMemberId);
                      setBanner({
                        tone: 'ok',
                        text: `Copy returned & automatically held for queued patron ${holder?.full_name ?? res.assignedHoldMemberId}!`,
                      });
                    }
                  }, 'Copy returned to inventory.');
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label htmlFor="ret-copy" className="block text-xs font-medium text-stone-700">
                    Checked-Out Copy
                  </label>
                  <select
                    id="ret-copy"
                    required
                    value={returnCopyId}
                    onChange={(e) => setReturnCopyId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select checked-out copy...</option>
                    {checkedOutCopies.map((c) => {
                      const activeLoan = snapshot.loans.find(
                        (l) =>
                          l.copy_id === c.id &&
                          (l.status === 'Active' || l.status === 'Overdue')
                      );
                      const borrower = activeLoan?.member_id
                        ? memberMap.get(activeLoan.member_id)
                        : undefined;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.copy_code} · {bookMap.get(c.book_id)?.title ?? ''} —{' '}
                          {borrower?.full_name ?? ''} ({activeLoan?.status ?? 'CheckedOut'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <p className="text-xs text-stone-600">
                  Returning a copy automatically assigns it to the next FIFO waitlist patron (48h hold window) or marks it Available.
                </p>

                <button
                  type="submit"
                  disabled={busy || !returnCopyId}
                  className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Process Return
                </button>
              </form>
            </section>
          </div>

          {/* Pending Borrow Requests Queue */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">
              Patron Borrow Requests Queue ({pendingRequests.length})
            </h2>
            {pendingRequests.length === 0 ? (
              <p className="mt-2 text-sm text-stone-600">
                All patron borrow requests have been processed.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                  <thead className="bg-stone-50 font-semibold text-stone-700">
                    <tr>
                      <th className="px-3 py-2">Patron</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Note</th>
                      <th className="px-3 py-2">Requested</th>
                      <th className="px-3 py-2 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {pendingRequests.map((req) => {
                      const patron = req.member_id ? memberMap.get(req.member_id) : undefined;
                      const book = bookMap.get(req.book_id);
                      return (
                        <tr key={req.id}>
                          <td className="px-3 py-2.5 font-medium text-stone-900">
                            {patron?.full_name ?? req.member_id ?? 'Anonymized'}{' '}
                            <span className="font-mono text-stone-500">
                              ({patron?.member_code})
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-stone-800">
                            {book?.title ?? req.book_id}
                          </td>
                          <td className="px-3 py-2.5 text-stone-600">
                            {req.request_notes || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-stone-600">
                            {req.created_at?.slice(0, 10)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () => onApproveRequest(req.id),
                                    `Approved borrow request for ${patron?.full_name}.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleAction(
                                    () =>
                                      onRejectRequest(
                                        req.id,
                                        'Declined by librarian desk.'
                                      ),
                                    'Request declined.'
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Decline
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Phase 9: Curbside / Smart Locker Staging, Recalls & Koha Bug 9762 Circulation Overrides */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-base font-semibold text-stone-900">
                Smart Locker / Curbside Staging &amp; Priority Recalls
              </h2>
              <div className="space-y-2 text-xs">
                {snapshot.reservations
                  .filter((r) => r.status === 'ReadyForPickup')
                  .slice(0, 4)
                  .map((res) => (
                    <div key={res.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                      <span>
                        <strong>{bookMap.get(res.book_id)?.title ?? res.book_id}</strong> ·{' '}
                        <span className="font-mono">{res.fulfillment_mode ?? 'Desk'}</span>
                        {res.pickup_pin ? ` (PIN ${res.pickup_pin})` : ''}
                        {res.curbside_arrived_at ? ' · Patron Parked!' : ''}
                      </span>
                      {onStageHoldFulfillment && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                async () => {
                                  await onStageHoldFulfillment(res.id, 'SmartLocker', 'LKR-A04');
                                },
                                'Staged hold into Smart Locker LKR-A04!'
                              )
                            }
                            className="rounded bg-emerald-800 px-2 py-0.5 font-semibold text-white"
                          >
                            Locker PIN
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                async () => {
                                  await onStageHoldFulfillment(res.id, 'Curbside', undefined, 'Bay #1');
                                },
                                'Staged hold for Curbside Bay #1.'
                              )
                            }
                            className="rounded border border-sky-300 bg-sky-50 px-2 py-0.5 font-semibold text-sky-900"
                          >
                            Curbside
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                {snapshot.loans
                  .filter((l) => l.status === 'Active' || l.status === 'Overdue')
                  .slice(0, 3)
                  .map((loan) => (
                    <div key={loan.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                      <span className="truncate">
                        {bookMap.get(loan.book_id)?.title ?? loan.book_id} · Due {loan.due_date}
                      </span>
                      {onIssueItemRecall && !loan.recalled_at ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              async () => {
                                await onIssueItemRecall(loan.id, 'Desk high-demand priority recall');
                              },
                              'Issued item recall & updated shortened due date.'
                            )
                          }
                          className="shrink-0 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 font-semibold text-rose-900"
                        >
                          Recall Loan
                        </button>
                      ) : loan.recalled_at ? (
                        <StatusBadge tone="rose">Recalled</StatusBadge>
                      ) : null}
                      {onUpdateLoanClaimStatus && (!loan.claim_status || loan.claim_status === 'None') && (
                        <button
                          type="button"
                          onClick={() => {
                            const billing = evaluateLostReplacementBilling(
                              loan.due_date,
                              bookMap.get(loan.book_id)?.replacement_cost
                            );
                            handleAction(
                              async () => {
                                await onUpdateLoanClaimStatus(loan.id, 'AgedToLost', billing.totalCharge);
                              },
                              `Billed Aged-to-Lost replacement (${snapshot.library_settings.currency} ${billing.totalCharge}).`
                            );
                          }}
                          className="shrink-0 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-950"
                        >
                          Age to Lost
                        </button>
                      )}
                      {onUpdateLoanClaimStatus &&
                        (loan.claim_status === 'ClaimsReturned' ||
                          loan.claim_status === 'DeclaredLost' ||
                          loan.claim_status === 'AgedToLost') && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                async () => {
                                  await onUpdateLoanClaimStatus(loan.id, 'FoundInLibrary');
                                },
                                'Resolved claim as Found in Library; copy marked Available.'
                              )
                            }
                            className="shrink-0 rounded bg-emerald-800 px-2 py-0.5 text-[10px] font-semibold text-white"
                          >
                            Found in Library
                          </button>
                        )}
                    </div>
                  ))}
                {onMoveHoldTarget && snapshot.reservations.some((r) => r.status === 'Queued' || r.status === 'ReadyForPickup') && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-2.5 space-y-1.5">
                    <p className="font-semibold text-indigo-950">Koha 25.11 Move Hold to Alternate Title</p>
                    {snapshot.reservations
                      .filter((r) => r.status === 'Queued' || r.status === 'ReadyForPickup')
                      .slice(0, 2)
                      .map((res) => (
                        <div key={`mv-${res.id}`} className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium">{bookMap.get(res.book_id)?.title}</span>
                          <select
                            value={moveHoldTargetBookId || snapshot.books[0]?.id || ''}
                            onChange={(e) => setMoveHoldTargetBookId(e.target.value)}
                            className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-[10px]"
                          >
                            {snapshot.books.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.title}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(async () => {
                                await onMoveHoldTarget(res.id, moveHoldTargetBookId || snapshot.books[0]?.id || res.book_id);
                              }, 'Moved hold to selected edition/title.')
                            }
                            className="rounded bg-indigo-900 px-2 py-0.5 text-[10px] font-semibold text-white"
                          >
                            Move Hold
                          </button>
                        </div>
                      ))}
                  </div>
                )}
                {onUpdateArticleRequestStatus && (snapshot.article_requests ?? []).length > 0 && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-2.5 space-y-1">
                    <p className="font-semibold text-sky-950">
                      Chapter Scan Queue ({(snapshot.article_requests ?? []).filter((a) => a.status === 'Pending').length} pending)
                    </p>
                    {(snapshot.article_requests ?? []).slice(0, 2).map((ar) => (
                      <div key={ar.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate">{ar.member_name}: {ar.chapter_or_article} ({ar.page_range})</span>
                        {ar.status !== 'Ready' ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                async () => {
                                  await onUpdateArticleRequestStatus(ar.id, 'Ready');
                                },
                                'Marked chapter scan Ready with 7-day expiring link.'
                              )
                            }
                            className="rounded bg-sky-900 px-2 py-0.5 text-[10px] font-semibold text-white"
                          >
                            Mark Scan Ready
                          </button>
                        ) : (
                          <StatusBadge tone="emerald">Ready</StatusBadge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-base font-semibold text-stone-900">
                Circulation Restriction Overrides (Koha Bug 9762 · {(snapshot.circulation_overrides ?? []).length})
              </h2>
              {onRecordCirculationOverride && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!overrideReason.trim()) return;
                    handleAction(async () => {
                      await onRecordCirculationOverride({
                        memberId: overrideMemberId || null,
                        overrideCode,
                        reason: overrideReason,
                      });
                      setOverrideReason('');
                    }, 'Logged structured circulation restriction override!');
                  }}
                  className="space-y-2 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={overrideCode}
                      onChange={(e) =>
                        setOverrideCode(
                          e.target.value as import('../schemas/index.ts').CirculationOverride['override_code']
                        )
                      }
                      className="rounded-lg border border-stone-300 px-2 py-1.5"
                    >
                      <option value="FACULTY_COURTESY">FACULTY_COURTESY</option>
                      <option value="DEBT_WAIVER_PENDING">DEBT_WAIVER_PENDING</option>
                      <option value="COURSE_RESERVE_EXCEPTION">COURSE_RESERVE_EXCEPTION</option>
                      <option value="GUARDIAN_CONSENT">GUARDIAN_CONSENT</option>
                      <option value="MANUAL_DESK_DISCRETION">MANUAL_DESK_DISCRETION</option>
                    </select>
                    <select
                      value={overrideMemberId}
                      onChange={(e) => setOverrideMemberId(e.target.value)}
                      className="rounded-lg border border-stone-300 px-2 py-1.5"
                    >
                      {snapshot.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} ({m.member_code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      required
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Mandatory exception audit rationale (min 6 chars)..."
                      className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-white hover:bg-stone-800"
                    >
                      Log Override
                    </button>
                  </div>
                </form>
              )}
              {(snapshot.circulation_overrides ?? []).slice(0, 3).map((ov) => (
                <div key={ov.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px]">
                  <span className="font-mono font-bold text-amber-900">{ov.override_code}</span>
                  <span className="truncate text-stone-700">{ov.reason}</span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {subTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                {l('Catalog & Multi-Copy Inventory', 'कैटलॉग व बहु-प्रति संग्रह')} ({filteredBooks.length} / {snapshot.books.length} · {snapshot.copies.length} {l('copies', 'प्रतियाँ')})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Search title, author, ISBN, call #..."
                aria-label="Filter catalog inventory"
                className="w-60 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={showArchivedInventory}
                  onChange={(e) => setShowArchivedInventory(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-stone-300"
                />
                Show archived
              </label>
              {isAdmin && useSupabaseStorage && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleAction(async () => {
                      const sb = getSupabaseClient();
                      if (!sb) throw new Error('Supabase client unavailable.');
                      const { data, error } = await sb.functions.invoke('embed-book', {
                        body: { backfill_all: true },
                      });
                      if (error) throw new Error(error.message);
                      const count = (data as { backfilled?: number })?.backfilled ?? 0;
                      setBanner({
                        tone: 'ok',
                        text: `Synchronized 384-dim pgvector semantic index for ${count} catalog title(s).`,
                      });
                    }, '384-dim neural embeddings synchronized.')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-900 hover:bg-purple-100 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync Semantic AI Vectors
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowIntegrityAudit((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-950 hover:bg-indigo-100"
              >
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Integrity Audit
              </button>
              <button
                type="button"
                onClick={() => onOpenBookForm(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <BookPlus className="h-4 w-4" aria-hidden="true" />
                {t('addNewBook')}
              </button>
            </div>
          </div>

          {showIntegrityAudit && (() => {
            const audit = runCatalogIntegrityAudit(snapshot.books, snapshot.copies, snapshot.loans);
            const deletedBooks = snapshot.books.filter((b) => Boolean(b.deleted_at));
            return (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-indigo-950">
                    Koha 25.05 System Integrity Audit — Health Score: {audit.healthScore}/100 ({audit.findings.length} notice(s))
                  </p>
                  <StatusBadge tone={audit.healthScore >= 90 ? 'emerald' : 'amber'}>
                    {deletedBooks.length} in Soft-Delete Vault
                  </StatusBadge>
                </div>
                {audit.findings.slice(0, 4).map((f, idx) => (
                  <p key={`${f.code}-${idx}`} className="text-[11px] text-stone-700">
                    <strong>[{f.severity}] {f.code}:</strong> {f.message}
                  </p>
                ))}
                {deletedBooks.length > 0 && onRestoreDeletedBook && (
                  <div className="flex flex-wrap gap-2 border-t border-indigo-200 pt-2">
                    {deletedBooks.map((db) => (
                      <button
                        key={db.id}
                        type="button"
                        onClick={() =>
                          handleAction(async () => {
                            await onRestoreDeletedBook(db.id);
                          }, `Restored "${db.title}" from Recycle Vault!`)
                        }
                        className="rounded-lg bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Undelete: {db.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {queuedCopiesList.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-950">
                <Tag className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                <span>
                  {t('batchBarcodeQueue')}: {queuedCopiesList.length}{' '}
                  {queuedCopiesList.length === 1 ? 'copy' : 'copies'} queued
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBatchLabelsModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('printSelectedLabels')} ({queuedCopiesList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setQueuedCopyIds([])}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-medium text-stone-700 hover:bg-stone-50"
                >
                  {t('clearPrintQueue')}
                </button>
              </div>
              {onBatchUpdateCopies && (
                <div className="flex w-full flex-wrap items-center gap-2 border-t border-emerald-200 pt-2">
                  <span className="font-semibold text-emerald-950">Batch Edit Copies:</span>
                  <input
                    value={batchBranch}
                    onChange={(e) => setBatchBranch(e.target.value)}
                    placeholder="Branch"
                    className="w-36 rounded-lg border border-stone-300 bg-white px-2.5 py-1"
                  />
                  <input
                    value={batchShelf}
                    onChange={(e) => setBatchShelf(e.target.value)}
                    placeholder="New Shelf Location (optional)"
                    className="w-48 rounded-lg border border-stone-300 bg-white px-2.5 py-1"
                  />
                  <select
                    aria-label="Batch copy status"
                    value={batchStatus}
                    onChange={(e) => setBatchStatus(e.target.value as CopyStatus | '')}
                    className="rounded-lg border border-stone-300 bg-white px-2 py-1"
                  >
                    <option value="">Keep Status</option>
                    <option value="Available">Available</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Lost">Lost</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(async () => {
                        const updated = await onBatchUpdateCopies(queuedCopyIds, {
                          branch: batchBranch.trim() || undefined,
                          shelfLocation: batchShelf.trim() || undefined,
                          status: batchStatus || undefined,
                        });
                        setQueuedCopyIds([]);
                        void updated;
                      }, `Batch updated ${queuedCopyIds.length} physical copy record(s).`)
                    }
                    className="rounded-lg bg-stone-900 px-3 py-1 font-semibold text-white hover:bg-stone-800"
                  >
                    Apply Bulk Edit
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-4 py-3">Title & Authors</th>
                  <th className="px-4 py-3">Call # / ISBN</th>
                  <th className="px-4 py-3">Copies</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredBooks.map((book) => {
                  const bookCopies = snapshot.copies.filter((c) => c.book_id === book.id);
                  const avail = bookCopies.filter((c) => c.status === 'Available').length;
                  const expanded = selectedBookForCopies === book.id;

                  return (
                    <>
                      <tr key={book.id} className={book.is_archived ? 'bg-stone-50/70 opacity-75' : ''}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-stone-900">{book.title}</p>
                          <p className="text-stone-600">{book.authors.join(', ')}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-stone-700">
                          <div>{book.call_number}</div>
                          <div className="text-[11px] text-stone-500">{book.isbn_13 || '—'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={avail > 0 ? 'emerald' : 'amber'}>
                            {avail}/{bookCopies.length} available
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={book.is_archived ? 'rose' : 'slate'}>
                            {book.is_archived ? 'Archived' : 'Active'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedBookForCopies(expanded ? null : book.id)
                              }
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                            >
                              {expanded ? 'Hide Copies' : `Copies (${bookCopies.length})`}
                            </button>
                            {bookCopies.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setLabelBookTarget(book)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                                title="Print spine and barcode labels"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                                Labels
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenBookForm(book)}
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-800 hover:bg-stone-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(
                                  () =>
                                    onSaveBook({
                                      ...book,
                                      is_archived: !book.is_archived,
                                    }),
                                  book.is_archived ? 'Title restored.' : 'Title soft-archived.'
                                )
                              }
                              className="rounded-lg border border-stone-300 px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-50"
                            >
                              {book.is_archived ? 'Restore' : 'Archive'}
                            </button>
                            {onSoftDeleteBook && !book.deleted_at && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(async () => {
                                    await onSoftDeleteBook(book.id);
                                  }, `Moved "${book.title}" to Koha 26.05 Soft-Delete Vault.`)
                                }
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                              >
                                Soft Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr key={`${book.id}-copies`} className="bg-stone-50">
                          <td colSpan={5} className="p-4">
                            <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-700">
                                  Manage Copies for "{book.title}"
                                </h3>
                                {bookCopies.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setQueuedCopyIds((prev) => {
                                        const set = new Set(prev);
                                        for (const c of bookCopies) set.add(c.id);
                                        return Array.from(set);
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                                  >
                                    <Tag className="h-3 w-3" /> {t('addToPrintQueue')} ({bookCopies.length})
                                  </button>
                                )}
                              </div>
                              <div className="space-y-2">
                                {bookCopies.map((c) => {
                                  const queued = queuedCopyIds.includes(c.id);
                                  return (
                                    <div
                                      key={c.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2"
                                    >
                                      <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-mono font-semibold text-stone-900">
                                          {c.copy_code}
                                        </span>
                                        <span className="font-mono text-stone-600">{c.barcode}</span>
                                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-700">
                                          {c.branch ?? 'Main Granthalaya'}
                                        </span>
                                        <span className="text-stone-700">{c.shelf_location}</span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => toggleQueueCopy(c.id)}
                                          className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                                            queued
                                              ? 'border-emerald-700 bg-emerald-800 text-white'
                                              : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                                          }`}
                                        >
                                          {queued ? 'Queued' : '+ Label'}
                                        </button>
                                        <select
                                          aria-label={`Condition for ${c.copy_code}`}
                                          value={c.condition}
                                          onChange={(e) =>
                                            handleAction(
                                              () =>
                                                onSaveCopy({
                                                  ...c,
                                                  condition: e.target.value as CopyCondition,
                                                }),
                                              `Updated condition for ${c.copy_code}.`
                                            )
                                          }
                                          className="rounded border border-stone-300 px-2 py-1 text-xs"
                                        >
                                          {(['New', 'Good', 'Fair', 'Damaged'] as const).map(
                                            (cond) => (
                                              <option key={cond} value={cond}>
                                                {cond}
                                              </option>
                                            )
                                          )}
                                        </select>
                                        <select
                                          aria-label={`Status for ${c.copy_code}`}
                                          value={c.status}
                                          disabled={c.status === 'CheckedOut'}
                                          onChange={(e) =>
                                            handleAction(
                                              () =>
                                                onSaveCopy({
                                                  ...c,
                                                  status: e.target.value as CopyStatus,
                                                }),
                                              `Updated status for ${c.copy_code}.`
                                            )
                                          }
                                          className="rounded border border-stone-300 px-2 py-1 text-xs disabled:bg-stone-100"
                                        >
                                          {(
                                            [
                                              'Available',
                                              'CheckedOut',
                                              'Reserved',
                                              'Lost',
                                              'Maintenance',
                                            ] as const
                                          ).map((st) => (
                                            <option key={st} value={st}>
                                              {st}
                                            </option>
                                          ))}
                                        </select>
                                        <StatusBadge tone={copyStatusTone(c.status)}>
                                          {c.status}
                                        </StatusBadge>
                                        {c.status !== 'CheckedOut' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleAction(
                                                () => onDeleteCopy(c.id),
                                                `Removed ${c.copy_code}.`
                                              )
                                            }
                                            aria-label={`Delete ${c.copy_code}`}
                                            className="rounded p-1 text-rose-700 hover:bg-rose-50"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const nextNum = snapshot.copies.length + 1001;
                                  const code = newCopyCode.trim() || `COPY-${nextNum}`;
                                  const bar =
                                    newBarcode.trim() ||
                                    `${book.isbn_13 || '999000'}-${String(bookCopies.length + 1).padStart(2, '0')}`;
                                  handleAction(async () => {
                                    await onSaveCopy({
                                      copy_code: code,
                                      book_id: book.id,
                                      barcode: bar,
                                      shelf_location: newShelf.trim(),
                                      branch: newBranch,
                                      condition: newCondition,
                                      status: 'Available',
                                      acquired_at: new Date().toISOString().slice(0, 10),
                                      notes: '',
                                    });
                                    setNewCopyCode('');
                                    setNewBarcode('');
                                  }, `Added copy ${code}.`);
                                }}
                                className="grid grid-cols-1 gap-2 border-t border-stone-200 pt-3 sm:grid-cols-6"
                              >
                                <input
                                  placeholder="Copy code (auto)"
                                  value={newCopyCode}
                                  onChange={(e) => setNewCopyCode(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                                />
                                <input
                                  placeholder="Barcode (auto)"
                                  value={newBarcode}
                                  onChange={(e) => setNewBarcode(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                                />
                                <select
                                  aria-label="Copy branch"
                                  value={newBranch}
                                  onChange={(e) => setNewBranch(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                                >
                                  <option value="Main Granthalaya">Main Granthalaya</option>
                                  <option value="STEM Annex">STEM Annex</option>
                                  <option value="Digital Commons">Digital Commons</option>
                                </select>
                                <input
                                  placeholder="Shelf location"
                                  required
                                  value={newShelf}
                                  onChange={(e) => setNewShelf(e.target.value)}
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                                />
                                <select
                                  value={newCondition}
                                  onChange={(e) =>
                                    setNewCondition(e.target.value as CopyCondition)
                                  }
                                  className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                                >
                                  <option value="New">New</option>
                                  <option value="Good">Good</option>
                                  <option value="Fair">Fair</option>
                                  <option value="Damaged">Damaged</option>
                                </select>
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Add Copy
                                </button>
                              </form>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'claims' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Damage Claim & Copy Condition Audit Form (F5) */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <FileWarning className="h-4 w-4 text-rose-700" aria-hidden="true" />
                <h2 className="text-base font-semibold text-stone-900">
                  {t('recordDamageClaim')}
                </h2>
              </div>
              <p className="mt-1 text-xs text-stone-600">
                {l(
                  'Log physical inspection photos and assess optional repair/replacement charges directly to the patron ledger.',
                  'पुस्तक निरीक्षण फोटो अपलोड करें व क्षति शुल्क पाठक खाते में दर्ज करें।'
                )}
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!onRecordCopyDamageClaim || !claimCopyId) return;
                  handleAction(async () => {
                    await onRecordCopyDamageClaim({
                      copyId: claimCopyId,
                      loanId: claimLoanId || null,
                      eventType: claimEventType,
                      condition: claimCondition,
                      severity: claimSeverity,
                      damageFee: Number(claimFee) || 0,
                      photoUrl: claimPhotoUrl,
                      notes: claimNotes,
                    });
                    setClaimCopyId('');
                    setClaimLoanId('');
                    setClaimPhotoUrl('');
                    setClaimPhotoStat(null);
                    setClaimNotes('');
                  }, l('Copy condition event recorded.', 'पुस्तक स्थिति लॉग सहेजा गया।'));
                }}
                className="mt-4 space-y-3 text-xs"
              >
                <div>
                  <label htmlFor="claim-copy" className="block font-medium text-stone-700">
                    {l('Library Copy', 'पुस्तक प्रति')}
                  </label>
                  <select
                    id="claim-copy"
                    required
                    value={claimCopyId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setClaimCopyId(nextId);
                      const matchedLoan = snapshot.loans.find(
                        (ln) =>
                          ln.copy_id === nextId &&
                          (ln.status === 'Active' || ln.status === 'Overdue' || ln.status === 'Returned')
                      );
                      setClaimLoanId(matchedLoan?.id ?? '');
                    }}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
                  >
                    <option value="">Select copy...</option>
                    {snapshot.copies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.copy_code} · {bookMap.get(c.book_id)?.title ?? c.book_id} ({c.condition})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="claim-event" className="block font-medium text-stone-700">
                      Event Type
                    </label>
                    <select
                      id="claim-event"
                      value={claimEventType}
                      onChange={(e) => setClaimEventType(e.target.value as CopyConditionEventType)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                    >
                      <option value="DamageClaim">DamageClaim</option>
                      <option value="ConditionAudit">ConditionAudit</option>
                      <option value="RepairCompleted">RepairCompleted</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="claim-severity" className="block font-medium text-stone-700">
                      Severity
                    </label>
                    <select
                      id="claim-severity"
                      value={claimSeverity}
                      onChange={(e) => setClaimSeverity(e.target.value as ConditionSeverity)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                    >
                      <option value="Minor">Minor</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Major">Major</option>
                      <option value="Lost">Lost</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="claim-condition" className="block font-medium text-stone-700">
                      Updated Copy Condition
                    </label>
                    <select
                      id="claim-condition"
                      value={claimCondition}
                      onChange={(e) => setClaimCondition(e.target.value as CopyCondition)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                    >
                      <option value="New">New</option>
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                      <option value="Damaged">Damaged</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="claim-fee" className="block font-medium text-stone-700">
                      Damage Fee ({snapshot.library_settings.currency})
                    </label>
                    <input
                      id="claim-fee"
                      type="number"
                      min={0}
                      step="1"
                      value={claimFee}
                      onChange={(e) => setClaimFee(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 font-semibold text-stone-700 hover:bg-stone-100">
                    <Camera className="h-3.5 w-3.5 text-emerald-800" />
                    Attach Condition Photo (WebP ≤ 150 KB)
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setClaimPhotoStat('Uploading condition photo...');
                        try {
                          const res = await uploadCopyConditionPhoto(
                            file,
                            claimCopyId || 'audit',
                            useSupabaseStorage
                          );
                          setClaimPhotoUrl(res.url);
                          setClaimPhotoStat(
                            `Uploaded (${(res.compressedBytes / 1024).toFixed(1)} KB)`
                          );
                        } catch (err) {
                          setClaimPhotoStat(
                            err instanceof Error ? err.message : 'Photo upload failed.'
                          );
                        }
                      }}
                    />
                  </label>
                  {claimPhotoStat && (
                    <span className="ml-2 text-[11px] text-emerald-800">{claimPhotoStat}</span>
                  )}
                </div>

                <textarea
                  rows={2}
                  required
                  value={claimNotes}
                  onChange={(e) => setClaimNotes(e.target.value)}
                  placeholder="Describe binding wear, water damage, missing pages, or repair summary..."
                  className="w-full rounded-lg border border-stone-300 p-2.5"
                />

                <button
                  type="submit"
                  disabled={busy || !claimCopyId || !onRecordCopyDamageClaim}
                  className="w-full rounded-xl bg-rose-800 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {t('recordDamageClaim')}
                </button>
              </form>
            </section>

            {/* Space Maintenance Blackout Slot (F7) */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <h2 className="text-base font-semibold text-stone-900">
                  {t('maintenanceBlackoutHeading')}
                </h2>
              </div>
              <p className="mt-1 text-xs text-stone-600">
                {l(
                  'Block a reading room or study pod slot for repairs or deep cleaning so patrons cannot reserve it.',
                  'मरम्मत या सफाई हेतु अध्ययन कक्ष स्लॉट अवरुद्ध करें।'
                )}
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!onBlockSpaceMaintenance || !maintSpaceId) return;
                  handleAction(async () => {
                    await onBlockSpaceMaintenance({
                      spaceId: maintSpaceId,
                      bookingDate: maintDate,
                      slot: maintSlot,
                      reason: maintReason,
                    });
                  }, l('Maintenance blackout slot scheduled.', 'रखरखाव स्लॉट दर्ज किया गया।'));
                }}
                className="mt-4 space-y-3 text-xs"
              >
                <div>
                  <label htmlFor="maint-space" className="block font-medium text-stone-700">
                    Study Space / Reading Room
                  </label>
                  <select
                    id="maint-space"
                    required
                    value={maintSpaceId}
                    onChange={(e) => setMaintSpaceId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
                  >
                    {snapshot.study_spaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.space_code} · {sp.name} ({sp.branch ?? 'Main Granthalaya'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="maint-date" className="block font-medium text-stone-700">
                      Date
                    </label>
                    <input
                      id="maint-date"
                      type="date"
                      required
                      value={maintDate}
                      onChange={(e) => setMaintDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label htmlFor="maint-slot" className="block font-medium text-stone-700">
                      Slot
                    </label>
                    <select
                      id="maint-slot"
                      value={maintSlot}
                      onChange={(e) => setMaintSlot(e.target.value as StudySlot)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                    >
                      <option value="Morning">Morning (08:00–12:00)</option>
                      <option value="Afternoon">Afternoon (12:00–17:00)</option>
                      <option value="Evening">Evening (17:00–21:00)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="maint-reason" className="block font-medium text-stone-700">
                    Reason / Work Order Note
                  </label>
                  <input
                    id="maint-reason"
                    required
                    value={maintReason}
                    onChange={(e) => setMaintReason(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy || !maintSpaceId || !onBlockSpaceMaintenance}
                  className="w-full rounded-xl bg-amber-800 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  Block Maintenance Slot
                </button>
              </form>

              {(snapshot.space_bookings ?? []).some((b) => b.status === 'Maintenance') && (
                <div className="mt-4 border-t border-stone-100 pt-3">
                  <p className="text-xs font-semibold text-stone-700">Active Maintenance Blackouts</p>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {snapshot.space_bookings
                      .filter((b) => b.status === 'Maintenance')
                      .slice(0, 6)
                      .map((b) => {
                        const sp = snapshot.study_spaces.find((s) => s.id === b.space_id);
                        return (
                          <li
                            key={b.id}
                            className="flex items-center justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-950"
                          >
                            <span>
                              {sp?.space_code ?? b.space_id} · {b.booking_date} ({b.slot})
                            </span>
                            <span className="truncate text-[11px] text-amber-800">{b.purpose}</span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* Condition Audit Log History */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-stone-900">
              Inspection &amp; Condition History ({snapshot.copy_condition_logs?.length ?? 0})
            </h3>
            {!snapshot.copy_condition_logs || snapshot.copy_condition_logs.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">No condition inspections or claims logged yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-stone-100">
                {snapshot.copy_condition_logs.slice(0, 20).map((log) => {
                  const cp = copyMap.get(log.copy_id);
                  const bk = cp ? bookMap.get(cp.book_id) : undefined;
                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        {log.photo_url && (
                          <img
                            src={log.photo_url}
                            alt={`Condition proof for ${cp?.copy_code ?? 'copy'}`}
                            className="h-12 w-12 rounded-lg border border-stone-200 object-cover"
                          />
                        )}
                        <div>
                          <p className="font-semibold text-stone-900">
                            {cp?.copy_code ?? log.copy_id} · {bk?.title ?? 'Catalog Copy'}
                          </p>
                          <p className="text-stone-600">
                            {log.event_type} · Severity: <strong>{log.severity}</strong> · Condition →{' '}
                            <strong>{log.condition}</strong>
                            {log.damage_fee > 0
                              ? ` · Fee: ${snapshot.library_settings.currency} ${log.damage_fee}`
                              : ''}
                          </p>
                          {log.notes && <p className="text-stone-500">{log.notes}</p>}
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-stone-500">
                        {log.created_at.slice(0, 10)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'suggestions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900">
              Patron Book Requests &amp; Acquisitions ({sortedSuggestions.length})
            </h2>
          </div>

          {sortedSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
              No patron book suggestions submitted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedSuggestions.map((sug) => {
                const voteCount = snapshot.suggestion_upvotes.filter(
                  (u) => u.suggestion_id === sug.id
                ).length;
                const staffNote = suggestionNotes[sug.id] ?? sug.staff_notes ?? '';

                return (
                  <div
                    key={sug.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-stone-900">{sug.title}</span>
                          <StatusBadge
                            tone={
                              sug.status === 'Added' || sug.status === 'Approved'
                                ? 'emerald'
                                : sug.status === 'Rejected'
                                  ? 'rose'
                                  : 'amber'
                            }
                          >
                            {sug.status}
                          </StatusBadge>
                          <StatusBadge tone="slate">{voteCount} upvotes</StatusBadge>
                        </div>
                        <p className="mt-1 text-xs text-stone-600">
                          Author: {sug.authors || '—'} · ISBN: {sug.isbn || '—'} · Suggested by{' '}
                          {sug.requester_name}
                        </p>
                        {sug.notes && (
                          <p className="mt-1 text-xs text-stone-700">{sug.notes}</p>
                        )}
                      </div>

                      {onCatalogSuggestion && sug.status !== 'Added' && (
                        <button
                          type="button"
                          onClick={() => onCatalogSuggestion(sug)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Catalog This Book
                        </button>
                      )}
                    </div>

                    {onUpdateSuggestion && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                        <input
                          type="text"
                          value={staffNote}
                          onChange={(e) =>
                            setSuggestionNotes((prev) => ({ ...prev, [sug.id]: e.target.value }))
                          }
                          placeholder="Staff acquisition note..."
                          aria-label={`Staff note for ${sug.title}`}
                          className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                        />
                        {(['Approved', 'Ordered', 'Added', 'Rejected'] as const).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAction(
                                () => onUpdateSuggestion(sug.id, nextSt, staffNote),
                                `Marked "${sug.title}" as ${nextSt}.`
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                              nextSt === 'Rejected'
                                ? 'border-rose-200 text-rose-800 hover:bg-rose-50'
                                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                            }`}
                          >
                            {nextSt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'donations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                Patron Book Donations ({(snapshot.book_donations ?? []).length})
              </h2>
              <p className="text-xs text-stone-600">
                Inspect pledged books, update intake notes, or click &ldquo;Accept &amp; Catalog&rdquo; to prefill the catalog form.
              </p>
            </div>
          </div>

          {(snapshot.book_donations ?? []).length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
              No patron donations pending triage.
            </div>
          ) : (
            <div className="space-y-3">
              {(snapshot.book_donations ?? []).map((don) => {
                const noteVal = donationNotes[don.id] ?? don.staff_notes ?? '';
                return (
                  <div
                    key={don.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-stone-900">{don.title}</h3>
                          <StatusBadge
                            tone={
                              don.status === 'AddedToCatalog'
                                ? 'emerald'
                                : don.status === 'Accepted'
                                  ? 'sky'
                                  : don.status === 'Declined'
                                    ? 'rose'
                                    : 'amber'
                            }
                          >
                            {don.status}
                          </StatusBadge>
                        </div>
                        <p className="mt-0.5 text-xs text-stone-600">
                          {don.authors || 'Unknown Author'} · Condition: {don.copy_condition} · Donor: {don.donor_name}
                          {don.isbn ? ` · ISBN ${don.isbn}` : ''}
                          {don.dropoff_date ? ` · Drop-off ${don.dropoff_date}` : ''}
                        </p>
                        {don.condition_notes && (
                          <p className="mt-1 text-xs text-stone-700">&ldquo;{don.condition_notes}&rdquo;</p>
                        )}
                      </div>

                      {onCatalogDonation && don.status !== 'AddedToCatalog' && (
                        <button
                          type="button"
                          onClick={() => onCatalogDonation(don)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Accept &amp; Catalog
                        </button>
                      )}
                    </div>

                    {onUpdateDonationStatus && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setDonationNotes((prev) => ({ ...prev, [don.id]: e.target.value }))
                          }
                          placeholder="Librarian inspection / condition note..."
                          className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                        />
                        {(['Accepted', 'Declined'] as const).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAction(
                                () => onUpdateDonationStatus(don.id, nextSt, noteVal),
                                `Donation "${don.title}" marked ${nextSt}.`
                              )
                            }
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              nextSt === 'Declined'
                                ? 'border-rose-200 text-rose-800 hover:bg-rose-50'
                                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                            }`}
                          >
                            Mark {nextSt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'stocktake' &&
        (() => {
          const wingOptions = [
            'All Floors',
            ...Array.from(
              new Set(
                snapshot.copies.map((c) => c.shelf_location.split('·').slice(0, 2).join('·').trim())
              )
            ).filter(Boolean),
          ];
          const expectedCopies = snapshot.copies.filter(
            (c) =>
              c.status !== 'CheckedOut' &&
              (stocktakeWing === 'All Floors' || c.shelf_location.startsWith(stocktakeWing))
          );
          const expectedMap = new Map(expectedCopies.map((c) => [c.barcode, c]));
          const allCopiesMap = new Map(snapshot.copies.map((c) => [c.barcode, c]));
          const scannedSet = new Set(scannedBarcodes);
          const verifiedBarcodes = scannedBarcodes.filter((b) => expectedMap.has(b));
          const misplacedBarcodes = scannedBarcodes.filter((b) => {
            const copy = allCopiesMap.get(b);
            return !expectedMap.has(b) && (copy ? !copy.shelf_location.startsWith(stocktakeWing) : true);
          });
          const missingCopies = expectedCopies.filter((c) => !scannedSet.has(c.barcode));
          const missingBarcodes = missingCopies.map((c) => c.barcode);

          const exportDiscrepancyCsv = () => {
            const lines = ['Type,Barcode,CopyCode,Title,ExpectedShelf'];
            for (const c of missingCopies) {
              const tTitle = bookMap.get(c.book_id)?.title ?? '';
              lines.push(`Missing,${c.barcode},${c.copy_code},"${tTitle.replace(/"/g, '""')}","${c.shelf_location}"`);
            }
            for (const b of misplacedBarcodes) {
              const c = allCopiesMap.get(b);
              const tTitle = c ? (bookMap.get(c.book_id)?.title ?? '') : 'Unknown';
              lines.push(`Misplaced/Unknown,${b},${c?.copy_code ?? ''},"${tTitle.replace(/"/g, '""')}","${c?.shelf_location ?? 'Not in catalog'}"`);
            }
            triggerFileDownload(
              `stocktake-${stocktakeWing.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`,
              lines.join('\n'),
              'text/csv'
            );
          };

          return (
            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-stone-900">{t('stocktakeHeading')}</h2>
                    <p className="text-xs text-stone-600">
                      Rapid shelf-sweep barcode scanning by floor/wing to spot missing, unreturned, or mis-shelved copies.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter wing for stocktake"
                      value={stocktakeWing}
                      onChange={(e) => setStocktakeWing(e.target.value)}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      {wingOptions.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setScannerTarget('stocktake')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Scan Shelf Barcode
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    recordStocktakeBarcode(stocktakeInput);
                    setStocktakeInput('');
                  }}
                  className="mt-4 flex flex-wrap gap-2"
                >
                  <input
                    value={stocktakeInput}
                    onChange={(e) => setStocktakeInput(e.target.value)}
                    placeholder="Scan or type copy barcode / COPY-1001 and press Enter..."
                    className="min-w-64 flex-1 rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Record Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => setScannedBarcodes([])}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Reset Sweep
                  </button>
                </form>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                    <p className="text-stone-500">Expected On Shelf</p>
                    <p className="mt-1 text-xl font-bold text-stone-900">{expectedCopies.length}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                    <p className="text-emerald-800">Verified Scanned</p>
                    <p className="mt-1 text-xl font-bold text-emerald-900">{verifiedBarcodes.length}</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
                    <p className="text-amber-800">Missing / Unscanned</p>
                    <p className="mt-1 text-xl font-bold text-amber-900">{missingBarcodes.length}</p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs">
                    <p className="text-rose-800">Misplaced / Unknown</p>
                    <p className="mt-1 text-xl font-bold text-rose-900">{misplacedBarcodes.length}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
                  <input
                    value={stocktakeAuditNotes}
                    onChange={(e) => setStocktakeAuditNotes(e.target.value)}
                    placeholder="Optional audit remarks (e.g. Q4 Wing Check)"
                    className="min-w-48 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                  {onSaveStocktakeAudit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleAction(
                          () =>
                            onSaveStocktakeAudit({
                              wingFilter: stocktakeWing,
                              totalExpected: expectedCopies.length,
                              scannedBarcodes,
                              missingBarcodes,
                              misplacedBarcodes,
                              notes: stocktakeAuditNotes,
                            }),
                          `Stocktake audit saved (${verifiedBarcodes.length}/${expectedCopies.length} verified).`
                        )
                      }
                      className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Save Audit Report
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={exportDiscrepancyCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export Discrepancy CSV
                  </button>
                </div>

                {missingCopies.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Unscanned / Missing Copies Preview
                    </p>
                    <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-stone-200 divide-y divide-stone-100 text-xs">
                      {missingCopies.map((mc) => (
                        <div key={mc.id} className="flex items-center justify-between px-3 py-2">
                          <span className="font-mono font-semibold text-stone-800">
                            {mc.barcode} ({mc.copy_code})
                          </span>
                          <span className="text-stone-600">
                            {bookMap.get(mc.book_id)?.title} · {mc.shelf_location}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {(snapshot.stocktake_audits ?? []).length > 0 && (
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-stone-900">Recent Audit Reports</h3>
                  <div className="mt-3 divide-y divide-stone-100 text-xs">
                    {(snapshot.stocktake_audits ?? []).map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div>
                          <p className="font-semibold text-stone-900">
                            {a.wing_filter} · Conducted by {a.conductor_name}
                          </p>
                          <p className="text-stone-500">
                            {a.created_at.slice(0, 16).replace('T', ' ')}
                            {a.notes ? ` · ${a.notes}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 font-mono">
                          <StatusBadge tone="emerald">{a.scanned_count} scanned</StatusBadge>
                          <StatusBadge tone="amber">{a.missing_count} missing</StatusBadge>
                          <StatusBadge tone="rose">{a.misplaced_count} misplaced</StatusBadge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {subTab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-stone-900">
              Member Directory ({filteredMembers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {onBatchUpdateMemberStatus && selectedMemberIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs">
                  <span className="font-semibold text-amber-950">
                    {selectedMemberIds.length} selected:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(async () => {
                        const count = await onBatchUpdateMemberStatus(selectedMemberIds, 'Active');
                        setSelectedMemberIds([]);
                        void count;
                      }, `Batch reactivated ${selectedMemberIds.length} member(s).`)
                    }
                    className="rounded-md bg-emerald-800 px-2 py-0.5 font-semibold text-white"
                  >
                    Batch Activate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(async () => {
                        await onBatchUpdateMemberStatus(selectedMemberIds, 'Suspended');
                        setSelectedMemberIds([]);
                      }, `Batch suspended ${selectedMemberIds.length} member(s).`)
                    }
                    className="rounded-md bg-rose-700 px-2 py-0.5 font-semibold text-white"
                  >
                    Batch Suspend
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMemberIds([])}
                    className="text-stone-600 underline"
                  >
                    Clear
                  </button>
                </div>
              )}
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Filter members by name, code, or email..."
                className="w-72 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
              <thead className="bg-stone-50 font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all filtered members"
                      checked={
                        filteredMembers.length > 0 &&
                        filteredMembers.every((fm) => selectedMemberIds.includes(fm.id))
                      }
                      onChange={(e) =>
                        setSelectedMemberIds(
                          e.target.checked ? filteredMembers.map((fm) => fm.id) : []
                        )
                      }
                    />
                  </th>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Active Loans</th>
                  <th className="px-4 py-3">Unpaid Fines</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredMembers.map((m) => {
                  const activeLoanCount = snapshot.loans.filter(
                    (l) =>
                      l.member_id === m.id &&
                      (l.status === 'Active' || l.status === 'Overdue')
                  ).length;
                  const unpaid = getMemberUnpaidFineTotal(m.id, snapshot.fines);

                  return (
                    <tr key={m.id}>
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select member ${m.full_name}`}
                          checked={selectedMemberIds.includes(m.id)}
                          onChange={(e) =>
                            setSelectedMemberIds((prev) =>
                              e.target.checked
                                ? [...prev, m.id]
                                : prev.filter((id) => id !== m.id)
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-stone-900">
                          {m.full_name}{' '}
                          <span className="font-mono text-stone-500">
                            ({m.member_code})
                          </span>
                        </p>
                        <p className="text-stone-600">{m.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            aria-label={`Role for ${m.full_name}`}
                            value={m.role}
                            onChange={(e) =>
                              handleAction(
                                () =>
                                  onUpdateMember(m.id, {
                                    role: e.target.value as MemberRole,
                                  }),
                                `Updated role for ${m.full_name}.`
                              )
                            }
                            className="rounded border border-stone-300 px-2 py-1 text-xs"
                          >
                            <option value="patron">patron</option>
                            <option value="librarian">librarian</option>
                            <option value="admin">admin</option>
                          </select>
                        ) : (
                          <StatusBadge tone="slate">{m.role}</StatusBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {activeLoanCount} /{' '}
                        {m.max_loans_override ?? snapshot.library_settings.max_active_loans}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className={unpaid > 0 ? 'font-semibold text-rose-700' : 'text-stone-600'}>
                          {snapshot.library_settings.currency} {unpaid.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={m.status === 'Active' ? 'emerald' : 'rose'}>
                          {m.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              () =>
                                onUpdateMember(m.id, {
                                  status: m.status === 'Active' ? 'Suspended' : 'Active',
                                }),
                              `${m.full_name} is now ${m.status === 'Active' ? 'Suspended' : 'Active'}.`
                            )
                          }
                          className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          {m.status === 'Active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'fines' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-stone-900">
                Fine Ledger & Overdue Assessment
              </h2>
              <select
                aria-label="Filter fines by status"
                value={fineFilter}
                onChange={(e) =>
                  setFineFilter(e.target.value as typeof fineFilter)
                }
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Fines</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Paid">Paid</option>
                <option value="Waived">Waived</option>
              </select>
            </div>

            {isAdmin && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleAction(async () => {
                    const res = await onRunOverdueScan();
                    setBanner({
                      tone: 'ok',
                      text: `Overdue cron completed: ${res.newlyOverdue} newly overdue, ${res.finesUpdated} fine(s) updated, ${res.expiredHolds} expired hold(s).`,
                    });
                  }, 'Daily overdue scan completed.')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run Overdue Scan Now
              </button>
            )}
          </div>

          {/* Phase 10: Koha POS Cash Register Drawer & Shift Reconciliation */}
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-emerald-950">
                POS Cash Register Drawer &amp; Shift Reconciliation (Koha POS · {(snapshot.pos_shifts ?? []).length} shift(s))
              </p>
              {onOpenPosShift && !(snapshot.pos_shifts ?? []).some((s) => s.status === 'Open') && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={posFloatDraft}
                    onChange={(e) => setPosFloatDraft(e.target.value)}
                    className="w-20 rounded border border-emerald-300 bg-white px-2 py-1 font-mono"
                    aria-label="Opening till float"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(async () => {
                        await onOpenPosShift({
                          registerName: 'Main Circulation Desk Till #1',
                          openingFloat: Number(posFloatDraft) || 1000,
                        });
                      }, 'Opened new POS register drawer shift.')
                    }
                    className="rounded-lg bg-emerald-900 px-2.5 py-1 font-semibold text-white"
                  >
                    Open Till Shift
                  </button>
                </div>
              )}
            </div>
            {(snapshot.pos_shifts ?? []).slice(0, 2).map((sh) => (
              <div key={sh.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white p-2.5">
                <div>
                  <p className="font-semibold text-stone-900">
                    {sh.register_name} · <span className="font-mono">{sh.staff_name}</span>
                  </p>
                  <p className="text-[10px] text-stone-600">
                    Float {sh.opening_float} · Cash {sh.cash_collected} · UPI {sh.upi_collected} · Card {sh.card_collected} · Expected Cash: <strong>{sh.expected_closing_cash}</strong>
                    {sh.status === 'Closed' ? ` · Variance: ${sh.variance}` : ''}
                  </p>
                </div>
                {sh.status === 'Open' && onClosePosShift ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      value={posCountDraft}
                      onChange={(e) => setPosCountDraft(e.target.value)}
                      className="w-20 rounded border border-stone-300 px-2 py-1 font-mono"
                      aria-label="Actual counted cash"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(async () => {
                          await onClosePosShift(sh.id, Number(posCountDraft) || 0, 'Closed at end of desk shift');
                        }, 'Closed POS shift and computed Z-report variance!')
                      }
                      className="rounded-lg bg-stone-900 px-2.5 py-1 font-semibold text-white"
                    >
                      Close Shift Z-Report
                    </button>
                  </div>
                ) : (
                  <StatusBadge tone={Math.abs(sh.variance) < 0.01 ? 'emerald' : 'amber'}>
                    {sh.status} (Var: {sh.variance})
                  </StatusBadge>
                )}
              </div>
            ))}
          </section>

          {filteredFines.length === 0 ? (
            <p className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
              No fines match the selected filter.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredFines.map((fine) => {
                const member = memberMap.get(fine.member_id);
                const remaining = Math.max(0, fine.amount - fine.paid_amount);
                const payVal = fineAmounts[fine.id] ?? remaining.toFixed(2);
                const noteVal = fineNotes[fine.id] ?? '';

                return (
                  <div
                    key={fine.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          {member?.full_name ?? fine.member_id}{' '}
                          <span className="font-mono text-xs text-stone-500">
                            ({member?.member_code})
                          </span>
                        </p>
                        <p className="mt-1 whitespace-pre-line text-xs text-stone-600">
                          {fine.notes || 'Overdue assessment'}
                        </p>
                        {fine.upi_reference && (
                          <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                            <CheckCircle2 className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                            Patron UPI UTR: {fine.upi_reference}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-bold text-stone-900">
                          {fine.currency} {fine.amount.toFixed(2)}
                        </p>
                        <p className="text-xs text-stone-500">
                          Paid: {fine.paid_amount.toFixed(2)} · Remaining:{' '}
                          <strong>{remaining.toFixed(2)}</strong>
                        </p>
                        <div className="mt-1">
                          <StatusBadge
                            tone={
                              fine.status === 'Paid'
                                ? 'emerald'
                                : fine.status === 'Waived'
                                  ? 'slate'
                                  : 'rose'
                            }
                          >
                            {fine.status}
                          </StatusBadge>
                        </div>
                      </div>
                    </div>

                    {fine.status === 'Unpaid' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={remaining}
                          aria-label="Payment amount"
                          value={payVal}
                          onChange={(e) =>
                            setFineAmounts((prev) => ({
                              ...prev,
                              [fine.id]: e.target.value,
                            }))
                          }
                          className="w-28 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          aria-label="Mandatory payment or waiver reason note"
                          placeholder="Mandatory reason / receipt note..."
                          value={noteVal}
                          onChange={(e) =>
                            setFineNotes((prev) => ({
                              ...prev,
                              [fine.id]: e.target.value,
                            }))
                          }
                          className="min-w-52 flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                        />
                        {fine.upi_reference && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAction(
                                () =>
                                  onRecordPayment(
                                    fine.id,
                                    remaining,
                                    `Verified UPI UTR ${fine.upi_reference}`
                                  ),
                                `Verified UPI UTR ${fine.upi_reference} and settled fine.`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('verifyUpiBtn')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAction(
                              () =>
                                onRecordPayment(
                                  fine.id,
                                  Number(payVal),
                                  noteVal
                                ),
                              'Payment recorded.'
                            )
                          }
                          className="rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          Record Payment
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAction(
                              () => onWaiveFine(fine.id, noteVal),
                              'Fine waived.'
                            )
                          }
                          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          Waive Fine
                        </button>
                        {snapshot.library_settings.upi_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const uri = buildUpiPaymentUri({
                                upiId: snapshot.library_settings.upi_id,
                                payeeName: snapshot.library_settings.library_name,
                                amount: remaining,
                                note: `Fine ${member?.member_code ?? fine.id.slice(0, 6)}`,
                              });
                              const qrUrl = await generateQrDataUrl(uri, 200);
                              setUpiPreviewFine({ fine, qrUrl });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            Show UPI QR
                          </button>
                        )}
                      </div>
                    )}

                    {(fine.status === 'Paid' || fine.status === 'Waived') && (
                      <div className="mt-3 flex justify-end border-t border-stone-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => setReceiptFineTarget(fine)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Print Receipt
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Printable Spine & Code 128 Barcode Labels Modal */}
      {labelBookTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="labels-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <div>
                <h2 id="labels-modal-title" className="text-base font-semibold text-stone-900">
                  Spine &amp; Copy Barcode Labels — {labelBookTarget.title}
                </h2>
                <p className="text-xs text-stone-600">
                  Formatted for standard adhesive sticker sheets (Call # + Code 128B Barcode).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setLabelBookTarget(null)}
                  aria-label="Close label sheet"
                  className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {snapshot.copies
                .filter((c) => c.book_id === labelBookTarget.id)
                .map((copy) => (
                  <div
                    key={copy.id}
                    className="print-avoid-break flex items-center justify-between gap-3 rounded-xl border border-stone-300 bg-white p-3.5 text-stone-900"
                  >
                    <div className="flex h-full w-20 shrink-0 flex-col items-center justify-center rounded-lg border border-stone-300 bg-stone-50 p-2 text-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-stone-500">
                        SPINE
                      </span>
                      <span className="mt-1 font-mono text-xs font-bold leading-tight">
                        {labelBookTarget.call_number.split(' ').join('\n')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 text-center">
                      <p className="truncate text-[11px] font-semibold">{labelBookTarget.title}</p>
                      <img
                        src={generateCode128DataUrl(copy.barcode)}
                        alt={`Barcode ${copy.barcode}`}
                        className="mx-auto mt-1.5 h-10 max-w-full"
                      />
                      <p className="mt-1 font-mono text-[11px] font-medium">
                        {copy.copy_code} · {copy.barcode}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable Batch Copy Barcode Queue Modal (F6) */}
      {showBatchLabelsModal && queuedCopiesList.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-labels-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <div>
                <h2 id="batch-labels-modal-title" className="text-base font-semibold text-stone-900">
                  {t('batchBarcodeQueue')} ({queuedCopiesList.length} labels)
                </h2>
                <p className="text-xs text-stone-600">
                  Multi-book batch sheet formatted for adhesive spine &amp; Code 128B barcode stickers.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setShowBatchLabelsModal(false)}
                  aria-label="Close batch labels"
                  className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {queuedCopiesList.map((copy) => {
                const bk = bookMap.get(copy.book_id);
                return (
                  <div
                    key={copy.id}
                    className="print-avoid-break flex items-center justify-between gap-3 rounded-xl border border-stone-300 bg-white p-3.5 text-stone-900"
                  >
                    <div className="flex h-full w-20 shrink-0 flex-col items-center justify-center rounded-lg border border-stone-300 bg-stone-50 p-2 text-center">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-stone-500">
                        SPINE
                      </span>
                      <span className="mt-1 font-mono text-xs font-bold leading-tight">
                        {(bk?.call_number ?? '000 GEN').split(' ').join('\n')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 text-center">
                      <p className="truncate text-[11px] font-semibold">
                        {bk?.title ?? copy.book_id}
                      </p>
                      <img
                        src={generateCode128DataUrl(copy.barcode)}
                        alt={`Barcode ${copy.barcode}`}
                        className="mx-auto mt-1.5 h-10 max-w-full"
                      />
                      <p className="mt-1 font-mono text-[11px] font-medium">
                        {copy.copy_code} · {copy.branch ?? 'Main Granthalaya'} · {copy.barcode}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Printable Settled Fine Receipt Modal */}
      {receiptFineTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl print-sheet">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 no-print">
              <h2 id="receipt-modal-title" className="text-base font-semibold text-stone-900">
                Library Fine Receipt
              </h2>
              <button
                type="button"
                onClick={() => setReceiptFineTarget(null)}
                aria-label="Close receipt"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 rounded-xl border border-stone-300 bg-white p-4 text-xs text-stone-900">
              <div className="border-b border-dashed border-stone-300 pb-2 text-center">
                <p className="font-serif-display text-lg font-bold">
                  {snapshot.library_settings.library_name}
                </p>
                <p className="font-mono text-[11px] text-stone-600">
                  RECEIPT #{receiptFineTarget.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div className="space-y-1">
                <p>
                  <strong>Member:</strong>{' '}
                  {memberMap.get(receiptFineTarget.member_id)?.full_name ?? receiptFineTarget.member_id} (
                  {memberMap.get(receiptFineTarget.member_id)?.member_code})
                </p>
                <p>
                  <strong>Assessed Amount:</strong> {receiptFineTarget.currency}{' '}
                  {receiptFineTarget.amount.toFixed(2)}
                </p>
                <p>
                  <strong>Paid Amount:</strong> {receiptFineTarget.currency}{' '}
                  {receiptFineTarget.paid_amount.toFixed(2)}
                </p>
                <p>
                  <strong>Status:</strong> {receiptFineTarget.status}
                </p>
                <p>
                  <strong>Settled Date:</strong>{' '}
                  {(receiptFineTarget.settled_at ?? receiptFineTarget.assessed_at).slice(0, 10)}
                </p>
                {receiptFineTarget.notes && (
                  <p>
                    <strong>Notes:</strong> {receiptFineTarget.notes}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desk UPI QR Payment Modal */}
      {upiPreviewFine && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upi-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 id="upi-modal-title" className="text-base font-semibold text-stone-900">
                Scan to Pay Fine via UPI
              </h2>
              <button
                type="button"
                onClick={() => setUpiPreviewFine(null)}
                aria-label="Close UPI QR"
                className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={upiPreviewFine.qrUrl}
              alt="UPI Payment QR"
              className="mx-auto mt-4 h-48 w-48 rounded-xl border border-stone-200 bg-white p-2"
            />
            <p className="mt-3 text-sm font-bold text-stone-900">
              {upiPreviewFine.fine.currency}{' '}
              {Math.max(0, upiPreviewFine.fine.amount - upiPreviewFine.fine.paid_amount).toFixed(2)}
            </p>
            <p className="font-mono text-xs text-stone-600">
              {snapshot.library_settings.upi_id}
            </p>
          </div>
        </div>
      )}

      {scannerTarget !== null && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            isOpen
            onClose={() => setScannerTarget(null)}
            onScan={handleBarcodeScan}
          />
        </Suspense>
      )}
    </div>
  );
}
