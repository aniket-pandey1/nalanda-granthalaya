import type { EnrichedBook } from './catalogQuery.ts';
import type {
  LibraryHoliday,
  PreservationObject,
  RepositoryItem,
} from '../schemas/index.ts';
import { addDays, diffDays, toISODate } from './dateUtils.ts';
import type { CatalogFilterState } from './catalogQuery.ts';

/**
 * Checks whether a service point is closed on a given date based on exact holiday dates,
 * annual recurring dates (MM-DD), or weekly closure rules (e.g. Sunday = 0).
 */
export function isLibraryClosedOnDate(
  dateIso: string,
  branch: string,
  holidays: LibraryHoliday[] = []
): boolean {
  const cleanDate = toISODate(dateIso);
  const mmdd = cleanDate.slice(5);
  const [y, m, d] = cleanDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  const branchLower = (branch || 'All').trim().toLowerCase();

  return holidays.some((h) => {
    const hBranch = (h.branch || 'All').trim().toLowerCase();
    const branchMatch = hBranch === 'all' || hBranch === branchLower;
    if (!branchMatch) return false;
    if (h.closed_weekday !== null && h.closed_weekday !== undefined && h.closed_weekday === weekday) {
      return true;
    }
    if (h.holiday_date === cleanDate) return true;
    return h.is_recurring_yearly && h.holiday_date.slice(5) === mmdd;
  });
}

/**
 * FOLIO / Koha Holiday Calendar adjustment: rolls a loan due date forward
 * to the next open service day (capped at 14 days to guarantee termination).
 */
export function adjustDueDateForHolidays(
  baseDueDateIso: string,
  branch: string,
  holidays: LibraryHoliday[] = []
): string {
  let candidate = toISODate(baseDueDateIso);
  for (let i = 0; i < 14; i += 1) {
    if (!isLibraryClosedOnDate(candidate, branch, holidays)) {
      return candidate;
    }
    candidate = addDays(candidate, 1);
  }
  return candidate;
}

/**
 * Counts only open operating days elapsed past `dueDateIso` up to `asOfDateIso`
 * so patrons are never charged late fines for days the library was closed.
 */
export function countOpenLateDays(
  dueDateIso: string,
  asOfDateIso: string,
  branch: string,
  holidays: LibraryHoliday[] = []
): number {
  const totalCalendarLate = Math.max(0, diffDays(asOfDateIso, dueDateIso));
  if (totalCalendarLate === 0 || holidays.length === 0) {
    return totalCalendarLate;
  }
  let openDays = 0;
  for (let offset = 1; offset <= totalCalendarLate; offset += 1) {
    const probe = addDays(dueDateIso, offset);
    if (!isLibraryClosedOnDate(probe, branch, holidays)) {
      openDays += 1;
    }
  }
  return openDays;
}

export interface CitationVerificationResult {
  status: 'Exact' | 'Minor' | 'Major' | 'Unverified';
  matchedId?: string;
  matchedSource: 'local_catalog' | 'repository' | 'external_doi' | 'none';
  matchedTitle?: string;
  notes: string[];
}

/**
 * CiteCheck / CheckIfExist Offline Deterministic Metadata Verifier (arXiv 2026).
 * Cross-checks title, DOI/ISBN, author surname, and year against catalog holdings & repository deposits
 * to detect fabricated or drifting citations using `Exact` / `Minor` / `Major` / `Unverified` tiers.
 */
export function verifyCitationClaimAgainstCatalog(
  citation: {
    doi?: string;
    isbn?: string;
    title: string;
    author?: string;
    year?: number;
  },
  catalog: EnrichedBook[],
  repoItems: RepositoryItem[] = []
): CitationVerificationResult {
  const cleanDoi = (citation.doi ?? '').trim().toLowerCase().replace(/^https?:\/\/doi\.org\//, '');
  const cleanIsbn = (citation.isbn ?? '').replace(/[^0-9xX]/g, '').toLowerCase();
  const cleanTitle = citation.title.trim().toLowerCase();
  const cleanAuthor = (citation.author ?? '').trim().toLowerCase();

  // Check Institutional Repository first if DOI present or repo title matches
  const repoMatch = repoItems.find(
    (r) =>
      (cleanDoi && r.doi.trim().toLowerCase() === cleanDoi) ||
      (cleanTitle.length >= 6 && r.title.toLowerCase().includes(cleanTitle))
  );
  if (repoMatch) {
    const notes: string[] = [];
    let mismatchCount = 0;
    if (cleanAuthor && !repoMatch.authors.some((a) => a.toLowerCase().includes(cleanAuthor))) {
      mismatchCount += 1;
      notes.push(`Author mismatch (expected subset of ${repoMatch.authors.join(', ')})`);
    }
    if (citation.year && Math.abs(citation.year - repoMatch.publication_year) > 1) {
      mismatchCount += 1;
      notes.push(`Year mismatch (repository record: ${repoMatch.publication_year})`);
    }
    return {
      status: mismatchCount === 0 ? 'Exact' : mismatchCount === 1 ? 'Minor' : 'Major',
      matchedId: repoMatch.id,
      matchedSource: 'repository',
      matchedTitle: repoMatch.title,
      notes: notes.length ? notes : ['Verified against Institutional Repository DOI & metadata'],
    };
  }

  // Check Physical/Digital Catalog holdings
  const bookMatch = catalog.find(
    (e) =>
      (cleanIsbn && (e.book.isbn_13.replace(/[^0-9xX]/g, '').toLowerCase() === cleanIsbn || (e.book.isbn_10 ?? '').replace(/[^0-9xX]/g, '').toLowerCase() === cleanIsbn)) ||
      (cleanDoi && (e.book.doi ?? '').trim().toLowerCase() === cleanDoi) ||
      (cleanTitle.length >= 5 && e.book.title.toLowerCase().includes(cleanTitle))
  );
  if (bookMatch) {
    const b = bookMatch.book;
    const notes: string[] = [];
    let mismatches = 0;
    if (cleanAuthor && !b.authors.some((a) => a.toLowerCase().includes(cleanAuthor))) {
      mismatches += 1;
      notes.push(`Author mismatch (catalog lists ${b.authors.join(', ')})`);
    }
    if (citation.year && Math.abs(citation.year - b.pub_year) > 2) {
      mismatches += 1;
      notes.push(`Publication year differs (catalog lists ${b.pub_year})`);
    }
    return {
      status: mismatches === 0 ? 'Exact' : mismatches === 1 ? 'Minor' : 'Major',
      matchedId: b.id,
      matchedSource: 'local_catalog',
      matchedTitle: b.title,
      notes: notes.length ? notes : ['Verified verbatim against catalog holding'],
    };
  }

  return {
    status: 'Unverified',
    matchedSource: 'none',
    notes: ['No matching local catalog record or DOI in institutional corpus; run live Crossref/OpenAlex check.'],
  };
}

/**
 * CiteGuard-RAG Deterministic Code-Side Verification (arXiv 2026).
 * Verifies every RAG-emitted citation ID exists in the active verified catalog before rendering.
 */
export function verifyRagGroundedCitations(
  citedBookIds: string[],
  catalog: EnrichedBook[]
): { validIds: string[]; missingIds: string[]; faithfulnessScore: number } {
  const validSet = new Set(catalog.filter((e) => !e.book.is_archived).map((e) => e.book.id));
  const validIds: string[] = [];
  const missingIds: string[] = [];
  for (const id of citedBookIds) {
    if (validSet.has(id)) validIds.push(id);
    else missingIds.push(id);
  }
  const total = citedBookIds.length;
  const faithfulnessScore = total === 0 ? 100 : Math.round((validIds.length / total) * 100);
  return { validIds, missingIds, faithfulnessScore };
}

export interface ConversationalCritiqueState {
  turnCount: number;
  seedGenres: string[];
  excludedGenres: string[];
  preferredPace?: 'Slow' | 'Medium' | 'Fast';
  shorterPreferred?: boolean;
  indianHeritageBoost?: boolean;
  maxYear?: number;
  freeTextCritique: string;
}

export interface ConversationalTurnResult {
  promptQuestion: string;
  critiquesApplied: string[];
  recommendations: Array<{
    item: EnrichedBook;
    score: number;
    rationale: string;
  }>;
}

/**
 * Multi-Turn Conversational Book Advisor with Natural-Language Critiquing & FairDiverse Debiasing
 * (arXiv 2025-2026 Entropy Elicitation & SIGIR FairDiverse patterns).
 */
export function runConversationalCritiqueTurn(
  state: ConversationalCritiqueState,
  catalog: EnrichedBook[]
): ConversationalTurnResult {
  const q = state.freeTextCritique.toLowerCase();
  const applied: string[] = [];
  let pace = state.preferredPace;
  let shorter = Boolean(state.shorterPreferred);
  let heritageBoost = Boolean(state.indianHeritageBoost);
  const excluded = new Set(state.excludedGenres.map((g) => g.toLowerCase()));
  const boostedGenres = new Set(state.seedGenres.map((g) => g.toLowerCase()));

  if (/(fast|quick|brisk|engaging)/.test(q)) {
    pace = 'Fast';
    applied.push('Pace -> Fast');
  } else if (/(slow|deep|reflective|meditative)/.test(q)) {
    pace = 'Slow';
    applied.push('Pace -> Slow');
  }
  if (/(short|brief|concise|light|weekend)/.test(q)) {
    shorter = true;
    applied.push('Prefer concise page length');
  }
  if (/(indian|sanskrit|hindi|tamil|bengali|classic|heritage)/.test(q)) {
    heritageBoost = true;
    applied.push('Boost Indic & classical heritage');
  }
  if (/(no fiction|non-fiction|nonfiction|technical|engineering|exam|gate|upsc)/.test(q)) {
    excluded.add('fiction');
    boostedGenres.add('computer science');
    boostedGenres.add('distributed systems');
    applied.push('Filter toward non-fiction / technical scholarship');
  }
  if (/(less technical|story|novel|literature)/.test(q)) {
    excluded.add('distributed systems');
    boostedGenres.add('fiction');
    boostedGenres.add('classics');
    applied.push('Shift toward narrative & literary works');
  }

  const scored = catalog
    .filter((entry) => !entry.book.is_archived)
    .filter((entry) => !entry.book.genres.some((g) => excluded.has(g.toLowerCase())))
    .map((entry) => {
      const b = entry.book;
      let score = 1.0;
      const reasons: string[] = [];

      if (b.genres.some((g) => boostedGenres.has(g.toLowerCase()))) {
        score += 2.2;
        reasons.push(`Matches preferred domain (${b.genres[0]})`);
      }
      if (pace && b.pace === pace) {
        score += 1.6;
        reasons.push(`${pace} reading pace`);
      }
      const pages = b.page_list_count ?? 0;
      if (shorter && ((pages > 0 && pages <= 320) || b.pace === 'Fast')) {
        score += 1.4;
        reasons.push(pages > 0 ? `Concise (${pages} pp.)` : 'Concise / quick read');
      }
      if (heritageBoost && (b.language !== 'English' || (b.tk_labels ?? []).length > 0 || /indian|india|godaan|arthashastra|malgudi/i.test(`${b.title} ${b.synopsis}`))) {
        score += 1.9;
        reasons.push('Indic heritage resonance');
      }
      if (state.maxYear && b.pub_year > state.maxYear) {
        score -= 1.0;
      }
      const queryTokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
      const blob = `${b.title} ${b.authors.join(' ')} ${b.genres.join(' ')} ${b.synopsis} ${(b.mood_tags ?? []).join(' ')}`.toLowerCase();
      const hits = queryTokens.filter((t) => blob.includes(t)).length;
      if (hits > 0) {
        score += hits * 0.9;
        reasons.push(`Matches ${hits} critique term(s)`);
      }
      // FairDiverse mild penalty on high popularity so diverse/under-borrowed authors surface cleanly
      score -= Math.min(0.6, entry.totalBorrowCount * 0.08);
      if (reasons.length === 0) {
        reasons.push(`Cross-genre discovery pick (${b.genres[0] ?? 'Collection'})`);
      }
      return { item: entry, score: Number(score.toFixed(2)), rationale: reasons.join(' · ') };
    })
    .sort((a, b) => b.score - a.score);

  // Author/Genre diversity cap (SIGIR FairDiverse intra-list diversification)
  const diversePicks: typeof scored = [];
  const seenAuthors = new Set<string>();
  for (const cand of scored) {
    const primaryAuthor = (cand.item.book.authors[0] ?? '').toLowerCase();
    if (seenAuthors.has(primaryAuthor) && scored.length > 4) continue;
    seenAuthors.add(primaryAuthor);
    diversePicks.push(cand);
    if (diversePicks.length >= 4) break;
  }

  const promptQuestion =
    state.turnCount % 2 === 0
      ? 'Would you like a faster-paced narrative, concise weekend length, or technical/exam-focused depth?'
      : 'Should I lean further toward Indian heritage works, open-access digital titles, or classic world editions?';

  return {
    promptQuestion,
    critiquesApplied: applied,
    recommendations: diversePicks,
  };
}

export interface FairMaturityCheck {
  code: string;
  label: string;
  category: 'F' | 'A' | 'I' | 'R';
  passed: boolean;
  hint: string;
}

export interface FairMaturityReport {
  scorePct: number;
  grade: 'A' | 'B' | 'C' | 'D';
  breakdown: { F: number; A: number; I: number; R: number };
  checks: FairMaturityCheck[];
}

export function validateSwhid(swhid: string): boolean {
  return /^swh:1:(cnt|dir|rel|rev|snp):[0-9a-f]{40}(;.*)?$/i.test(swhid.trim());
}

/**
 * Automated F-UJI / RDA FAIR Data Maturity Model Evaluator (16 programmatic indicators).
 */
export function evaluateFairMaturityScore(item: RepositoryItem): FairMaturityReport {
  const checks: FairMaturityCheck[] = [
    // Findable (F1-F4)
    { code: 'F1', label: 'Persistent DOI Identifier', category: 'F', passed: /^10\.\d{4,9}\/\S+$/i.test(item.doi.trim()), hint: 'Assign a canonical Crossref/DataCite DOI.' },
    { code: 'F2', label: 'Rich Title & Abstract Metadata', category: 'F', passed: item.title.trim().length > 8 && item.abstract.trim().length >= 30, hint: 'Provide a descriptive scholarly abstract.' },
    { code: 'F3', label: 'ORCID Author Identification', category: 'F', passed: (item.orcid_ids ?? []).some((o) => /^\d{4}-\d{4}-\d{4}-[\dX]{4}$/i.test(o)), hint: 'Link at least one contributor ORCID iD.' },
    { code: 'F4', label: 'ROR Institutional Affiliation', category: 'F', passed: Boolean(item.ror_id && item.ror_id.includes('ror.org')), hint: 'Attach a Research Organization Registry (ROR) URI.' },
    // Accessible (A1-A4)
    { code: 'A1', label: 'Public / Retrievable Artifact URL', category: 'A', passed: /^https?:\/\//i.test(item.file_url.trim()), hint: 'Provide a direct HTTP(S) bitstream or archive URL.' },
    { code: 'A2', label: 'Published Discovery State', category: 'A', passed: item.status === 'Published', hint: 'Complete curator review to publish record metadata.' },
    { code: 'A3', label: 'Explicit Access / Embargo Policy', category: 'A', passed: item.embargo_until === null || item.embargo_until === undefined || Boolean(item.embargo_until), hint: 'Specify open release or explicit embargo lift date.' },
    { code: 'A4', label: 'Community Cultural Protocol Labels', category: 'A', passed: (item.tk_labels ?? []).length > 0 || item.department.trim().length > 0, hint: 'Attach department stewardship or Local Contexts TK labels.' },
    // Interoperable (I1-I4)
    { code: 'I1', label: 'Linked Data Formats (RO-Crate / Signposting)', category: 'I', passed: Boolean(item.id && item.doi), hint: 'Publish DOI & repository ID for RFC 9264 Signposting.' },
    { code: 'I2', label: 'Controlled Document Type Vocabulary', category: 'I', passed: Boolean(item.item_type), hint: 'Classify using standard repository resource types.' },
    { code: 'I3', label: 'SCHOLIX / Reference Cross-Links', category: 'I', passed: (item.scholix_links ?? []).length > 0 || (item.referenced_dois ?? []).length > 0, hint: 'Add SCHOLIX dataset/literature links or cited DOIs.' },
    { code: 'I4', label: 'Supplemental Open Formats (CSV/MD/Code)', category: 'I', passed: (item.supplements ?? []).length > 0 || Boolean(item.swhid && validateSwhid(item.swhid)), hint: 'Attach open supplement bundles or a verified SWHID.' },
    // Reusable (R1-R4)
    { code: 'R1', label: 'SPDX Machine-Readable License', category: 'R', passed: /^(CC-|MIT|Apache|GPL|BSD|ODC)/i.test(item.license.trim()), hint: 'Select an explicit SPDX open license (e.g. CC-BY-4.0).' },
    { code: 'R2', label: 'CRediT Contributor Provenance', category: 'R', passed: (item.credit_roles ?? []).length > 0, hint: 'Document NISO/CRediT roles for each creator.' },
    { code: 'R3', label: 'Software Heritage Code Archive PID', category: 'R', passed: Boolean(item.swhid && validateSwhid(item.swhid)), hint: 'Archive companion code and attach canonical SWHID.' },
    { code: 'R4', label: 'Make Data Count Usage Telemetry', category: 'R', passed: (item.views_count ?? 0) + (item.downloads_count ?? 0) > 0, hint: 'Track transparent MDC view & download metrics.' },
  ];

  const countCat = (cat: 'F' | 'A' | 'I' | 'R') =>
    Math.round((checks.filter((c) => c.category === cat && c.passed).length / 4) * 100);

  const scorePct = Math.round((checks.filter((c) => c.passed).length / checks.length) * 100);
  const grade = scorePct >= 85 ? 'A' : scorePct >= 65 ? 'B' : scorePct >= 45 ? 'C' : 'D';
  return {
    scorePct,
    grade,
    breakdown: {
      F: countCat('F'),
      A: countCat('A'),
      I: countCat('I'),
      R: countCat('R'),
    },
    checks,
  };
}

export interface PronomAssessment {
  puid: string;
  formatName: string;
  risk: 'Low' | 'Watch' | 'At-Risk';
  normalizationTarget: string;
  notes: string;
}

const PRONOM_BY_MIME: Record<string, PronomAssessment> = {
  'application/pdf': {
    puid: 'fmt/18',
    formatName: 'Adobe Portable Document Format (PDF)',
    risk: 'Watch',
    normalizationTarget: 'PDF/A-2b (fmt/477)',
    notes: 'Normalize interactive PDFs to embedded-font PDF/A-2b for 50-year readability.',
  },
  'application/epub+zip': {
    puid: 'fmt/483',
    formatName: 'EPUB 3 Electronic Publication',
    risk: 'Low',
    normalizationTarget: 'EPUB 3 / WCAG A11y Verified',
    notes: 'Open ZIP/XHTML container; preserve accessibility metadata and SMIL overlays.',
  },
  'text/csv': {
    puid: 'x-fmt/18',
    formatName: 'Comma Separated Values (UTF-8)',
    risk: 'Low',
    normalizationTarget: 'CSV-RFC4180 + Frictionless Schema',
    notes: 'Plain-text open preservation format with minimal obsolescence exposure.',
  },
  'application/msword': {
    puid: 'fmt/40',
    formatName: 'Legacy Microsoft Word 97-2003 (.doc)',
    risk: 'At-Risk',
    normalizationTarget: 'PDF/A-2b + ODF (.odt)',
    notes: 'Proprietary binary container; prioritize immediate migration to PDF/A or ODT.',
  },
  'image/tiff': {
    puid: 'fmt/353',
    formatName: 'Tagged Image File Format (Uncompressed TIFF)',
    risk: 'Low',
    normalizationTarget: 'Baseline TIFF / IIIF JP2',
    notes: 'Archival master bitmap standard recommended by Archivematica.',
  },
  'audio/mpeg': {
    puid: 'fmt/134',
    formatName: 'MPEG 1/2 Audio Layer 3 (.mp3)',
    risk: 'Watch',
    normalizationTarget: 'Broadcast Wave (.wav PCM fmt/2)',
    notes: 'Lossy distribution derivative; retain lossless BWF master for oral histories.',
  },
};

/**
 * PRONOM Registry Obsolescence Risk Grader (UK National Archives / Archivematica FPR pattern).
 */
export function assessPreservationFormatRisk(obj: PreservationObject): PronomAssessment {
  const cleanMime = obj.mime_type.trim().toLowerCase();
  return (
    PRONOM_BY_MIME[cleanMime] ?? {
      puid: obj.pronom_puid || 'fmt/unknown',
      formatName: obj.mime_type || 'Unclassified Bitstream',
      risk: 'At-Risk',
      normalizationTarget: 'OAIS SIP Migration Review (DROID)',
      notes: 'Unrecognized MIME signature; schedule DROID/Siegfried inspection before archival freeze.',
    }
  );
}

/**
 * Code4Lib / UNC Chapel Hill Deep-Facet Crawler Anomaly Guard.
 * Flags robotic multi-facet permutations within a tight window without impeding normal search.
 */
export function detectCrawlerFacetAnomaly(
  filters: CatalogFilterState,
  recentFilterTransitions: number
): { throttled: boolean; activeDepth: number; reason?: string } {
  const activeDepth = [
    filters.genre !== 'all',
    filters.availability !== 'all',
    filters.language !== 'all',
    filters.format !== 'all',
    (filters.branch ?? 'all') !== 'all',
    (filters.mood ?? 'all') !== 'all',
    (filters.pace ?? 'all') !== 'all',
    (filters.examTrack ?? 'all') !== 'all',
    (filters.seriesName ?? 'all') !== 'all',
    (filters.tkLabel ?? 'all') !== 'all',
    filters.yearMin !== null,
    filters.yearMax !== null,
  ].filter(Boolean).length;

  if (activeDepth >= 5 && recentFilterTransitions >= 12) {
    return {
      throttled: true,
      activeDepth,
      reason: `Automated deep-facet permutation guard active (${activeDepth} concurrent facets across ${recentFilterTransitions} rapid queries). Reset filters to browse normally.`,
    };
  }
  return { throttled: false, activeDepth };
}
