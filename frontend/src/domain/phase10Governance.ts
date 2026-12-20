import type { Book, Copy, FiscalBudget, Fine, Loan, Member, PurchaseOrder, RepositoryItem } from '../schemas/index.ts';

export type CulturalProtocolTier = 'Open' | 'CommunityOnly' | 'ElderApprovalRequired' | 'SeasonalRestriction';
export type LoanClaimStatus = 'None' | 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'Resolved';

export interface ReplacementBillingResult {
  shouldAgeToLost: boolean;
  daysOverdue: number;
  replacementCost: number;
  processingFee: number;
  totalCharge: number;
  status: 'Active' | 'Overdue' | 'AgedToLost';
}

/**
 * Evaluate Aged-to-Lost transition & replacement fee billing per FOLIO Circulation policies.
 */
export function evaluateLostReplacementBilling(
  dueDate: string | null | undefined,
  bookReplacementCost: number | null | undefined,
  scanDateIso = new Date().toISOString().slice(0, 10),
  daysToAgeLost = 21,
  processingFee = 100
): ReplacementBillingResult {
  const fallbackCost = bookReplacementCost && bookReplacementCost > 0 ? Number(bookReplacementCost) : 500;
  if (!dueDate) {
    return {
      shouldAgeToLost: false,
      daysOverdue: 0,
      replacementCost: fallbackCost,
      processingFee,
      totalCharge: fallbackCost + processingFee,
      status: 'Active',
    };
  }
  const dueMs = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const scanMs = new Date(`${scanDateIso.slice(0, 10)}T00:00:00Z`).getTime();
  const daysOverdue = Math.max(0, Math.floor((scanMs - dueMs) / 86_400_000));
  const shouldAgeToLost = daysOverdue >= daysToAgeLost;
  return {
    shouldAgeToLost,
    daysOverdue,
    replacementCost: fallbackCost,
    processingFee,
    totalCharge: fallbackCost + processingFee,
    status: shouldAgeToLost ? 'AgedToLost' : daysOverdue > 0 ? 'Overdue' : 'Active',
  };
}

/**
 * Select the first available copy/edition in an FRBR work group for Koha 25.11 Title-Group Holds.
 */
export function selectBestAvailableGroupBookId(
  groupBooks: Array<{ id: string }>,
  copies: Pick<Copy, 'book_id' | 'status'>[]
): string | null {
  for (const bk of groupBooks) {
    if (copies.some((c) => c.book_id === bk.id && c.status === 'Available')) {
      return bk.id;
    }
  }
  return groupBooks[0]?.id ?? null;
}

export interface PatronBlockPolicy {
  maxOverdueItems: number;
  maxLostOrClaimedItems: number;
  maxUnpaidBalance: number;
}

export const DEFAULT_PATRON_BLOCK_POLICY: PatronBlockPolicy = {
  maxOverdueItems: 3,
  maxLostOrClaimedItems: 2,
  maxUnpaidBalance: 500,
};

export interface PatronBlockEvaluation {
  blocked: boolean;
  reasons: string[];
  blockBorrowing: boolean;
  blockRenewals: boolean;
  blockHolds: boolean;
  overdueCount: number;
  lostOrClaimedCount: number;
  unpaidBalance: number;
}

/**
 * Automated Patron Block evaluation modeled on FOLIO mod-patron-blocks.
 */
export function evaluateAutomatedPatronBlocks(
  member: Pick<Member, 'status' | 'id'>,
  loans: Array<Pick<Loan, 'member_id' | 'status'> & { claim_status?: LoanClaimStatus }>,
  fines: Array<Pick<Fine, 'member_id' | 'status' | 'amount' | 'paid_amount'>>,
  policy: PatronBlockPolicy = DEFAULT_PATRON_BLOCK_POLICY
): PatronBlockEvaluation {
  const memberLoans = loans.filter((l) => l.member_id === member.id);
  const overdueCount = memberLoans.filter((l) => l.status === 'Overdue').length;
  const lostOrClaimedCount = memberLoans.filter(
    (l) => l.claim_status === 'DeclaredLost' || l.claim_status === 'AgedToLost' || l.claim_status === 'ClaimsReturned'
  ).length;
  const unpaidBalance = fines
    .filter((f) => f.member_id === member.id && f.status === 'Unpaid')
    .reduce((acc, f) => acc + Math.max(0, Number(f.amount) - Number(f.paid_amount ?? 0)), 0);

  const reasons: string[] = [];
  if (member.status === 'Suspended') reasons.push('Account manually suspended by circulation desk.');
  if (overdueCount >= policy.maxOverdueItems) {
    reasons.push(`Overdue item threshold reached (${overdueCount}/${policy.maxOverdueItems}).`);
  }
  if (lostOrClaimedCount >= policy.maxLostOrClaimedItems) {
    reasons.push(`Declared Lost / Claims Returned limit reached (${lostOrClaimedCount}/${policy.maxLostOrClaimedItems}).`);
  }
  if (unpaidBalance > policy.maxUnpaidBalance) {
    reasons.push(`Unpaid balance (${unpaidBalance.toFixed(0)}) exceeds cap (${policy.maxUnpaidBalance}).`);
  }
  const blocked = reasons.length > 0;
  return {
    blocked,
    reasons,
    blockBorrowing: blocked,
    blockRenewals: blocked,
    blockHolds: unpaidBalance > policy.maxUnpaidBalance || member.status === 'Suspended',
    overdueCount,
    lostOrClaimedCount,
    unpaidBalance,
  };
}

/**
 * Koha 25.11 CheckPrevCheckout — warn patron/desk if title was already borrowed previously.
 */
export function detectPreviousCheckout(
  memberId: string,
  bookId: string,
  loans: Array<Pick<Loan, 'member_id' | 'book_id' | 'status' | 'returned_date' | 'checkout_date'>>
): { previouslyBorrowed: boolean; timesBorrowed: number; lastReturnedAt: string | null } {
  const prior = loans.filter(
    (l) => l.member_id === memberId && l.book_id === bookId && l.status === 'Returned'
  );
  const dates = prior
    .map((l) => l.returned_date ?? l.checkout_date ?? '')
    .filter(Boolean)
    .sort()
    .reverse();
  return {
    previouslyBorrowed: prior.length > 0,
    timesBorrowed: prior.length,
    lastReturnedAt: dates[0] ?? null,
  };
}

export interface ProxyPickupAuthorization {
  id: string;
  patron_id: string;
  proxy_member_id: string;
  proxy_name: string;
  pickup_token: string;
  can_checkout: boolean;
  can_pickup_holds: boolean;
  expires_at: string;
  is_active: boolean;
}

/** Verify whether a Proxy Borrower delegation pass is currently valid. */
export function isProxyAuthorizationActive(
  proxy: Pick<ProxyPickupAuthorization, 'is_active' | 'expires_at'>,
  nowIso = new Date().toISOString()
): boolean {
  if (!proxy.is_active) return false;
  return proxy.expires_at >= nowIso.slice(0, 10);
}

/** Evaluate Fair-Use page budget on Koha/Alma Article & Chapter Scan-on-Demand requests. */
export function evaluateArticleScanFairUse(
  pageRange: string,
  totalBookPages = 400
): { requestedPages: number; fairUseCompliant: boolean; note: string } {
  const m = pageRange.match(/(\d+)\s*[-–]\s*(\d+)/);
  const single = pageRange.match(/\d+/);
  const requestedPages = m ? Math.max(1, Number(m[2]) - Number(m[1]) + 1) : single ? 1 : 12;
  const maxAllowed = Math.max(25, Math.floor(totalBookPages * 0.2));
  const compliant = requestedPages <= maxAllowed && requestedPages <= 60;
  return {
    requestedPages,
    fairUseCompliant: compliant,
    note: compliant
      ? `Within fair-use digitization limit (${requestedPages}/${Math.min(60, maxAllowed)} pp max).`
      : `Exceeds single-chapter fair-use cap (${requestedPages} pp); requires copyright clearance.`,
  };
}

export interface PosShiftSummary {
  openingFloat: number;
  cashCollected: number;
  upiCollected: number;
  cardCollected: number;
  expectedClosingCash: number;
  actualCountedCash: number;
  variance: number;
  statusLabel: 'Balanced' | 'Over' | 'Short';
}

/** Compute POS register Z-report reconciliation across payment tenders. */
export function summarizePosShift(
  openingFloat: number,
  cashCollected: number,
  upiCollected: number,
  cardCollected: number,
  actualCountedCash: number
): PosShiftSummary {
  const expectedClosingCash = Number((openingFloat + cashCollected).toFixed(2));
  const variance = Number((actualCountedCash - expectedClosingCash).toFixed(2));
  const statusLabel = Math.abs(variance) < 0.01 ? 'Balanced' : variance > 0 ? 'Over' : 'Short';
  return {
    openingFloat,
    cashCollected,
    upiCollected,
    cardCollected,
    expectedClosingCash,
    actualCountedCash,
    variance,
    statusLabel,
  };
}

export interface FiscalRolloverLine {
  budgetId: string;
  department: string;
  branch: string;
  closingAllocated: number;
  closingSpent: number;
  rolledEncumbrances: number;
  freeBalanceCarried: number;
  nextYearAllocated: number;
  currency: string;
}

/** Simulate FOLIO Finance Fiscal Year Rollover (FYRO) into a new fiscal year. */
export function simulateFiscalYearRollover(
  budgets: FiscalBudget[],
  purchaseOrders: PurchaseOrder[],
  options: { targetYear: string; rolloverEncumbrances: boolean; carryOverFreeBalancePct: number; inflationBufferPct: number }
): FiscalRolloverLine[] {
  const openPos = purchaseOrders.filter((p) => p.status === 'Draft' || p.status === 'Ordered');
  return budgets.map((b) => {
    const poEncumbrances = openPos
      .filter((p) => p.budget_id === b.id)
      .reduce((acc, p) => acc + Number(p.total_cost), 0);
    const rolledEncumbrances = options.rolloverEncumbrances ? Math.max(poEncumbrances, Number(b.encumbered_amount)) : 0;
    const freeBalance = Math.max(0, Number(b.allocated_amount) - Number(b.spent_amount) - Number(b.encumbered_amount));
    const freeBalanceCarried = Number(((freeBalance * options.carryOverFreeBalancePct) / 100).toFixed(2));
    const baseAllocated = Number((Number(b.allocated_amount) * (1 + options.inflationBufferPct / 100)).toFixed(2));
    return {
      budgetId: b.id,
      department: b.department,
      branch: b.branch,
      closingAllocated: b.allocated_amount,
      closingSpent: b.spent_amount,
      rolledEncumbrances,
      freeBalanceCarried,
      nextYearAllocated: Number((baseAllocated + freeBalanceCarried).toFixed(2)),
      currency: b.currency,
    };
  });
}

export interface IntegrityFinding {
  code: string;
  severity: 'Error' | 'Warning' | 'Info';
  entityType: 'Book' | 'Copy' | 'Loan';
  entityId: string;
  message: string;
}

/** Koha 25.05 audit_database equivalent — live structural & referential integrity scan. */
export function runCatalogIntegrityAudit(
  books: Book[],
  copies: Copy[],
  loans: Loan[]
): { healthScore: number; findings: IntegrityFinding[] } {
  const findings: IntegrityFinding[] = [];
  const bookIds = new Set(books.map((b) => b.id));
  const activeCopyLoans = new Set(
    loans.filter((l) => (l.status === 'Active' || l.status === 'Overdue') && l.copy_id).map((l) => l.copy_id!)
  );

  for (const copy of copies) {
    if (!bookIds.has(copy.book_id)) {
      findings.push({
        code: 'ORPHAN_COPY',
        severity: 'Error',
        entityType: 'Copy',
        entityId: copy.id,
        message: `Copy ${copy.copy_code} references missing book ${copy.book_id}.`,
      });
    }
    if (copy.status === 'Available' && activeCopyLoans.has(copy.id)) {
      findings.push({
        code: 'STATUS_MISMATCH',
        severity: 'Error',
        entityType: 'Copy',
        entityId: copy.id,
        message: `Copy ${copy.copy_code} is marked Available despite having an Active/Overdue loan.`,
      });
    }
    if (copy.status === 'CheckedOut' && !activeCopyLoans.has(copy.id)) {
      findings.push({
        code: 'STALE_CHECKOUT',
        severity: 'Warning',
        entityType: 'Copy',
        entityId: copy.id,
        message: `Copy ${copy.copy_code} is CheckedOut with no matching active loan record.`,
      });
    }
  }

  for (const book of books) {
    if (!book.isbn_13 && !book.isbn_10 && book.format !== 'Ebook' && book.format !== 'Reference') {
      findings.push({
        code: 'MISSING_ISBN',
        severity: 'Info',
        entityType: 'Book',
        entityId: book.id,
        message: `"${book.title}" has no ISBN-13 or ISBN-10 identifier.`,
      });
    }
    if (book.digital_url && !/^https?:\/\//i.test(book.digital_url)) {
      findings.push({
        code: 'INVALID_DIGITAL_URL',
        severity: 'Warning',
        entityType: 'Book',
        entityId: book.id,
        message: `"${book.title}" digital_url uses non-HTTP scheme.`,
      });
    }
  }

  const penalty = findings.reduce((acc, f) => acc + (f.severity === 'Error' ? 12 : f.severity === 'Warning' ? 5 : 1), 0);
  return {
    healthScore: Math.max(0, Math.min(100, 100 - penalty)),
    findings,
  };
}

export interface OnosEligibilityResult {
  coveredByOnos: boolean;
  publisherGroup: string;
  apcSupportEligible: boolean;
  apcMaxCapInr: number;
  notes: string;
}

const ONOS_PUBLISHER_DIRECTORY: Record<string, { group: string; apcCapInr: number }> = {
  elsevier: { group: 'ONOS Core Cluster — Elsevier ScienceDirect (13,000+ National Pool)', apcCapInr: 150000 },
  springer: { group: 'ONOS Core Cluster — Springer Nature / BMC', apcCapInr: 150000 },
  wiley: { group: 'ONOS Core Cluster — Wiley Online Library', apcCapInr: 125000 },
  ieee: { group: 'ONOS Engineering Cluster — IEEE Xplore', apcCapInr: 140000 },
  oxford: { group: 'ONOS Humanities & Sciences — Oxford University Press', apcCapInr: 120000 },
  acm: { group: 'ONOS Computing Cluster — ACM Digital Library', apcCapInr: 110000 },
  taylor: { group: 'ONOS Core Cluster — Taylor & Francis', apcCapInr: 100000 },
  ias: { group: 'INFLIBNET Open Science — Indian Academy of Sciences (Platinum OA)', apcCapInr: 0 },
};

/** Check INFLIBNET ONOS (One Nation One Subscription) journal access & APC fund clearance. */
export function checkOnosJournalEligibility(publisherOrJournal: string): OnosEligibilityResult {
  const clean = publisherOrJournal.trim().toLowerCase();
  const matchedEntry = Object.entries(ONOS_PUBLISHER_DIRECTORY).find(([key]) => clean.includes(key));
  if (matchedEntry) {
    return {
      coveredByOnos: true,
      publisherGroup: matchedEntry[1].group,
      apcSupportEligible: true,
      apcMaxCapInr: matchedEntry[1].apcCapInr,
      notes:
        matchedEntry[1].apcCapInr === 0
          ? 'Zero-APC Diamond/Platinum Indian OA journal covered under INFLIBNET open portal.'
          : 'Covered under India ONOS National Consortium (INFLIBNET Shibboleth + central APC fund workflow).',
    };
  }
  return {
    coveredByOnos: false,
    publisherGroup: 'Outside current 30-publisher ONOS Phase-I core pool',
    apcSupportEligible: false,
    apcMaxCapInr: 0,
    notes: 'Verify individual institutional ShodhSindhu subscription or submit Interlibrary Loan (ISO 18626).',
  };
}

/** Export catalog record to DCMI OpenWEMI (Karen Coyle, Code4Lib Issue 60) JSON-LD. */
export function exportBookToOpenWemiJsonLd(book: Book, copies: Copy[]): string {
  const baseUri = `https://aniket-pandey1.github.io/nalanda-granthalaya/resources/${book.id}`;
  const itemCopies = copies.filter((c) => c.book_id === book.id);
  const payload = {
    '@context': {
      openwemi: 'https://ns.dublincore.org/openwemi/',
      dcterms: 'http://purl.org/dc/terms/',
      bibo: 'http://purl.org/ontology/bibo/',
    },
    '@graph': [
      {
        '@id': book.lrm_work_uri || `${baseUri}#work`,
        '@type': 'openwemi:Work',
        'dcterms:title': book.title,
        'dcterms:creator': book.authors,
        'dcterms:subject': book.genres,
        'openwemi:expressedBy': `${baseUri}#expression`,
      },
      {
        '@id': `${baseUri}#expression`,
        '@type': 'openwemi:Expression',
        'dcterms:language': book.language,
        'openwemi:expresses': book.lrm_work_uri || `${baseUri}#work`,
        'openwemi:manifestedBy': `${baseUri}#manifestation`,
      },
      {
        '@id': `${baseUri}#manifestation`,
        '@type': 'openwemi:Manifestation',
        'dcterms:publisher': book.publisher,
        'dcterms:issued': String(book.pub_year),
        'bibo:isbn13': book.isbn_13 || undefined,
        'openwemi:manifests': `${baseUri}#expression`,
        'openwemi:exemplifiedBy': itemCopies.map((c) => `${baseUri}#item/${c.copy_code}`),
      },
      ...itemCopies.map((c) => ({
        '@id': `${baseUri}#item/${c.copy_code}`,
        '@type': 'openwemi:Item',
        'dcterms:identifier': c.barcode,
        'dcterms:spatial': `${c.branch ?? 'Main Branch'} :: ${c.shelf_location}`,
        'openwemi:exemplifies': `${baseUri}#manifestation`,
      })),
    ],
  };
  return JSON.stringify(payload, null, 2);
}

/** Export cultural/archival resource to Getty Linked Art (CIDOC-CRM LOUD) JSON-LD. */
export function exportArchivalToLinkedArtJsonLd(input: {
  id: string;
  title: string;
  creator?: string;
  dateLabel?: string;
  callNumber?: string;
  iiifManifestUrl?: string;
}): string {
  const payload = {
    '@context': 'https://linked.art/ns/v1/linked-art.json',
    id: `https://aniket-pandey1.github.io/nalanda-granthalaya/linked-art/${input.id}`,
    type: 'HumanMadeObject',
    _label: input.title,
    identified_by: [
      { type: 'Name', content: input.title },
      ...(input.callNumber ? [{ type: 'Identifier', content: input.callNumber }] : []),
    ],
    produced_by: {
      type: 'Production',
      timespan: input.dateLabel ? { type: 'TimeSpan', _label: input.dateLabel } : undefined,
      carried_out_by: input.creator ? [{ type: 'Person', _label: input.creator }] : undefined,
    },
    subject_of: input.iiifManifestUrl
      ? [{ id: input.iiifManifestUrl, type: 'InformationObject', conforms_to: [{ id: 'http://iiif.io/api/presentation/3/context.json', type: 'InformationObject' }] }]
      : undefined,
  };
  return JSON.stringify(payload, null, 2);
}

const CULTURAL_PROTOCOL_LABELS: Record<CulturalProtocolTier, string> = {
  Open: 'Open Public Access — Standard Attribution (TK A)',
  CommunityOnly: 'Community Members Only — Signed-in Patron / Researcher Required (Mukurtu Tier 2)',
  ElderApprovalRequired: 'Sacred / Sensitive Heritage — Community Elder & Archivist Approval Required',
  SeasonalRestriction: 'Seasonal Cultural Protocol — Restricted Out-of-Season Viewing',
};

/** Evaluate Mukurtu 4 Ethical Cultural Protocol access gates for a record & viewer role. */
export function evaluateCulturalAccessProtocol(
  tier: CulturalProtocolTier = 'Open',
  role: 'anon' | 'patron' | 'librarian' | 'admin' = 'anon'
): { permitted: boolean; label: string; badgeTone: 'emerald' | 'amber' | 'rose' } {
  const label = CULTURAL_PROTOCOL_LABELS[tier];
  if (tier === 'Open') return { permitted: true, label, badgeTone: 'emerald' };
  if (tier === 'CommunityOnly') {
    return { permitted: role !== 'anon', label, badgeTone: role === 'anon' ? 'amber' : 'emerald' };
  }
  const staff = role === 'librarian' || role === 'admin';
  return { permitted: staff, label, badgeTone: staff ? 'amber' : 'rose' };
}

/** ASHRAE / IFLA Rare Book Vault environmental stability assessment. */
export function evaluateConservationEnvironmentRisk(
  tempC: number,
  rhPct: number
): { grade: 'Optimal' | 'Monitor' | 'Critical'; alert: string } {
  if (tempC >= 16 && tempC <= 22 && rhPct >= 35 && rhPct <= 55) {
    return { grade: 'Optimal', alert: 'Within ASHRAE AA/A paper conservation range (16–22°C, 35–55% RH).' };
  }
  if (rhPct > 65 || tempC > 26) {
    return { grade: 'Critical', alert: `Mold/hydrolysis hazard detected (${tempC}°C, ${rhPct}% RH). Trigger dehumidification.` };
  }
  return { grade: 'Monitor', alert: `Slightly outside ideal vault envelope (${tempC}°C, ${rhPct}% RH); inspect embrittlement.` };
}

/** Extract normalized unique HTTP(S) URLs from scholarly prose, OCR folios, or metadata (Obadage et al., JCDL 2026). */
export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? [];
  const cleaned = matches.map((u) => u.replace(/[.,;:!?]+$/, ''));
  return [...new Set(cleaned)];
}

/** InvenioRDM v14 Post-Publication File Modification Window check. */
export function isWithinPostPublishModificationWindow(
  createdAtIso: string,
  windowDays = 30,
  nowMs = Date.now()
): { allowed: boolean; daysRemaining: number } {
  const createdMs = new Date(createdAtIso).getTime();
  if (Number.isNaN(createdMs)) return { allowed: false, daysRemaining: 0 };
  const elapsedDays = Math.floor((nowMs - createdMs) / 86_400_000);
  const daysRemaining = Math.max(0, windowDays - elapsedDays);
  return { allowed: elapsedDays <= windowDays, daysRemaining };
}

/** InvenioRDM v14 / DataCite compliant Persistent DOI Tombstone notice (Kikkawa & Takaku, TPDL 2025). */
export function buildPersistentDoiTombstone(
  item: Pick<RepositoryItem, 'id' | 'title' | 'doi' | 'authors' | 'publication_year'>,
  reason: string
): string {
  return JSON.stringify(
    {
      schema: 'https://datacite.org/schema/kernel-4/tombstone',
      identifier: item.doi || item.id,
      status: 'Tombstoned (File Withdrawn — Persistent Metadata Retained)',
      tombstonedAt: new Date().toISOString(),
      reason: reason.trim() || 'Withdrawn per institutional editorial or author retraction notice.',
      bibliographicStub: {
        title: item.title,
        creators: item.authors,
        publicationYear: item.publication_year,
      },
    },
    null,
    2
  );
}

export type RagContextStrategy = 'compact' | 'balanced' | 'full_metadata';

export interface RagContextPlan {
  subQueries: string[];
  strategy: RagContextStrategy;
  includedFields: string[];
  prunedFields: string[];
  signalToNoisePct: number;
  packedContextPreview: string;
}

/**
 * Adaptive Metadata-Aware RAG Context Enrichment & LLM Query Decomposer
 * (arXiv:2026 "Metadata, Structure, or Strategy?" & Lu et al., JCDL 2026).
 */
export function decomposeRagQueryAndSelectContext(
  query: string,
  strategy: RagContextStrategy,
  matchedBooks: Book[]
): RagContextPlan {
  const clean = query.trim();
  const subQueries = clean
    .split(/\b(?:and|vs\.?|versus|compare|with)\b|[,;?]/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  const effectiveSubs = subQueries.length > 0 ? subQueries : clean ? [clean] : ['general catalog'];

  const fieldMatrix: Record<RagContextStrategy, { included: string[]; pruned: string[]; snr: number }> = {
    compact: {
      included: ['title', 'authors', 'call_number'],
      pruned: ['synopsis', 'tags', 'concept_tags', 'edition', 'publisher', 'a11y_schema'],
      snr: 94,
    },
    balanced: {
      included: ['title', 'authors', 'pub_year', 'genres', 'concept_tags', 'call_number'],
      pruned: ['publisher', 'edition', 'a11y_schema'],
      snr: 89,
    },
    full_metadata: {
      included: ['title', 'authors', 'pub_year', 'publisher', 'genres', 'concept_tags', 'synopsis', 'isbn_13', 'call_number'],
      pruned: [],
      snr: 71,
    },
  };
  const cfg = fieldMatrix[strategy];
  const packedContextPreview = matchedBooks
    .slice(0, 3)
    .map((b) => {
      if (strategy === 'compact') return `• ${b.title} — ${b.authors.join(', ')} [${b.call_number}]`;
      if (strategy === 'balanced') {
        return `• ${b.title} (${b.pub_year}) | ${b.authors.join(', ')} | Subjects: ${b.genres.join('/')} [${b.call_number}]`;
      }
      return `• ${b.title} (${b.pub_year}, ${b.publisher}) | ISBN ${b.isbn_13 || 'N/A'} | ${b.synopsis.slice(0, 120)}`;
    })
    .join('\n');

  return {
    subQueries: effectiveSubs,
    strategy,
    includedFields: cfg.included,
    prunedFields: cfg.pruned,
    signalToNoisePct: cfg.snr,
    packedContextPreview: packedContextPreview || 'No matching records packed into prompt window.',
  };
}
