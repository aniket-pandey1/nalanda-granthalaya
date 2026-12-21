import type { Book, Course, Member, RepositoryItem } from '../schemas/index.ts';

/** 1. MLCommons Croissant 1.1 AI-Ready Dataset JSON-LD with W3C ODRL & GA4GH DUO Policies. */
export function buildMlCommonsCroissantJsonLd(item: RepositoryItem): string {
  const doc = {
    '@context': {
      '@language': 'en',
      '@vocab': 'https://schema.org/',
      sc: 'https://schema.org/',
      cr: 'http://mlcommons.org/croissant/',
      duo: 'http://purl.obolibrary.org/obo/DUO_',
      odrl: 'http://www.w3.org/ns/odrl/2/',
    },
    '@type': 'sc:Dataset',
    'cr:conformsTo': 'http://mlcommons.org/croissant/1.1',
    name: item.title,
    description: item.abstract,
    license: `https://spdx.org/licenses/${encodeURIComponent(item.license || 'CC-BY-4.0')}`,
    url: item.file_url || `https://aniket-pandey1.github.io/nalanda-granthalaya/#academic`,
    citation: item.doi ? `https://doi.org/${item.doi}` : item.id,
    'duo:dataUseLimitation':
      item.embargo_until || item.takedown_status === 'Embargoed'
        ? 'duo:0000006 (health/medical/biomedical research restricted until embargo lift)'
        : 'duo:0000042 (general research use)',
    'odrl:hasPolicy': {
      '@type': 'odrl:Set',
      'odrl:permission': {
        'odrl:action': 'odrl:use',
        'odrl:target': item.id,
        'odrl:duty':
          !item.embargo_until && item.takedown_status !== 'Embargoed'
            ? 'odrl:attribute'
            : 'odrl:obtainConsent',
      },
    },
    distribution: [
      {
        '@type': 'cr:FileObject',
        '@id': `file-${item.id.slice(0, 8)}`,
        name: `${item.title.slice(0, 40).replace(/[^a-z0-9]+/gi, '_')}.parquet`,
        contentUrl: item.file_url || 'https://aniket-pandey1.github.io/nalanda-granthalaya/#academic',
        encodingFormat: 'application/x-parquet',
        sha256: item.swhid || `sha256:${item.id.replace(/-/g, '')}`,
      },
    ],
    recordSet: [
      {
        '@type': 'cr:RecordSet',
        '@id': 'default_records',
        field: [
          { '@type': 'cr:Field', name: 'title', dataType: 'sc:Text' },
          { '@type': 'cr:Field', name: 'department', dataType: 'sc:Text' },
          { '@type': 'cr:Field', name: 'publication_year', dataType: 'sc:Integer' },
        ],
      },
    ],
  };
  return JSON.stringify(doc, null, 2);
}

/** 2. ANSI/NISO Z39.106 STM Standard Peer Review Terminology 4-Axis Classification. */
export interface StmPeerReviewProfile {
  identityTransparency: string;
  reviewerInteraction: string;
  publishedInformation: string;
  postPubCommenting: string;
}

export const STM_PEER_REVIEW_PRESETS: Record<string, StmPeerReviewProfile> = {
  OpenTransparent: {
    identityTransparency: 'All identities visible',
    reviewerInteraction: 'Reviewers interact directly with authors',
    publishedInformation: 'Review reports & author responses published',
    postPubCommenting: 'Open post-publication commenting',
  },
  DoubleAnonymous: {
    identityTransparency: 'Double anonymized',
    reviewerInteraction: 'Reviewers interact with editor',
    publishedInformation: 'Review summaries only',
    postPubCommenting: 'Moderated post-publication commenting',
  },
  OverlayCommunity: {
    identityTransparency: 'Single anonymized / Community signed',
    reviewerInteraction: 'Preprint server + Overlay journal panel',
    publishedInformation: 'Endorsement decision & COAR Notify receipt published',
    postPubCommenting: 'Open COAR Notify replies',
  },
};

export function formatStmPeerReviewTags(
  existingTags: string[] = [],
  presetKey: keyof typeof STM_PEER_REVIEW_PRESETS = 'OpenTransparent'
): string[] {
  if (existingTags.length >= 4) return existingTags;
  const p = STM_PEER_REVIEW_PRESETS[presetKey] ?? STM_PEER_REVIEW_PRESETS.OpenTransparent!;
  return [
    `Z39.106 Identity: ${p.identityTransparency}`,
    `Z39.106 Interaction: ${p.reviewerInteraction}`,
    `Z39.106 Transparency: ${p.publishedInformation}`,
    `Z39.106 Post-Pub: ${p.postPubCommenting}`,
  ];
}

/** 3. COAR Notify Overlay Journal & Peer Community In Endorsement Receipt Builder. */
export function buildOverlayEndorsementReceipt(
  item: Pick<RepositoryItem, 'id' | 'title' | 'doi'>,
  endorsingJournal: string,
  endorsementSummary: string
): {
  journal: string;
  summary: string;
  endorsedAt: string;
  ldnPayloadJson: string;
} {
  const endorsedAt = new Date().toISOString();
  const ldnPayloadJson = JSON.stringify(
    {
      '@context': ['https://www.w3.org/ns/activitystreams', 'https://coar-notify.net/context.jsonld'],
      id: `urn:uuid:coar-endorse-${item.id.slice(0, 8)}-${Date.now()}`,
      type: ['Announce', 'coar-notify:EndorsementAction'],
      actor: { type: 'Service', name: endorsingJournal },
      object: {
        id: item.doi ? `https://doi.org/${item.doi}` : `https://nalanda-library.org/repo/${item.id}`,
        name: item.title,
      },
      summary: endorsementSummary,
      published: endorsedAt,
    },
    null,
    2
  );
  return { journal: endorsingJournal, summary: endorsementSummary, endorsedAt, ldnPayloadJson };
}

/** 4. DORA / Résumé for Researchers Qualitative Narrative CV Generator. */
export function buildDoraNarrativeCvMarkdown(
  member: Pick<Member, 'full_name' | 'member_code'> | null,
  orcidId: string,
  repoItems: RepositoryItem[],
  courses: Course[] = []
): string {
  const name = member?.full_name ?? 'Nalanda Scholar';
  const openItems = repoItems.filter((r) => r.status === 'Published');
  const softwareItems = openItems.filter((r) => Boolean(r.swhid) || r.item_type === 'Dataset');
  const lines = [
    `# DORA Narrative CV — Résumé for Researchers`,
    `- **Researcher:** ${name} (${orcidId || member?.member_code || 'ORCID Pending'})`,
    `- **Generated:** ${new Date().toISOString().slice(0, 10)} · Aligned with DORA & CoARA Qualitative Assessment`,
    ``,
    `## 1. Contributions to Knowledge & Open Outputs (Zero Journal Impact Factor Reliance)`,
    ...openItems.slice(0, 5).map(
      (r) => `- **${r.title}** (${r.publication_year}, ${r.item_type}) — DOI: ${r.doi || 'Pending'} · FAIR Grade / CRediT roles: ${(r.credit_roles ?? []).flatMap((c) => c.roles).join(', ') || 'Lead Contributor'}`
    ),
    ``,
    `## 2. Software, Datasets & Reproducibility Artifacts`,
    ...(softwareItems.length > 0
      ? softwareItems.map((s) => `- **${s.title}** · Identifier: ${s.swhid || s.doi} · License: ${s.license}`)
      : ['- All data & computational notebooks linked via FAIR Signposting Level 2 & Croissant 1.1 JSON-LD.']),
    ``,
    `## 3. Research Community, Peer Review & Open Education Stewardship`,
    `- Open Educational Courses Supported: ${courses.map((c) => `${c.course_code} (${c.course_title})`).join(', ') || 'Nalanda Open Curriculum'}`,
    `- Active Open Peer Reviews & Editorial Endorsements Logged: ${repoItems.filter((r) => r.peer_review_status === 'Approved').length}`,
  ];
  return lines.join('\n');
}

/** 5. UN SDG (1–17) Semantic Repository Mapper (OSDG.ai / Auckland Pattern). */
export interface UnSdgMatch {
  sdgCode: string;
  sdgTitle: string;
  confidencePct: number;
  matchedTerms: string[];
}

const SDG_RULES: Array<{ code: string; title: string; rx: RegExp }> = [
  { code: 'SDG 3', title: 'Good Health & Well-Being', rx: /\b(health|medical|clinical|disease|accessibility|disability|mental)\b/i },
  { code: 'SDG 4', title: 'Quality Education', rx: /\b(education|pedagogy|curriculum|literacy|oer|textbook|library|learning|student|exam)\b/i },
  { code: 'SDG 5', title: 'Gender Equality', rx: /\b(gender|women|feminis|equality|inclusion)\b/i },
  { code: 'SDG 9', title: 'Industry, Innovation & Infrastructure', rx: /\b(distributed|algorithm|software|database|ai|neural|computing|architecture|digital|cloud|network)\b/i },
  { code: 'SDG 10', title: 'Reduced Inequalities', rx: /\b(indigenous|multilingual|regional|braille|daisy|rural|open access|fairness|bias)\b/i },
  { code: 'SDG 11', title: 'Sustainable Cities & Heritage', rx: /\b(heritage|manuscript|archive|preservation|cultural|museum|history)\b/i },
  { code: 'SDG 13', title: 'Climate Action', rx: /\b(climate|carbon|energy|co2|sustainability|green|ashrae|solar)\b/i },
  { code: 'SDG 16', title: 'Peace, Justice & Strong Institutions', rx: /\b(governance|policy|ethics|privacy|arthashastra|law|statecraft|transparency)\b/i },
];

export function classifyUnSdgGoals(title: string, abstract: string, tags: string[] = []): UnSdgMatch[] {
  const hay = `${title} ${abstract} ${tags.join(' ')}`;
  const matches: UnSdgMatch[] = [];
  for (const rule of SDG_RULES) {
    const found = hay.match(new RegExp(rule.rx.source, 'gi'));
    if (found && found.length > 0) {
      const unique = [...new Set(found.map((t) => t.toLowerCase()))];
      matches.push({
        sdgCode: rule.code,
        sdgTitle: rule.title,
        confidencePct: Math.min(98, 62 + unique.length * 12),
        matchedTerms: unique.slice(0, 4),
      });
    }
  }
  return matches.sort((a, b) => b.confidencePct - a.confidencePct).slice(0, 4);
}

export function summarizeInstitutionalSdgs(
  items: RepositoryItem[],
  books: Book[] = []
): Array<{ sdgCode: string; sdgTitle: string; outputCount: number }> {
  const counts = new Map<string, { title: string; count: number }>();
  for (const item of items) {
    for (const m of classifyUnSdgGoals(item.title, item.abstract, [item.department])) {
      const prev = counts.get(m.sdgCode) ?? { title: m.sdgTitle, count: 0 };
      counts.set(m.sdgCode, { title: prev.title, count: prev.count + 1 });
    }
  }
  for (const b of books) {
    for (const m of classifyUnSdgGoals(b.title, b.synopsis, b.genres)) {
      const prev = counts.get(m.sdgCode) ?? { title: m.sdgTitle, count: 0 };
      counts.set(m.sdgCode, { title: prev.title, count: prev.count + 1 });
    }
  }
  return [...counts.entries()]
    .map(([sdgCode, v]) => ({ sdgCode, sdgTitle: v.title, outputCount: v.count }))
    .sort((a, b) => b.outputCount - a.outputCount);
}

/** 7. CC30k & JCDL 2026 Citation-Context Intent & Sentiment Classifier. */
export type CitationIntentClass = 'MethodUsage' | 'ReplicationSupport' | 'DisputeCritique' | 'Background';

export function analyzeCitationContextSentiment(citationSnippet: string): {
  intent: CitationIntentClass;
  sentiment: 'Positive' | 'Critical' | 'Neutral';
  contributionWeight: number;
  rationale: string;
} {
  const s = citationSnippet.toLowerCase();
  if (/\b(fail|limitation|disagree|outperform|contrast|contradict|flawed|however)\b/.test(s)) {
    return {
      intent: 'DisputeCritique',
      sentiment: 'Critical',
      contributionWeight: 0.75,
      rationale: 'Identifies methodological gap, limitation, or contrasting empirical claim.',
    };
  }
  if (/\b(replicate|confirm|verify|consistent with|reproduce|validate)\b/.test(s)) {
    return {
      intent: 'ReplicationSupport',
      sentiment: 'Positive',
      contributionWeight: 1.0,
      rationale: 'Replicates or directly validates prior methodology/findings.',
    };
  }
  if (/\b(adopt|baseline|pipeline|architecture|implemented using|built upon|extend)\b/.test(s)) {
    return {
      intent: 'MethodUsage',
      sentiment: 'Positive',
      contributionWeight: 0.9,
      rationale: 'Directly applies referenced method, software, or formal protocol.',
    };
  }
  return {
    intent: 'Background',
    sentiment: 'Neutral',
    contributionWeight: 0.45,
    rationale: 'Contextual or literature survey reference without direct methodological reuse.',
  };
}

/** 8. PRISMA 2020 Systematic Review Screening Helper & AI Keyword Inclusion Suggester. */
export interface PrismaScreeningCandidateLike {
  stage: 'Identification' | 'Screening' | 'Eligibility' | 'Included' | 'Excluded';
  exclusion_reason: string;
}

export function computePrisma2020FlowStats(rows: PrismaScreeningCandidateLike[]): {
  identified: number;
  screened: number;
  eligible: number;
  included: number;
  excluded: number;
  topExclusionReasons: string[];
} {
  const identified = rows.length;
  const screened = rows.filter((r) => r.stage !== 'Identification').length;
  const eligible = rows.filter((r) => r.stage === 'Eligibility' || r.stage === 'Included').length;
  const included = rows.filter((r) => r.stage === 'Included').length;
  const excludedRows = rows.filter((r) => r.stage === 'Excluded');
  const reasons = [...new Set(excludedRows.map((r) => r.exclusion_reason.trim()).filter(Boolean))];
  return {
    identified,
    screened,
    eligible,
    included,
    excluded: excludedRows.length,
    topExclusionReasons: reasons.slice(0, 4),
  };
}

export function suggestPrismaInclusionDecision(
  abstractText: string,
  requiredKeywords: string[]
): { recommendedStage: 'Eligibility' | 'Excluded'; matchedKeywords: string[]; confidencePct: number } {
  const lower = abstractText.toLowerCase();
  const cleanReq = requiredKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
  const matched = cleanReq.filter((k) => lower.includes(k));
  const ratio = cleanReq.length > 0 ? matched.length / cleanReq.length : 1;
  return {
    recommendedStage: ratio >= 0.4 ? 'Eligibility' : 'Excluded',
    matchedKeywords: matched,
    confidencePct: Math.round(50 + ratio * 48),
  };
}
