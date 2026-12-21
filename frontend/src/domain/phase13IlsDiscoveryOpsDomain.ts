import type {
  Book,
  CounterUsageReport,
  ErmLicense,
  Loan,
} from '../schemas/index.ts';
import type { LibrarySnapshot } from '../services/libraryService.ts';

/** 8. ECIR / arXiv 2025-2026 RAG Form Bias & Model-Context Alignment Processability Auditor. */
export interface RagFormBiasReport {
  alignmentStyle: 'CompactBullet' | 'SchemaJson' | 'FullAbstract';
  formBiasRisk: 'Low' | 'Moderate' | 'High';
  shortTextSharePct: number;
  syntheticMarkerHits: number;
  rationale: string;
}

export function auditRagFormBiasAndAlignment(
  query: string,
  candidates: Array<Pick<Book, 'id' | 'title' | 'synopsis' | 'tags'>>
): RagFormBiasReport {
  if (candidates.length === 0) {
    return {
      alignmentStyle: 'CompactBullet',
      formBiasRisk: 'Low',
      shortTextSharePct: 0,
      syntheticMarkerHits: 0,
      rationale: 'No candidates retrieved; defaulting to compact factual bullet framing.',
    };
  }
  const shortCount = candidates.filter((c) => (c.synopsis || '').trim().length < 110).length;
  const shortTextSharePct = Math.round((shortCount / candidates.length) * 100);
  const syntheticPattern = /\b(delve into|comprehensive guide|unlock the potential|in conclusion)\b/i;
  const syntheticMarkerHits = candidates.filter((c) => syntheticPattern.test(c.synopsis || '')).length;
  const hasStructuredQuery = /\b(compare|schema|marc|json|cite|isbn|policy)\b/i.test(query);
  const alignmentStyle: RagFormBiasReport['alignmentStyle'] = hasStructuredQuery
    ? 'SchemaJson'
    : shortTextSharePct > 55
      ? 'FullAbstract'
      : 'CompactBullet';
  const formBiasRisk: RagFormBiasReport['formBiasRisk'] =
    shortTextSharePct > 65 || syntheticMarkerHits >= 2
      ? 'High'
      : shortTextSharePct > 35 || syntheticMarkerHits === 1
        ? 'Moderate'
        : 'Low';
  return {
    alignmentStyle,
    formBiasRisk,
    shortTextSharePct,
    syntheticMarkerHits,
    rationale: `Selected ${alignmentStyle} context alignment (${shortTextSharePct}% terse blurbs, ${syntheticMarkerHits} boilerplate hit(s)).`,
  };
}

/** 9. Koha Bug 32773 Multi-Template Fast-Add Cataloging Presets & Evergreen Staff Display Presets. */
export interface FastAddTemplatePreset {
  key: 'textbook_reserve' | 'gov_policy_brief' | 'daisy_audio_kit' | 'reference_vault';
  label: string;
  format: Book['format'];
  genres: string[];
  shelvingHoldPolicy: 'Allow' | 'ReferenceBlocked' | 'StaffOnly';
  inLibraryUseOnly: boolean;
  defaultCallPrefix: string;
  isbdmPrefix: string;
}

export const KOHA_FAST_ADD_TEMPLATES: FastAddTemplatePreset[] = [
  {
    key: 'textbook_reserve',
    label: 'Fast-Add: Course Textbook Reserve',
    format: 'Hardcover',
    genres: ['Computer Science', 'Systems'],
    shelvingHoldPolicy: 'Allow',
    inLibraryUseOnly: false,
    defaultCallPrefix: '005.1 RES',
    isbdmPrefix: 'Course Reserve Edition',
  },
  {
    key: 'gov_policy_brief',
    label: 'Fast-Add: Policy Brief / Gazetted Report',
    format: 'Paperback',
    genres: ['Public Policy', 'Economics'],
    shelvingHoldPolicy: 'Allow',
    inLibraryUseOnly: false,
    defaultCallPrefix: '351.54 GOV',
    isbdmPrefix: 'Government / Institutional Brief',
  },
  {
    key: 'daisy_audio_kit',
    label: 'Fast-Add: Audiobook / DAISY Talking Book',
    format: 'Audiobook',
    genres: ['Classics', 'Literature'],
    shelvingHoldPolicy: 'Allow',
    inLibraryUseOnly: false,
    defaultCallPrefix: 'AUDIO 808',
    isbdmPrefix: 'Audio / DAISY Accessible Edition',
  },
  {
    key: 'reference_vault',
    label: 'Fast-Add: Non-Circulating Reading Room Vault',
    format: 'Reference',
    genres: ['Indology', 'History'],
    shelvingHoldPolicy: 'ReferenceBlocked',
    inLibraryUseOnly: true,
    defaultCallPrefix: 'REF 954',
    isbdmPrefix: 'Archival Reference Manifestation',
  },
];

/** 10. Aspen Discovery Audiobook Duration Tier & Koha HidePatronName Privacy Helper. */
export function classifyAudioDurationTier(
  minutes?: number | null
): 'Quick Listen (<3h)' | 'Standard (3-8h)' | 'Deep Dive (>8h)' | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 180) return 'Quick Listen (<3h)';
  if (minutes <= 480) return 'Standard (3-8h)';
  return 'Deep Dive (>8h)';
}

export function maskPatronNameForSlip(
  fullName: string,
  memberCode: string,
  hidePatronName = false
): string {
  if (!hidePatronName) return fullName;
  const parts = fullName.trim().split(/\s+/);
  const initials = parts.map((p) => `${p[0]?.toUpperCase() ?? '*'}***`).join(' ');
  return `${initials} [${memberCode}] (Privacy Locked)`;
}

/** 11. OPAC Book Bag / Research Cart Exporters (BibTeX + Picklist). */
export function exportCartToBibtexBundle(books: Book[]): string {
  return books
    .map((b, i) => {
      const surname = b.authors[0]?.split(/\s+/).slice(-1)[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'nalanda';
      return [
        `@book{${surname}${b.pub_year}_${i + 1},`,
        `  title = {${b.title}},`,
        `  author = {${b.authors.join(' and ')}},`,
        `  year = {${b.pub_year}},`,
        `  publisher = {${b.publisher || 'Nalanda Collection'}},`,
        ...(b.isbn_13 ? [`  isbn = {${b.isbn_13}},`] : []),
        `  note = {Call Number: ${b.call_number}}`,
        `}`,
      ].join('\n');
    })
    .join('\n\n');
}

export function buildCartCallNumberPicklist(books: Book[]): string {
  return books
    .map((b, idx) => `${idx + 1}. [${b.call_number}] ${b.title} — ${b.authors.join(', ')}`)
    .join('\n');
}

/** 12. Evidence-Based Acquisition (EBA) Usage-to-Purchase Selection Optimizer. */
export interface EbaSelectionCandidate {
  bookId: string;
  title: string;
  estimatedUnitCostInr: number;
  usageEvents: number;
  costPerUseInr: number;
  recommendPurchase: boolean;
}

export function evaluateEbaPoolSelection(
  books: Book[],
  loans: Loan[],
  depositBudgetInr = 25000
): {
  depositBudgetInr: number;
  selectedTotalInr: number;
  candidates: EbaSelectionCandidate[];
} {
  const loanCounts = new Map<string, number>();
  for (const l of loans) {
    loanCounts.set(l.book_id, (loanCounts.get(l.book_id) ?? 0) + 1);
  }
  const ranked = books
    .filter((b) => !b.is_archived)
    .map((b) => {
      const usage = Math.max(1, (loanCounts.get(b.id) ?? 0) + (b.pda_preview_count ?? 0) + (b.in_house_use_count ?? 0));
      const unitCost = b.replacement_cost && b.replacement_cost > 0 ? Math.round(b.replacement_cost) : 1400;
      return {
        bookId: b.id,
        title: b.title,
        estimatedUnitCostInr: unitCost,
        usageEvents: usage,
        costPerUseInr: Math.round(unitCost / usage),
      };
    })
    .sort((a, b) => a.costPerUseInr - b.costPerUseInr);

  let spent = 0;
  const candidates: EbaSelectionCandidate[] = ranked.slice(0, 8).map((c) => {
    const canAfford = spent + c.estimatedUnitCostInr <= depositBudgetInr;
    if (canAfford) spent += c.estimatedUnitCostInr;
    return { ...c, recommendPurchase: canAfford };
  });

  return { depositBudgetInr, selectedTotalInr: spent, candidates };
}

/** 15. Koha 26.05 ERM License Renewal Countdown & Cost-Per-Download Matrix. */
export interface ErmRenewalStatusRow {
  id: string;
  packageName: string;
  vendorName: string;
  endDate: string;
  daysUntilExpiry: number;
  statusTag: 'RenewSoon' | 'PerpetualProtected' | 'Active' | 'Expired';
  costPerRequestInr: number;
}

export function evaluateErmRenewalQueue(
  licenses: ErmLicense[],
  counterReports: CounterUsageReport[],
  todayIso = new Date().toISOString().slice(0, 10)
): ErmRenewalStatusRow[] {
  const totalRequests = Math.max(
    1,
    counterReports.reduce((sum, r) => sum + (r.request_count || 0), 0)
  );
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  return licenses.map((lic) => {
    const endMs = Date.parse(`${lic.end_date}T00:00:00Z`);
    const daysUntilExpiry = Math.round((endMs - todayMs) / 86_400_000);
    const statusTag: ErmRenewalStatusRow['statusTag'] =
      daysUntilExpiry < 0
        ? 'Expired'
        : lic.perpetual_access
          ? 'PerpetualProtected'
          : daysUntilExpiry <= 45
            ? 'RenewSoon'
            : 'Active';
    return {
      id: lic.id,
      packageName: lic.package_name,
      vendorName: lic.vendor_name,
      endDate: lic.end_date,
      daysUntilExpiry,
      statusTag,
      costPerRequestInr: Math.round((lic.annual_cost || 0) / totalRequests),
    };
  });
}

/** 16a. DSpace 9 Matomo-Style Privacy-First Cookieless Analytics Summary. */
export function buildPrivacyFirstAnalyticsSummary(snapshot: Pick<
  LibrarySnapshot,
  'books' | 'loans' | 'repository_items' | 'ill_requests' | 'library_settings'
>): {
  cookieBannerRequired: false;
  totalCatalogEvents: number;
  repositoryViews: number;
  repositoryDownloads: number;
  outboundChannelClicks: number;
  illFulfillmentCount: number;
} {
  const repoItems = snapshot.repository_items ?? [];
  const repositoryViews = repoItems.reduce((s, r) => s + (r.views_count ?? 0), 0);
  const repositoryDownloads = repoItems.reduce((s, r) => s + (r.downloads_count ?? 0), 0);
  const clickStats = snapshot.library_settings.eresource_click_stats ?? {};
  const outboundChannelClicks = Object.values(clickStats).reduce((s, v) => s + Number(v || 0), 0);
  return {
    cookieBannerRequired: false,
    totalCatalogEvents: snapshot.loans.length + repositoryViews + outboundChannelClicks,
    repositoryViews,
    repositoryDownloads,
    outboundChannelClicks,
    illFulfillmentCount: (snapshot.ill_requests ?? []).length,
  };
}
