import type {
  Book,
  BookFormat,
  LibraryHoliday,
  Member,
  RepositoryItem,
} from '../schemas/index.ts';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import { addDays, diffDays, toISODate } from './dateUtils.ts';
import { adjustDueDateForHolidays } from './phase8Governance.ts';

export type CirculationOverrideCode =
  | 'DEBT_WAIVER_PENDING'
  | 'FACULTY_COURTESY'
  | 'COURSE_RESERVE_EXCEPTION'
  | 'GUARDIAN_CONSENT'
  | 'MANUAL_DESK_DISCRETION';

export const CIRCULATION_OVERRIDE_LABELS: Record<CirculationOverrideCode, string> = {
  DEBT_WAIVER_PENDING: 'Pending Fine Waiver / Payment Clearance',
  FACULTY_COURTESY: 'Faculty / Research Extended Courtesy',
  COURSE_RESERVE_EXCEPTION: 'Course Reserve Short-Loan Exception',
  GUARDIAN_CONSENT: 'Household Guarantor Age-Tier Consent',
  MANUAL_DESK_DISCRETION: 'Head Librarian Desk Override',
};

/**
 * Koha 25.05/25.11 Item Recall due-date calculator:
 * Shortens active due date to at most `recallDate + minGuaranteeDays`, rolled past library holidays,
 * and never extends past the existing due date.
 */
export function computeRecalledDueDate(
  currentDueIso: string,
  recallDateIso: string,
  minGuaranteeDays = 3,
  branch = 'Main Branch',
  holidays: LibraryHoliday[] = []
): string {
  const existingDue = toISODate(currentDueIso);
  const guaranteeBase = addDays(toISODate(recallDateIso), Math.max(1, minGuaranteeDays));
  const adjustedTarget = adjustDueDateForHolidays(guaranteeBase, branch, holidays);
  if (diffDays(existingDue, adjustedTarget) <= 0) {
    return existingDue;
  }
  return adjustedTarget;
}

/**
 * Validates Koha Bug 9762 structured circulation override justification requirements.
 */
export function validateOverrideReasonCode(
  code: CirculationOverrideCode,
  reason: string
): { valid: boolean; error?: string } {
  if (!CIRCULATION_OVERRIDE_LABELS[code]) {
    return { valid: false, error: 'Unsupported override reason code.' };
  }
  const clean = reason.trim();
  if (clean.length < 6) {
    return {
      valid: false,
      error: 'Provide at least 6 characters explaining the circulation override.',
    };
  }
  return { valid: true };
}

export interface RevisionFieldDiff {
  field: string;
  label: string;
  previousValue: string;
  currentValue: string;
  status: 'Added' | 'Modified' | 'Unchanged';
}

/**
 * InvenioRDM v13 Compare Revisions diff helper for versioned repository items.
 */
export function diffRepositoryRevisions(
  previousItem: Partial<RepositoryItem>,
  currentItem: Partial<RepositoryItem>
): RevisionFieldDiff[] {
  const fields: Array<{ key: keyof RepositoryItem; label: string }> = [
    { key: 'title', label: 'Title' },
    { key: 'item_type', label: 'Resource Type' },
    { key: 'license', label: 'License' },
    { key: 'doi', label: 'Version DOI' },
    { key: 'concept_doi', label: 'Parent Concept DOI' },
    { key: 'swhid', label: 'Software Heritage SWHID' },
    { key: 'abstract', label: 'Abstract' },
    { key: 'embargo_until', label: 'Embargo Release Date' },
    { key: 'version_notes', label: 'Version Changelog Notes' },
  ];

  return fields.map(({ key, label }) => {
    const prevVal = String(previousItem[key] ?? '').trim();
    const currVal = String(currentItem[key] ?? '').trim();
    let status: RevisionFieldDiff['status'] = 'Unchanged';
    if (!prevVal && currVal) status = 'Added';
    else if (prevVal !== currVal) status = 'Modified';
    return {
      field: String(key),
      label,
      previousValue: prevVal || '—',
      currentValue: currVal || '—',
      status,
    };
  });
}

export interface UnsubJournalInput {
  issn: string;
  title: string;
  annualDownloads: number;
  openAccessSharePct: number;
  postTerminationAccessPct: number;
  aLaCartePriceInr: number;
}

export interface UnsubJournalDecision extends UnsubJournalInput {
  paidUsesRemaining: number;
  illFulfillmentCostInr: number;
  costPerPaidUseInr: number;
  recommendation: 'Keep Individually' | 'Cancel -> Fulfill via OA/ILL';
  projectedSavingVsAlaCarteInr: number;
}

export interface UnsubSimulationSummary {
  bundleAnnualCostInr: number;
  keepListCostInr: number;
  illCostInr: number;
  totalUnbundledCostInr: number;
  netAnnualSavingsInr: number;
  savingsPct: number;
  instantAccessCoveragePct: number;
  decisions: UnsubJournalDecision[];
}

/**
 * OurResearch Unsub Big-Deal cancellation & cost-per-paid-use modeling engine.
 */
export function simulateUnsubBigDealAnalysis(input: {
  bundleAnnualCostInr: number;
  illUnitCostInr: number;
  journals: UnsubJournalInput[];
}): UnsubSimulationSummary {
  const illUnitCost = Math.max(0, input.illUnitCostInr);
  const decisions: UnsubJournalDecision[] = input.journals.map((j) => {
    const oaFactor = Math.min(1, Math.max(0, j.openAccessSharePct / 100));
    const ptaFactor = Math.min(1, Math.max(0, j.postTerminationAccessPct / 100));
    const backfileAndOaRatio = Math.min(0.95, oaFactor + (1 - oaFactor) * ptaFactor * 0.4);
    const paidUsesRemaining = Math.max(0, Math.round(j.annualDownloads * (1 - backfileAndOaRatio)));
    const illFulfillmentCostInr = Math.round(paidUsesRemaining * 0.14 * illUnitCost);
    const costPerPaidUseInr =
      paidUsesRemaining > 0 ? Math.round((j.aLaCartePriceInr / paidUsesRemaining) * 100) / 100 : j.aLaCartePriceInr;
    const keepIndividually = j.aLaCartePriceInr <= illFulfillmentCostInr * 1.15 && paidUsesRemaining > 20;

    return {
      ...j,
      paidUsesRemaining,
      illFulfillmentCostInr,
      costPerPaidUseInr,
      recommendation: keepIndividually ? 'Keep Individually' : 'Cancel -> Fulfill via OA/ILL',
      projectedSavingVsAlaCarteInr: Math.max(0, j.aLaCartePriceInr - illFulfillmentCostInr),
    };
  });

  const keepListCostInr = decisions
    .filter((d) => d.recommendation === 'Keep Individually')
    .reduce((acc, d) => acc + d.aLaCartePriceInr, 0);
  const illCostInr = decisions
    .filter((d) => d.recommendation !== 'Keep Individually')
    .reduce((acc, d) => acc + d.illFulfillmentCostInr, 0);
  const totalUnbundledCostInr = keepListCostInr + illCostInr;
  const netAnnualSavingsInr = Math.max(0, Math.round(input.bundleAnnualCostInr - totalUnbundledCostInr));
  const savingsPct =
    input.bundleAnnualCostInr > 0
      ? Math.round((netAnnualSavingsInr / input.bundleAnnualCostInr) * 100)
      : 0;
  const totalDownloads = input.journals.reduce((acc, j) => acc + Math.max(1, j.annualDownloads), 0);
  const freeOrKeptDownloads = decisions.reduce((acc, d) => {
    if (d.recommendation === 'Keep Individually') return acc + d.annualDownloads;
    return acc + Math.max(0, d.annualDownloads - d.paidUsesRemaining);
  }, 0);

  return {
    bundleAnnualCostInr: input.bundleAnnualCostInr,
    keepListCostInr,
    illCostInr,
    totalUnbundledCostInr,
    netAnnualSavingsInr,
    savingsPct,
    instantAccessCoveragePct: Math.min(100, Math.round((freeOrKeptDownloads / Math.max(1, totalDownloads)) * 100)),
    decisions,
  };
}

export type FieldConfidence = 'High' | 'Medium' | 'Needs Review';

export interface MoleExtractedBookMetadata {
  title: string;
  authors: string[];
  isbn_13: string;
  isbn_10: string;
  publisher: string;
  pub_year: number | null;
  language: string;
  call_number: string;
  genres: string[];
  format_hint: BookFormat;
  confidence: Record<'title' | 'authors' | 'isbn' | 'publisher' | 'year' | 'language', FieldConfidence>;
}

/**
 * Bodleian (2026) & KAUST MOLE Schema-Driven Bibliographic Extractor:
 * Parses raw publisher blurbs, OCR title pages, colophons, or BibTeX snippets into catalog candidates
 * with field-level confidence requiring Librarian-in-the-Loop review before commit.
 */
export function extractStructuredMetadataFromText(rawText: string): MoleExtractedBookMetadata {
  const clean = rawText.replace(/\r\n/g, '\n').trim();
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);

  const isbn13Match = clean.match(/\b(97[89][-\s]?(?:\d[-\s]?){9}\d)\b/);
  const isbn13 = isbn13Match?.[1] ? isbn13Match[1].replace(/[-\s]/g, '') : '';

  const isbn10Match = clean.match(/\b(\d{9}[\dX])\b/);
  const isbn10 = isbn10Match?.[1] ?? '';

  const yearMatch = clean.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
  const pub_year = yearMatch?.[1] ? Number(yearMatch[1]) : null;

  const explicitTitle = clean.match(/(?:title|book)\s*[:=]\s*[{"']?([^"'\n}]+)/i)?.[1]?.trim();
  const title = explicitTitle || lines[0]?.replace(/^title:\s*/i, '').slice(0, 120) || '';

  const explicitAuthor = clean.match(/(?:by|author[s]?)\s*[:=]?\s*([A-Z][^;\n.}]{2,80})/i)?.[1]?.trim();
  const authors = explicitAuthor
    ? explicitAuthor.split(/,|&|\band\b/i).map((a) => a.trim()).filter(Boolean)
    : [];

  const publisherMatch = clean.match(
    /(?:publisher|published by|press|edition)\s*[:=]?\s*([A-Z][A-Za-z0-9 '&-]{2,60})/i
  );
  const publisher = publisherMatch?.[1]?.trim() || '';

  const withoutIsbns = clean
    .replace(/\b97[89][-\s]?(?:\d[-\s]?){9}\d\b/g, ' ')
    .replace(/\b\d{9}[\dX]\b/g, ' ');
  const ddcMatch = withoutIsbns.match(
    /\b(\d{3}(?:\.\d+(?:\s+[A-Z]{2,4})?|\s+[A-Z]{2,4}))\b/
  );
  const call_number = ddcMatch?.[1] ?? '';

  const lower = clean.toLowerCase();
  let language = 'English';
  if (/[\u0900-\u097f]/.test(clean) || /\bhindi\b|\bsanskrit\b/i.test(lower)) language = 'Hindi';
  else if (/[\u0980-\u09ff]/.test(clean) || /\bbengali\b/i.test(lower)) language = 'Bengali';
  else if (/[\u0b80-\u0bff]/.test(clean) || /\btamil\b/i.test(lower)) language = 'Tamil';

  const genres: string[] = [];
  const genreRules: Array<[RegExp, string]> = [
    [/distributed|database|algorithm|computer|software|neural|ai\b|system/i, 'Computer Science'],
    [/india|heritage|constitution|history|arthashastra|history|sanskrit/i, 'History & Polity'],
    [/economics|finance|budget|policy|trade/i, 'Economics'],
    [/novel|fiction|stories|literary|poetry/i, 'Fiction'],
    [/philosophy|ethics|wisdom|yoga/i, 'Philosophy'],
  ];
  for (const [rx, label] of genreRules) {
    if (rx.test(lower)) genres.push(label);
  }
  if (genres.length === 0) genres.push('General Non-Fiction');

  const format_hint: BookFormat = /\bebook\b|\.epub\b|\bpdf\b/i.test(lower)
    ? 'Ebook'
    : /\baudiobook\b|\bnarrated\b/i.test(lower)
      ? 'Audiobook'
      : 'Hardcover';

  return {
    title,
    authors,
    isbn_13: isbn13,
    isbn_10: isbn10,
    publisher,
    pub_year,
    language,
    call_number,
    genres,
    format_hint,
    confidence: {
      title: title.length >= 4 ? (explicitTitle ? 'High' : 'Medium') : 'Needs Review',
      authors: authors.length > 0 ? 'High' : 'Needs Review',
      isbn: isbn13.length === 13 || isbn10.length === 10 ? 'High' : 'Needs Review',
      publisher: publisher ? 'Medium' : 'Needs Review',
      year: pub_year ? 'High' : 'Needs Review',
      language: /[\u0900-\u0dff]/.test(clean) ? 'High' : 'Medium',
    },
  };
}

export interface AgenticHybridRagPlan {
  strategy: 'Vector + BM25 Fast Path' | 'Agentic Multi-Hop GraphRAG' | 'Metadata-Filtered Hybrid';
  selectedMcpTools: string[];
  totalCatalogTools: number;
  estimatedTokenReductionPct: number;
  reasoning: string;
}

/**
 * arXiv:2505.03275 (RAG-MCP) + arXiv:2508.05660 (Agentic Hybrid RAG) dynamic router:
 * Picks the exact subset of catalog MCP tools needed instead of dumping full schemas.
 */
export function routeAgenticHybridRagQuery(query: string): AgenticHybridRagPlan {
  const q = query.trim().toLowerCase();
  const totalCatalogTools = 8;

  if (/\brelate|compare|bridge|influence|prereq|curriculum|path|connect|citation|versus|vs\b/.test(q)) {
    const selected = ['search_catalog', 'traverse_knowledge_graph', 'cite_verified_work'];
    return {
      strategy: 'Agentic Multi-Hop GraphRAG',
      selectedMcpTools: selected,
      totalCatalogTools,
      estimatedTokenReductionPct: Math.round(((totalCatalogTools - selected.length) / totalCatalogTools) * 100),
      reasoning: 'Detected relational/prerequisite reasoning; routed to GraphRAG + verified citation tool subset.',
    };
  }

  if (/\bavailable|shelf|copy|branch|isbn|edition|repo|thesis|doi\b/.test(q)) {
    const selected = ['check_availability', 'search_repository'];
    return {
      strategy: 'Metadata-Filtered Hybrid',
      selectedMcpTools: selected,
      totalCatalogTools,
      estimatedTokenReductionPct: Math.round(((totalCatalogTools - selected.length) / totalCatalogTools) * 100),
      reasoning: 'Detected holding/repository lookup; pruned discovery schemas to live availability & IR tools.',
    };
  }

  const selected = ['search_catalog'];
  return {
    strategy: 'Vector + BM25 Fast Path',
    selectedMcpTools: selected,
    totalCatalogTools,
    estimatedTokenReductionPct: Math.round(((totalCatalogTools - selected.length) / totalCatalogTools) * 100),
    reasoning: 'Topical query routed to lightweight Hybrid RRF vector+BM25 search tool.',
  };
}

export interface BookAccessibilityAuditRow {
  bookId: string;
  title: string;
  format: BookFormat;
  score: number;
  conformsToEaaWcag21: boolean;
  missingCriteria: string[];
  severity: 'Compliant' | 'Warning' | 'Critical';
}

export interface PortfolioAccessibilitySummary {
  totalTitles: number;
  compliantCount: number;
  readinessPct: number;
  eaaDeadlineReady: boolean;
  rows: BookAccessibilityAuditRow[];
}

/**
 * Evaluates catalog readiness against EPUB Accessibility 1.1, EU EAA (2025), and ADA Title II.
 */
export function evaluatePortfolioAccessibilityCompliance(books: Book[]): PortfolioAccessibilitySummary {
  const rows: BookAccessibilityAuditRow[] = books.map((book) => {
    const missing: string[] = [];
    const features = book.a11y_schema?.accessibilityFeature ?? book.accessibility_features ?? [];
    const hazards = book.a11y_schema?.accessibilityHazard ?? [];
    const hazardDeclared = hazards.includes('none') || hazards.includes('noFlashingHazard');
    const summaryText = (book.a11y_schema?.summary ?? '').trim();
    if (!hazardDeclared) missing.push('WCAG Hazard-Free Declaration');
    if (!summaryText) missing.push('Schema.org accessibilitySummary');
    if (features.length === 0) missing.push('EPUB accessibilityFeature array');
    if (book.format === 'Ebook' && !features.some((f) => /navigation|screen-reader|page/i.test(f))) {
      missing.push('Structured Navigation / Page-List Sync');
    }

    const score = Math.max(0, 100 - missing.length * 25);
    const conformsToEaaWcag21 = missing.length === 0;
    const severity: BookAccessibilityAuditRow['severity'] =
      missing.length === 0 ? 'Compliant' : missing.length === 1 ? 'Warning' : 'Critical';

    return {
      bookId: book.id,
      title: book.title,
      format: book.format,
      score,
      conformsToEaaWcag21,
      missingCriteria: missing,
      severity,
    };
  });

  const compliantCount = rows.filter((r) => r.conformsToEaaWcag21).length;
  const readinessPct = rows.length > 0 ? Math.round((compliantCount / rows.length) * 100) : 100;
  return {
    totalTitles: rows.length,
    compliantCount,
    readinessPct,
    eaaDeadlineReady: readinessPct >= 80,
    rows,
  };
}

export interface GreenLibraryMetrics {
  physicalSharedCheckouts: number;
  digitalAndCdlReads: number;
  paperSheetsConserved: number;
  co2KgAvoided: number;
  treesEquivalentSaved: number;
  greenGrade: 'Platinum' | 'Gold' | 'Silver' | 'Emerging';
  sdgAlignment: string[];
}

/**
 * IFLA ENSULIB Green Library Scorecard (zero-PII aggregate resource-sharing impact).
 */
export function evaluateGreenLibraryMetrics(snapshot: {
  loans: Pick<LibrarySnapshot['loans'][number], 'id'>[];
  cdl_loans?: Array<unknown>;
  repository_items?: Array<Pick<RepositoryItem, 'downloads_count' | 'views_count'>>;
  equipment_loans?: Array<unknown>;
}): GreenLibraryMetrics {
  const physicalSharedCheckouts = snapshot.loans.length + (snapshot.equipment_loans?.length ?? 0);
  const irDownloads = (snapshot.repository_items ?? []).reduce(
    (sum, item) => sum + (item.downloads_count ?? 0),
    0
  );
  const digitalAndCdlReads = (snapshot.cdl_loans?.length ?? 0) + irDownloads;

  // Conservative lifecycle estimate: 1 shared library borrow replaces ~0.45 new print copies (~2.1 kg CO2e, 240 sheets/copy)
  const paperSheetsConserved = Math.round(physicalSharedCheckouts * 108 + digitalAndCdlReads * 140);
  const co2KgAvoided =
    Math.round((physicalSharedCheckouts * 0.95 + digitalAndCdlReads * 0.65) * 10) / 10;
  const treesEquivalentSaved = Math.round((paperSheetsConserved / 8333) * 100) / 100;

  const totalActions = physicalSharedCheckouts + digitalAndCdlReads;
  const greenGrade: GreenLibraryMetrics['greenGrade'] =
    totalActions >= 40 ? 'Platinum' : totalActions >= 18 ? 'Gold' : totalActions >= 8 ? 'Silver' : 'Emerging';

  return {
    physicalSharedCheckouts,
    digitalAndCdlReads,
    paperSheetsConserved,
    co2KgAvoided,
    treesEquivalentSaved,
    greenGrade,
    sdgAlignment: [
      'SDG 4: Inclusive Lifelong Education',
      'SDG 12: Responsible Circular Sharing',
      'SDG 13: Climate Carbon Reduction',
      'SDG 16: Open Knowledge Access',
    ],
  };
}

export function buildPatronConsentDefaults(member: Member | null) {
  return [
    {
      purpose: 'email_alerts' as const,
      label: 'Due Date, Hold & Recall Notifications',
      granted: member?.notify_email ?? true,
    },
    {
      purpose: 'reading_history' as const,
      label: 'Retain Returned Loan History for Personal Insights',
      granted: !member?.auto_purge_loan_history,
    },
    {
      purpose: 'personalized_recs' as const,
      label: 'Allow Zero-PII On-Device AI Advisor Reranking',
      granted: true,
    },
    {
      purpose: 'community_directory' as const,
      label: 'Show Public Reader Profile & Reading Badges',
      granted: Boolean(member?.public_profile_enabled),
    },
  ];
}
