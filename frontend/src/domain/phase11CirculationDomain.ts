import type {
  Book,
  BookDonation,
  CounterUsageReport,
  EquipmentItem,
  Fine,
  KbartHolding,
  Loan,
  Member,
  Reservation,
  SerialSubscription,
} from '../schemas/index.ts';

export type HoldLocationPolicy = 'Allow' | 'ReferenceBlocked' | 'StaffOnly';

export interface NoticeChannelMatrix {
  dueSoon: { email: boolean; push: boolean; smsDigest: boolean };
  overdueAlert: { email: boolean; push: boolean; smsDigest: boolean };
  holdReady: { email: boolean; push: boolean; smsDigest: boolean };
  expiryWarning: { email: boolean; push: boolean; smsDigest: boolean };
  mandatoryExpiryAlert: boolean;
}

export const DEFAULT_PATRON_NOTICE_MATRIX: NoticeChannelMatrix = {
  dueSoon: { email: true, push: true, smsDigest: false },
  overdueAlert: { email: true, push: true, smsDigest: true },
  holdReady: { email: true, push: true, smsDigest: true },
  expiryWarning: { email: true, push: false, smsDigest: false },
  mandatoryExpiryAlert: false,
};

/** Evaluates Koha 25.11 Batch Hold Group sibling auto-cancellation when one hold fulfills. */
export function resolveBatchGroupHoldCompletion(
  winningReservationId: string,
  reservations: Reservation[]
): { winningId: string; siblingIdsToCancel: string[] } {
  const winner = reservations.find((r) => r.id === winningReservationId);
  if (!winner?.hold_group_batch_id) {
    return { winningId: winningReservationId, siblingIdsToCancel: [] };
  }
  const siblingIdsToCancel = reservations
    .filter(
      (r) =>
        r.id !== winningReservationId &&
        r.hold_group_batch_id === winner.hold_group_batch_id &&
        (r.status === 'Queued' || r.status === 'ReadyForPickup')
    )
    .map((r) => r.id);
  return { winningId: winningReservationId, siblingIdsToCancel };
}

/** Validates Evergreen 3.16 shelving-location hold eligibility rules & staff overrides. */
export function evaluateShelvingLocationHoldPolicy(
  book: Pick<Book, 'format' | 'shelving_hold_policy'>,
  actorRole: Member['role'] = 'patron'
): { permitted: boolean; reason: string } {
  const policy: HoldLocationPolicy =
    book.shelving_hold_policy ?? (book.format === 'Reference' ? 'ReferenceBlocked' : 'Allow');
  if (policy === 'ReferenceBlocked') {
    return {
      permitted: actorRole !== 'patron',
      reason:
        actorRole !== 'patron'
          ? 'Staff override allowed on reference-shelved collection.'
          : 'Shelving location policy blocks patron holds on non-circulating reference items.',
    };
  }
  if (policy === 'StaffOnly' && actorRole === 'patron') {
    return { permitted: false, reason: 'Vault/restricted shelf location requires staff mediation.' };
  }
  return { permitted: true, reason: 'Standard shelving-location hold policy permits request.' };
}

/** Clamps computed loan due dates against hard academic term end dates (Evergreen 3.16). */
export function clampDueDateToHardLimit(computedDueDateIso: string, hardDueDateIso?: string | null): string {
  if (!hardDueDateIso || !/^\d{4}-\d{2}-\d{2}/.test(hardDueDateIso)) return computedDueDateIso;
  const hard = hardDueDateIso.slice(0, 10);
  const computed = computedDueDateIso.slice(0, 10);
  return computed > hard ? hard : computed;
}

/** Evaluates nonrefundable fine flags (Evergreen 3.16). */
export function isFineRefundable(fine: Pick<Fine, 'is_nonrefundable' | 'notes'>): boolean {
  if (fine.is_nonrefundable) return false;
  return !/non-?refundable|processing charge/i.test(fine.notes ?? '');
}

/** Resolves effective notification channels honoring patron opt-outs and mandatory category rules. */
export function resolvePatronNoticeChannels(
  matrix: Partial<NoticeChannelMatrix> | null | undefined,
  memberRole: Member['role'] = 'patron'
): NoticeChannelMatrix {
  const base = {
    dueSoon: { ...DEFAULT_PATRON_NOTICE_MATRIX.dueSoon, ...(matrix?.dueSoon ?? {}) },
    overdueAlert: { ...DEFAULT_PATRON_NOTICE_MATRIX.overdueAlert, ...(matrix?.overdueAlert ?? {}) },
    holdReady: { ...DEFAULT_PATRON_NOTICE_MATRIX.holdReady, ...(matrix?.holdReady ?? {}) },
    expiryWarning: { ...DEFAULT_PATRON_NOTICE_MATRIX.expiryWarning, ...(matrix?.expiryWarning ?? {}) },
    mandatoryExpiryAlert: Boolean(matrix?.mandatoryExpiryAlert || memberRole !== 'patron'),
  };
  if (base.mandatoryExpiryAlert) {
    base.expiryWarning.email = true;
  }
  return base;
}

/** Evaluates FOLIO Sunflower staff desk idle timeout lock state. */
export function evaluateIdleSessionLock(
  lastActivityMs: number,
  nowMs: number,
  timeoutMinutes = 15
): { shouldLock: boolean; idleSeconds: number; remainingSeconds: number } {
  const safeTimeout = Math.max(1, timeoutMinutes);
  const idleSeconds = Math.max(0, Math.floor((nowMs - lastActivityMs) / 1000));
  const limitSeconds = safeTimeout * 60;
  return {
    shouldLock: idleSeconds >= limitSeconds,
    idleSeconds,
    remainingSeconds: Math.max(0, limitSeconds - idleSeconds),
  };
}

/** Checks Koha 26.05 per-item-type floating collection capacity at target branch. */
export function evaluateFloatingBranchCap(
  branchName: string,
  bookFormat: Book['format'],
  branchFormatCounts: Record<string, number>,
  maxCapPerFormat = 25
): { allowFloatHere: boolean; currentCount: number; maxCap: number; reason: string } {
  const key = `${branchName}::${bookFormat}`;
  const currentCount = branchFormatCounts[key] ?? 0;
  const allowFloatHere = currentCount < maxCapPerFormat;
  return {
    allowFloatHere,
    currentCount,
    maxCap: maxCapPerFormat,
    reason: allowFloatHere
      ? `Branch ${branchName} holds ${currentCount}/${maxCapPerFormat} ${bookFormat} copies.`
      : `Floating cap reached (${currentCount}/${maxCapPerFormat}); transit back to home shelf.`,
  };
}

export type PreservationTrainStage = 'Waitlist' | 'InTrain' | 'Bindery' | 'QualityCheck' | 'Shelved';

const TRAIN_STAGE_ORDER: PreservationTrainStage[] = [
  'Waitlist',
  'InTrain',
  'Bindery',
  'QualityCheck',
  'Shelved',
];

/** Advances a Koha 26.05 Preservation Train batch along conservation stages. */
export function advancePreservationTrainStage(current: PreservationTrainStage): PreservationTrainStage {
  const idx = TRAIN_STAGE_ORDER.indexOf(current);
  if (idx < 0 || idx >= TRAIN_STAGE_ORDER.length - 1) return 'Shelved';
  return TRAIN_STAGE_ORDER[idx + 1]!;
}

export interface BulkEditDryRunDiff {
  targetType: 'Books' | 'Copies' | 'PurchaseOrders';
  matchedCount: number;
  field: string;
  newValue: string;
  errors: string[];
  warnings: string[];
  sampleChanges: Array<{ id: string; label: string; before: string; after: string }>;
}

/** FOLIO Sunflower/Trillium repeatable bulk-edit dry-run validator separating Errors vs Warnings. */
export function previewBulkEditProfileDryRun(
  books: Book[],
  queryFilter: string,
  targetField: 'language' | 'reading_level' | 'shelving_hold_policy' | 'is_cdl_restricted',
  newValue: string
): BulkEditDryRunDiff {
  const q = queryFilter.trim().toLowerCase();
  const matched = books.filter(
    (b) =>
      !b.is_archived &&
      (!q ||
        b.title.toLowerCase().includes(q) ||
        b.genres.some((g) => g.toLowerCase().includes(q)) ||
        b.call_number.toLowerCase().includes(q))
  );
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!newValue.trim()) {
    errors.push('Replacement value cannot be empty.');
  }
  if (targetField === 'reading_level' && !['School', 'UG', 'PG', 'Research', 'General'].includes(newValue)) {
    errors.push('Reading level must be one of School, UG, PG, Research, or General.');
  }
  if (targetField === 'shelving_hold_policy' && !['Allow', 'ReferenceBlocked', 'StaffOnly'].includes(newValue)) {
    errors.push('Shelving hold policy must be Allow, ReferenceBlocked, or StaffOnly.');
  }
  if (matched.length > 5) {
    warnings.push(`Bulk job modifies ${matched.length} active catalog titles; review diff before commit.`);
  }
  if (matched.length === 0) {
    warnings.push('Filter matched 0 active records.');
  }
  return {
    targetType: 'Books',
    matchedCount: matched.length,
    field: targetField,
    newValue,
    errors,
    warnings,
    sampleChanges: matched.slice(0, 6).map((b) => ({
      id: b.id,
      label: b.title,
      before: String((b as Record<string, unknown>)[targetField] ?? ''),
      after: newValue,
    })),
  };
}

/** Deterministic SHA-like lightweight patron pseudonymization token for closed loan history (NISO Privacy). */
export function computePseudonymizedLoanHash(memberId: string, salt = 'nalanda-niso-v1'): string {
  let h1 = 0x811c9dc5;
  const input = `${salt}:${memberId}`;
  for (let i = 0; i < input.length; i += 1) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `pseudo_${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface NisoPrivacyCheckItem {
  id: string;
  principle: string;
  passed: boolean;
  evidence: string;
}

/** Evaluates NISO Consensus Privacy Principles (anonymization, data minimization, consent, SSL, opt-out). */
export function evaluateNisoPrivacyCompliance(params: {
  hasPseudonymization: boolean;
  kThreshold: number;
  hasDpdpErasure: boolean;
  hasConsentTable: boolean;
  zeroAnonPiiExpose: boolean;
}): { scorePct: number; checks: NisoPrivacyCheckItem[] } {
  const checks: NisoPrivacyCheckItem[] = [
    {
      id: 'P1',
      principle: 'Zero Public Anon Exposure of Patron PII',
      passed: params.zeroAnonPiiExpose,
      evidence: 'Strict RLS + zero private.* anon policies.',
    },
    {
      id: 'P2',
      principle: 'Post-Return Circulation Pseudonymization',
      passed: params.hasPseudonymization,
      evidence: 'Salted irreversible pseudo-token option on closed loans.',
    },
    {
      id: 'P3',
      principle: 'k-Anonymous Statistical Aggregation (k >= 5)',
      passed: params.kThreshold >= 5,
      evidence: `Aggregated cohort threshold k=${params.kThreshold}.`,
    },
    {
      id: 'P4',
      principle: 'Granular Patron Consent & Notice Opt-Out',
      passed: params.hasConsentTable,
      evidence: 'Explicit consent toggles & notice channel matrix.',
    },
    {
      id: 'P5',
      principle: 'Right to Erasure / DPDP Purge & Takeout',
      passed: params.hasDpdpErasure,
      evidence: 'JSON takeout + execute_dpdp_erasure() atomic RPC.',
    },
  ];
  const passedCount = checks.filter((c) => c.passed).length;
  return { scorePct: Math.round((passedCount / checks.length) * 100), checks };
}

export interface ErmOverlapAnalysisRow {
  title: string;
  packages: string[];
  overlapCount: number;
  totalRequests: number;
  estimatedAnnualCostInr: number;
  computedCostPerUseInr: number | null;
}

/** Multi-package ERM overlap deduplication + live COUNTER R5.1 Cost-Per-Use calculator. */
export function analyzeErmPackageOverlapAndCpu(
  holdings: KbartHolding[],
  counterReports: CounterUsageReport[],
  packageAnnualCostsInr: Record<string, number> = {}
): {
  duplicateTitles: ErmOverlapAnalysisRow[];
  overlapPct: number;
  avgCostPerUseInr: number;
} {
  const byTitle = new Map<string, { title: string; packages: Set<string> }>();
  for (const h of holdings) {
    const key = h.publication_title.trim().toLowerCase();
    if (!key) continue;
    const entry = byTitle.get(key) ?? { title: h.publication_title, packages: new Set<string>() };
    entry.packages.add(h.license_id ?? h.access_type);
    byTitle.set(key, entry);
  }
  const usageByTitle = new Map<string, { reqs: number; pkg: string }>();
  for (const r of counterReports) {
    const key = r.title.trim().toLowerCase();
    const prev = usageByTitle.get(key) ?? { reqs: 0, pkg: r.package_name };
    usageByTitle.set(key, { reqs: prev.reqs + (r.request_count ?? 0), pkg: r.package_name });
  }

  const rows: ErmOverlapAnalysisRow[] = [];
  for (const [key, item] of byTitle.entries()) {
    const usage = usageByTitle.get(key);
    const totalRequests = usage?.reqs ?? 0;
    const pkgCost = packageAnnualCostsInr[usage?.pkg ?? ''] ?? 24000;
    const shareCost = Math.round(pkgCost / Math.max(1, byTitle.size));
    rows.push({
      title: item.title,
      packages: [...item.packages],
      overlapCount: item.packages.size,
      totalRequests,
      estimatedAnnualCostInr: shareCost,
      computedCostPerUseInr: totalRequests > 0 ? Number((shareCost / totalRequests).toFixed(2)) : null,
    });
  }
  const duplicateTitles = rows.filter((r) => r.overlapCount > 1 || r.computedCostPerUseInr !== null);
  const overlapCount = rows.filter((r) => r.overlapCount > 1).length;
  const overlapPct = rows.length > 0 ? Math.round((overlapCount / rows.length) * 100) : 0;
  const cpuValues = rows.map((r) => r.computedCostPerUseInr).filter((v): v is number => v !== null);
  const avgCostPerUseInr =
    cpuValues.length > 0 ? Number((cpuValues.reduce((a, b) => a + b, 0) / cpuValues.length).toFixed(2)) : 0;
  return { duplicateTitles: (duplicateTitles.length > 0 ? duplicateTitles : rows).slice(0, 12), overlapPct, avgCostPerUseInr };
}

/** Koha Serials prediction pattern generator for next 3 issues (Vol/No/Date). */
export function predictNextSerialIssues(
  sub: Pick<SerialSubscription, 'title' | 'frequency' | 'next_expected_date'>,
  startVolume = 12,
  startNumber = 4
): Array<{ issueLabel: string; expectedDate: string; stepIndex: number }> {
  const baseDate = new Date((sub.next_expected_date || '2026-12-01').slice(0, 10));
  const stepDays =
    sub.frequency === 'Weekly'
      ? 7
      : sub.frequency === 'Monthly'
        ? 30
        : sub.frequency === 'Quarterly'
          ? 91
          : 182;
  return [0, 1, 2].map((i) => {
    const dt = new Date(baseDate.getTime() + i * stepDays * 86_400_000);
    const num = startNumber + i;
    const vol = startVolume + Math.floor((startNumber + i - 1) / 12);
    return {
      issueLabel: `${sub.title} · Vol. ${vol}, No. ${((num - 1) % 12) + 1}`,
      expectedDate: dt.toISOString().slice(0, 10),
      stepIndex: i + 1,
    };
  });
}

/** Builds printable Koha faculty print-journal circulation routing slip. */
export function formatSerialRoutingSlip(
  journalTitle: string,
  issueLabel: string,
  subscribers: string[]
): string {
  const lines = [
    `NALANDA SERIALS ROUTING SLIP`,
    `Journal: ${journalTitle} (${issueLabel})`,
    `Route Order (Initial after reading, forward within 48h):`,
    ...subscribers.map((s, idx) => `  [${idx + 1}] ${s}  [ ] Read  Date: ____/____`),
    `  [Final] Return to Current Periodicals Display Rack`,
  ];
  return lines.join('\n');
}

/** Evaluates multi-currency FX buffer variance for Acquisitions Standing Orders. */
export function evaluateStandingOrderFxVariance(
  foreignAmount: number,
  currency: 'USD' | 'EUR' | 'GBP' | 'INR',
  contractedInrRate: number,
  spotInrRate: number
): { contractedInr: number; spotInr: number; varianceInr: number; hedgeAlert: boolean } {
  const cRate = currency === 'INR' ? 1 : contractedInrRate;
  const sRate = currency === 'INR' ? 1 : spotInrRate;
  const contractedInr = Math.round(foreignAmount * cRate);
  const spotInr = Math.round(foreignAmount * sRate);
  const varianceInr = spotInr - contractedInr;
  const hedgeAlert = contractedInr > 0 && Math.abs(varianceInr) / contractedInr >= 0.05;
  return { contractedInr, spotInr, varianceInr, hedgeAlert };
}

/** Evaluates multi-asset Equipment Kit bundle availability excluding Maintenance items. */
export function checkEquipmentBundleAvailability(
  bundleEquipmentIds: string[],
  allEquipment: EquipmentItem[]
): { available: boolean; blockedAssets: string[]; summary: string } {
  const blockedAssets: string[] = [];
  for (const eqId of bundleEquipmentIds) {
    const item = allEquipment.find((e) => e.id === eqId);
    if (!item) {
      blockedAssets.push(eqId);
    } else if (item.status !== 'Available') {
      blockedAssets.push(`${item.name} (${item.status})`);
    }
  }
  return {
    available: blockedAssets.length === 0 && bundleEquipmentIds.length > 0,
    blockedAssets,
    summary:
      blockedAssets.length === 0
        ? `All ${bundleEquipmentIds.length} bundled assets verified Available.`
        : `Blocked by: ${blockedAssets.join(', ')}`,
  };
}

/** Reconciles Book Club in a Bag multi-copy return checklist completeness. */
export function reconcileBookClubKitReturn(
  totalCopiesExpected: number,
  copiesReturned: number,
  guideReturned: boolean
): { complete: boolean; statusNote: string } {
  if (copiesReturned === totalCopiesExpected && guideReturned) {
    return { complete: true, statusNote: `Complete kit (${copiesReturned}/${totalCopiesExpected} copies + discussion guide).` };
  }
  return {
    complete: false,
    statusNote: `Incomplete return: ${copiesReturned}/${totalCopiesExpected} copies${guideReturned ? '' : ', missing discussion guide'}.`,
  };
}

export interface BookDonationImpactSummary {
  totalDonations: number;
  catalogedCount: number;
  linkedCheckouts: number;
}

export function summarizeDonorStewardshipImpact(
  donations: BookDonation[],
  loans: Loan[]
): BookDonationImpactSummary {
  const catalogedBookIds = new Set(
    donations.map((d) => d.cataloged_book_id).filter((id): id is string => Boolean(id))
  );
  const linkedCheckouts = loans.filter((l) => catalogedBookIds.has(l.book_id)).length;
  return {
    totalDonations: donations.length,
    catalogedCount: catalogedBookIds.size,
    linkedCheckouts,
  };
}
