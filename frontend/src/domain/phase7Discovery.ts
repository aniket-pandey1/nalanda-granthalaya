import type { EnrichedBook } from './catalogQuery.ts';
import type { BookRelation, Loan, ReferenceTicketCategory } from '../schemas/index.ts';

export interface RedactedQueryResult {
  originalQuery: string;
  redactedQuery: string;
  redactionsCount: number;
  redactedKinds: string[];
}

/**
 * Privacy-Protected GraphRAG Query Redactor (arXiv:2508.08785 ARoG + arXiv:2512.04852 Ask Safely).
 * Strips patron PII (emails, member codes, phone/government IDs) before any prompt reaches external LLM/RAG pipelines,
 * while preserving valid ISBN-13 bibliographic identifiers (978.../979...) and call numbers.
 */
export function redactSensitiveQueryPii(query: string): RedactedQueryResult {
  let out = query;
  const kinds = new Set<string>();
  let count = 0;

  // 1. Emails
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, () => {
    count += 1;
    kinds.add('EMAIL');
    return '[EMAIL_REDACTED]';
  });

  // 2. Library Member Cards (MEM-001, PATRON-123)
  out = out.replace(/\b(?:MEM|PATRON)-\d{2,6}\b/gi, () => {
    count += 1;
    kinds.add('PATRON_ID');
    return '[PATRON_ID_REDACTED]';
  });

  // 3. International / Indian Phone numbers (avoid touching 978/979 ISBN-13 blocks)
  out = out.replace(/(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.startsWith('978') || digits.startsWith('979')) return match;
    count += 1;
    kinds.add('PHONE');
    return '[PHONE_REDACTED]';
  });

  // 4. 12-digit numeric identifiers (e.g., Aadhaar/National IDs, not 13-digit ISBNs)
  out = out.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length === 12) {
      count += 1;
      kinds.add('GOV_ID');
      return '[ID_REDACTED]';
    }
    return match;
  });

  return {
    originalQuery: query,
    redactedQuery: out,
    redactionsCount: count,
    redactedKinds: Array.from(kinds),
  };
}

export interface ColdStartPick {
  item: EnrichedBook;
  score: number;
  coldStartReason: string;
  evidencePaths: string[];
}

/**
 * ColdRAG Dynamic Zero-History Cold-Start Inference (arXiv:2505 ColdRAG pattern).
 * Builds an on-the-fly concept/genre/author/Dewey-prefix bipartite subgraph for titles with zero prior circulation
 * by chaining shared conceptual edges from active holdings, avoiding popularity starvation.
 */
export function buildColdStartGraphPicks(
  catalog: EnrichedBook[],
  loans: Loan[],
  relations: BookRelation[],
  limit = 4
): ColdStartPick[] {
  const loanedBookIds = new Set(loans.map((l) => l.book_id).filter(Boolean));
  const zeroHistory = catalog.filter(
    (entry) =>
      !entry.book.is_archived &&
      !loanedBookIds.has(entry.book.id) &&
      entry.totalBorrowCount === 0
  );

  const activePool =
    catalog.filter((e) => !e.book.is_archived && e.totalBorrowCount > 0).length > 0
      ? catalog.filter((e) => !e.book.is_archived && e.totalBorrowCount > 0)
      : catalog.filter((e) => !e.book.is_archived);

  const picks: ColdStartPick[] = [];
  for (const cand of zeroHistory) {
    const paths: string[] = [];
    let score = cand.book.pda_model === 'PDA_Unowned' ? 1.8 : 1.0;

    const relHit = relations.find(
      (r) => r.source_book_id === cand.book.id || r.target_book_id === cand.book.id
    );
    if (relHit) {
      score += 3.2;
      paths.push(`Direct Knowledge Edge (${relHit.relation_type.replace(/_/g, ' ')})`);
    }

    const candGenres = new Set(cand.book.genres.map((g) => g.toLowerCase()));
    const candDeweyPrefix = (cand.book.call_number ?? '').slice(0, 3);

    for (const anchor of activePool.slice(0, 8)) {
      if (anchor.book.id === cand.book.id) continue;
      const sharedGenre = anchor.book.genres.find((g) => candGenres.has(g.toLowerCase()));
      if (sharedGenre) {
        score += 1.5;
        paths.push(`Bridges "${anchor.book.title.slice(0, 28)}" via ${sharedGenre}`);
        break;
      }
      if (candDeweyPrefix && anchor.book.call_number.startsWith(candDeweyPrefix)) {
        score += 1.1;
        paths.push(`Adjacent Dewey stack ${candDeweyPrefix} with "${anchor.book.title.slice(0, 24)}"`);
        break;
      }
    }

    if (cand.book.digital_url && !cand.book.is_cdl_restricted) {
      score += 0.9;
      paths.push('Open digital full-text access');
    }

    picks.push({
      item: cand,
      score: Number(score.toFixed(2)),
      coldStartReason:
        paths[0] ?? `Newly ingested ${cand.book.genres[0] ?? 'Collection'} title ready for first reader`,
      evidencePaths: paths.length > 0 ? paths : [`Subject node: ${cand.book.genres.join(', ')}`],
    });
  }

  return picks.sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface ReferenceTriageResult {
  category: ReferenceTicketCategory;
  priority: 'Normal' | 'Urgent';
  suggestedBookIds: string[];
  autoTriageNote: string;
}

/**
 * Virtual Reference Desk Automated First-Pass Triage (Code4Lib Chat Reference QA / LibraryH3lp pattern).
 */
export function triageReferenceQuestion(
  subject: string,
  question: string,
  catalog: EnrichedBook[]
): ReferenceTriageResult {
  const combined = `${subject} ${question}`.toLowerCase();

  let category: ReferenceTicketCategory = 'Research Help';
  if (/(where|floor|wing|hours|timing|directions|map|shelf|washroom|printing)/.test(combined)) {
    category = 'Directional';
  } else if (/(login|password|passkey|epub|pdf|opfs|download|error|reader|broken|link|cdl)/.test(combined)) {
    category = 'Technical Access';
  } else if (/(purchase|buy|suggest|interlibrary|ill|delnet|acquire|recommend ordering)/.test(combined)) {
    category = 'Acquisitions / ILL';
  }

  const priority: 'Normal' | 'Urgent' = /(exam|tomorrow|deadline|urgent|stuck|locked|broken)/.test(combined)
    ? 'Urgent'
    : 'Normal';

  const tokens = combined
    .split(/[^a-z0-9\u0900-\u097f]+/i)
    .filter((t) => t.length >= 4);

  const scored = catalog
    .filter((e) => !e.book.is_archived)
    .map((entry) => {
      const blob = `${entry.book.title} ${entry.book.authors.join(' ')} ${entry.book.genres.join(' ')} ${entry.book.synopsis}`.toLowerCase();
      const hits = tokens.filter((tok) => blob.includes(tok)).length;
      return { id: entry.book.id, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3);

  const autoTriageNote = `Auto-triaged as "${category}" (${priority}) with ${scored.length} matched catalog starter guide(s).`;

  return {
    category,
    priority,
    suggestedBookIds: scored.map((s) => s.id),
    autoTriageNote,
  };
}

export interface ShelfWayfindingCoords {
  wingId: 'tech' | 'heritage' | 'stem' | 'digital';
  wingTitle: string;
  floorLabel: string;
  aisleLabel: string;
  bayNumber: string;
  xPct: number;
  yPct: number;
  stepByStep: string[];
}

/**
 * Indoor Wayfinding Shelf Map Calculator (Code4Lib BKFNDr Stack Mapping pattern).
 */
export function deriveShelfWayfindingLocation(
  callNumber: string,
  shelfLocation: string,
  branch?: string
): ShelfWayfindingCoords {
  const combined = `${callNumber} ${shelfLocation} ${branch ?? ''}`.toLowerCase();

  let wingId: ShelfWayfindingCoords['wingId'] = 'heritage';
  let wingTitle = 'Heritage & Humanities Wing';
  let floorLabel = 'Floor 1 · East Atrium';
  let xPct = 70;
  let yPct = 66;

  if (combined.includes('digital') || combined.includes('ebook')) {
    wingId = 'digital';
    wingTitle = 'Digital Commons Terminals & OPFS Pods';
    floorLabel = 'Ground Floor · North Lobby';
    xPct = 26;
    yPct = 28;
  } else if (combined.includes('stem') || combined.includes('500') || combined.includes('510') || combined.includes('calc')) {
    wingId = 'stem';
    wingTitle = 'STEM Annex & Makerspace Lab';
    floorLabel = 'Floor 2 · South Wing';
    xPct = 72;
    yPct = 30;
  } else if (
    combined.includes('tech') ||
    combined.includes('004') ||
    combined.includes('005') ||
    combined.includes('025') ||
    combined.includes('floor 2')
  ) {
    wingId = 'tech';
    wingTitle = 'Technology & Systems Stack Wing';
    floorLabel = 'Floor 2 · West Stacks';
    xPct = 28;
    yPct = 68;
  }

  const bayMatch = shelfLocation.match(/\b([A-Z]\d+)\b/i);
  const bayNumber = bayMatch?.[1]?.toUpperCase() ?? (wingId === 'tech' ? 'A3' : wingId === 'stem' ? 'S2' : 'H1');
  const dewey = callNumber.trim().split(/\s+/)[0] ?? '000';
  const aisleLabel = `Dewey ${dewey} · Aisle ${bayNumber.charAt(0)}`;

  const stepByStep = [
    `Enter ${branch || 'Main Granthalaya'} and take stairs/elevator to ${floorLabel}.`,
    `Follow green signage into the ${wingTitle}.`,
    `Locate ${aisleLabel} (Rack/Bay ${bayNumber}) for spine call number "${callNumber || 'General'}".`,
  ];

  return {
    wingId,
    wingTitle,
    floorLabel,
    aisleLabel,
    bayNumber,
    xPct,
    yPct,
    stepByStep,
  };
}

/**
 * Series Sequencer (Aspen Discovery / Libby / BiblioCommons pattern).
 */
export function computeSeriesNeighbors(
  targetBook: EnrichedBook,
  catalog: EnrichedBook[]
): EnrichedBook[] {
  const sName = targetBook.book.series_name?.trim().toLowerCase();
  if (!sName) return [];
  return catalog
    .filter(
      (entry) =>
        !entry.book.is_archived &&
        (entry.book.series_name ?? '').trim().toLowerCase() === sName
    )
    .sort((a, b) => (a.book.series_position ?? 99) - (b.book.series_position ?? 99));
}
