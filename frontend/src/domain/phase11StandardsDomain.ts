import type { Book, Course, CourseReserveItem, Loan, OralHistory, RepositoryItem } from '../schemas/index.ts';

export interface EdifactSegmentNode {
  tag: string;
  elements: string[];
  meaning: string;
}

/** Koha 26.05 interactive EDIFACT parser converting raw EDIFACT payload into inspectable segment nodes + JSON. */
export function parseEdifactMessageTree(rawEdifact: string): {
  segments: EdifactSegmentNode[];
  lineItemCount: number;
  messageType: string;
  jsonPreview: string;
} {
  const MEANINGS: Record<string, string> = {
    UNH: 'Message Header',
    BGM: 'Beginning of Message / Document ID',
    DTM: 'Document Date/Time',
    NAD: 'Name & Address / Vendor Party',
    CUX: 'Currencies',
    LIN: 'Line Item / Title Entry',
    PIA: 'ISBN / Product Identifier',
    IMD: 'Item Description / Title',
    QTY: 'Ordered Quantity',
    PRI: 'Unit Price',
    MOA: 'Monetary Amount Total',
    UNS: 'Section Control Summary',
    UNT: 'Message Trailer',
  };
  const clean = rawEdifact.replace(/\r?\n/g, '').trim();
  const rawSegs = clean.split("'").map((s) => s.trim()).filter(Boolean);
  const segments: EdifactSegmentNode[] = rawSegs.map((seg) => {
    const parts = seg.split('+');
    const tag = parts[0] ?? 'UNK';
    return {
      tag,
      elements: parts.slice(1),
      meaning: MEANINGS[tag] ?? 'EDIFACT Data Segment',
    };
  });
  const bgm = segments.find((s) => s.tag === 'BGM');
  const messageType = bgm?.elements[0] || 'ORDERS/OSTENQ';
  const lineItemCount = segments.filter((s) => s.tag === 'LIN').length;
  return {
    segments,
    lineItemCount,
    messageType,
    jsonPreview: JSON.stringify({ messageType, lineItemCount, segments }, null, 2),
  };
}

export interface KbartComplianceReport {
  compliant: boolean;
  hasMultimediaTypes: boolean;
  hasTitleUrl: boolean;
  hasCoverageDepth: boolean;
  issues: string[];
  manifestJson: string;
}

/** Validates uploaded KBART TSV against NISO RP-9-2026 (KBART Phase III: multimedia + manifest). */
export function validateKbartRp92026Compliance(rawTsv: string): KbartComplianceReport {
  const lines = rawTsv.trim().split(/\r?\n/).filter(Boolean);
  const header = (lines[0] ?? '').toLowerCase().split('\t');
  const issues: string[] = [];
  if (!header.includes('publication_title')) issues.push('Missing mandatory publication_title column.');
  if (!header.includes('title_url')) issues.push('Missing title_url column.');
  if (!header.includes('coverage_depth')) issues.push('Missing coverage_depth column.');
  const hasMultimediaTypes = header.includes('publication_type') && /audio|video|streaming/i.test(rawTsv);
  if (!header.includes('publication_type')) {
    issues.push('NISO RP-9-2026 recommends publication_type (serial, monograph, audio, video).');
  }
  const manifestJson = JSON.stringify(
    {
      schema: 'NISO-RP-9-2026-KBART-Phase-III',
      rowCount: Math.max(0, lines.length - 1),
      hasMultimediaSupport: hasMultimediaTypes,
      generatedAt: new Date().toISOString(),
    },
    null,
    2
  );
  return {
    compliant: issues.length === 0,
    hasMultimediaTypes,
    hasTitleUrl: header.includes('title_url'),
    hasCoverageDepth: header.includes('coverage_depth'),
    issues,
    manifestJson,
  };
}

/** Inspects book or EPUB HTML/OPF metadata against W3C EPUB Accessibility 1.2 & WCAG 2.2 AA rules. */
export function inspectEpubAccessibility12(
  book: Pick<Book, 'title' | 'a11y_schema' | 'accessibility_features' | 'page_list_count'>,
  sampleHtml = ''
): { conformsTo: string; scorePct: number; passedRules: string[]; missingRules: string[] } {
  const schema = book.a11y_schema ?? {};
  const features = new Set([...(schema.accessibilityFeature ?? []), ...(book.accessibility_features ?? [])]);
  const passedRules: string[] = [];
  const missingRules: string[] = [];

  if (features.size > 0) passedRules.push('Schema.org accessibilityFeature populated');
  else missingRules.push('Declare schema:accessibilityFeature metadata');

  if (schema.accessibilityHazard && schema.accessibilityHazard.length > 0) passedRules.push('Hazard metadata declared');
  else missingRules.push('Declare accessibilityHazard (e.g. none)');

  if ((book.page_list_count ?? 0) > 0 || features.has('pageNavigation')) passedRules.push('Print-to-digital page navigation');
  else missingRules.push('Provide print page-list navigation');

  if (schema.summary && schema.summary.trim().length >= 12) passedRules.push('Plain-language accessibilitySummary present');
  else missingRules.push('Add descriptive accessibilitySummary');

  if (sampleHtml) {
    if (/<main|<nav|role=/.test(sampleHtml)) passedRules.push('ARIA landmarks present in XHTML spine');
    else missingRules.push('Add HTML5 <main>/<nav> landmarks');
  }

  const total = passedRules.length + missingRules.length;
  return {
    conformsTo: schema.conformsTo || 'EPUB Accessibility 1.2 - WCAG 2.2 AA',
    scorePct: Math.round((passedRules.length / Math.max(1, total)) * 100),
    passedRules,
    missingRules,
  };
}

const TORTURED_PHRASE_PATTERNS: Array<{ phrase: string; canonical: string }> = [
  { phrase: 'counterfeit consciousness', canonical: 'artificial intelligence' },
  { phrase: 'profound learning', canonical: 'deep learning' },
  { phrase: 'brain organization', canonical: 'neural network' },
  { phrase: 'arbitrary woodland', canonical: 'random forest' },
  { phrase: 'backing vector machine', canonical: 'support vector machine' },
  { phrase: 'colossal information', canonical: 'big data' },
  { phrase: 'flag to clamor ratio', canonical: 'signal to noise ratio' },
];

export interface ProblematicPaperScreenResult {
  riskScore: number;
  riskTier: 'Clean' | 'ReviewRecommended' | 'HighRisk';
  torturedPhrasesFound: Array<{ phrase: string; canonical: string }>;
  coiFlags: string[];
  retractedRefCount: number;
}

/** Cabanac/Labbé Problematic Paper Screener (PPS) & JCDL 2026 EditorCheck COI pre-deposit audit. */
export function screenProblematicPaperSubmission(input: {
  title: string;
  abstract: string;
  authors: string[];
  editorNames?: string[];
  retractedDoisFound?: number;
}): ProblematicPaperScreenResult {
  const haystack = `${input.title} ${input.abstract}`.toLowerCase();
  const torturedPhrasesFound = TORTURED_PHRASE_PATTERNS.filter((p) => haystack.includes(p.phrase));
  const authorsLower = new Set(input.authors.map((a) => a.trim().toLowerCase()).filter(Boolean));
  const coiFlags = (input.editorNames ?? [])
    .filter((ed) => authorsLower.has(ed.trim().toLowerCase()))
    .map((ed) => `Author-Editor name collision (EditorCheck COI): ${ed}`);
  const retractedRefCount = Math.max(0, input.retractedDoisFound ?? 0);
  const rawScore = torturedPhrasesFound.length * 35 + coiFlags.length * 30 + retractedRefCount * 25;
  const riskScore = Math.min(100, rawScore);
  const riskTier = riskScore >= 50 ? 'HighRisk' : riskScore > 0 ? 'ReviewRecommended' : 'Clean';
  return { riskScore, riskTier, torturedPhrasesFound, coiFlags, retractedRefCount };
}

/** RDA DMP Common Standard v1.2/v1.3 machine-actionable DMP JSON generator with repository DOI backlink. */
export function buildRdaMadmpJson(input: {
  dmpId: string;
  title: string;
  contactName: string;
  contactOrcid?: string;
  funderName: string;
  grantId?: string;
  datasetTitle: string;
  licenseUrl: string;
  repositoryDoi?: string;
}): string {
  const doc = {
    dmp: {
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
      title: input.title,
      language: 'eng',
      dmp_id: { identifier: input.dmpId, type: 'other' },
      contact: {
        name: input.contactName,
        contact_id: input.contactOrcid ? { identifier: input.contactOrcid, type: 'orcid' } : undefined,
      },
      project: [
        {
          title: input.title,
          funding: input.funderName
            ? [
                {
                  name: input.funderName,
                  grant_id: input.grantId ? { identifier: input.grantId, type: 'other' } : undefined,
                  funding_status: 'granted',
                },
              ]
            : [],
        },
      ],
      dataset: [
        {
          title: input.datasetTitle,
          type: 'dataset',
          personal_data: 'no',
          sensitive_data: 'no',
          dataset_id: input.repositoryDoi
            ? { identifier: `https://doi.org/${input.repositoryDoi}`, type: 'doi' }
            : undefined,
          distribution: [
            {
              title: 'Open Repository Release',
              data_access: 'open',
              license: [{ license_ref: input.licenseUrl, start_date: new Date().toISOString().slice(0, 10) }],
            },
          ],
        },
      ],
    },
  };
  return JSON.stringify(doc, null, 2);
}

/** JCDL 2026 GA-Bench IMRaD & Graphical Abstract completeness scorer for theses/preprints. */
export function evaluateImradAndAbstractCoverage(
  abstractText: string,
  hasGraphicalAbstract = false
): { scorePct: number; coveredSections: string[]; missingSections: string[] } {
  const lower = abstractText.toLowerCase();
  const checks: Array<{ section: string; rx: RegExp }> = [
    { section: 'Introduction / Motivation', rx: /\b(motivation|background|problem|objective|introduce|propose)\b/ },
    { section: 'Methods / Architecture', rx: /\b(method|algorithm|pipeline|dataset|architecture|framework|model)\b/ },
    { section: 'Results / Evaluation', rx: /\b(result|experiment|accuracy|score|benchmark|evaluate|outperform|%|latency)\b/ },
    { section: 'Discussion / Impact', rx: /\b(conclud|implication|impact|limitation|future|open-access|reproduc)\b/ },
  ];
  const coveredSections = checks.filter((c) => c.rx.test(lower)).map((c) => c.section);
  const missingSections = checks.filter((c) => !c.rx.test(lower)).map((c) => c.section);
  if (hasGraphicalAbstract) coveredSections.push('Graphical Abstract Figure');
  else missingSections.push('Graphical Abstract Figure');
  const scorePct = Math.round((coveredSections.length / 5) * 100);
  return { scorePct, coveredSections, missingSections };
}

export interface OrkgScientificClaim {
  subject: string;
  predicate: string;
  objectValue: string;
  unit: string;
}

/** Dual-expert structured Markdown/CSV table & prose claim extractor (ORKG / IJDL 2026). */
export function extractScientificTableToOrkgClaims(rawTextOrTable: string, defaultSubject = 'Evaluated System'): OrkgScientificClaim[] {
  const claims: OrkgScientificClaim[] = [];
  const lines = rawTextOrTable.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.includes('|') && !/^[|\s:-]+$/.test(line)) {
      const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 2 && !/^metric|model|system$/i.test(cells[0]!)) {
        const unitMatch = (cells[2] ?? cells[1]!).match(/(%|ms|s|wh|gco2e|f1|bleu|mrr)/i);
        claims.push({
          subject: defaultSubject,
          predicate: cells[0]!,
          objectValue: cells[1]!,
          unit: unitMatch ? unitMatch[1]! : cells[2] ?? 'ratio',
        });
      }
    } else if (/[:=]/.test(line)) {
      const [k, ...rest] = line.split(/[:=]/);
      const val = rest.join('=').trim();
      if (k && val && k.length < 60) {
        const unitMatch = val.match(/(%|ms|wh|gco2e|inr)/i);
        claims.push({ subject: defaultSubject, predicate: k.trim(), objectValue: val, unit: unitMatch?.[1] ?? 'text' });
      }
    }
  }
  return claims.slice(0, 12);
}

/** W3C Verifiable Credentials Data Model 2.0 / 1EdTech OpenBadges 3.0 credential emitter. */
export function issueW3cVerifiableBadgeJsonLd(input: {
  recipientName: string;
  recipientId: string;
  achievementTitle: string;
  description: string;
  criteriaSummary: string;
}): string {
  const vc = {
    '@context': [
      'https://www.w3.org/ns/credentials/v2',
      'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json',
    ],
    id: `urn:uuid:${input.recipientId.slice(0, 8)}-vc-${Date.now()}`,
    type: ['VerifiableCredential', 'OpenBadgeCredential'],
    issuer: {
      id: 'did:web:aniket-pandey1.github.io:nalanda-granthalaya',
      type: ['Profile'],
      name: 'Nalanda Library Commons',
    },
    validFrom: new Date().toISOString(),
    credentialSubject: {
      id: `urn:member:${input.recipientId}`,
      name: input.recipientName,
      type: ['AchievementSubject'],
      achievement: {
        id: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#academic',
        type: ['Achievement'],
        name: input.achievementTitle,
        description: input.description,
        criteria: { narrative: input.criteriaSummary },
      },
    },
  };
  return JSON.stringify(vc, null, 2);
}

/** Builds 1EdTech LTI 1.3 registration JSON + IMS Common Cartridge XML for Canvas / Moodle course reserves. */
export function buildLti13DeepLinkingConfig(
  course: Pick<Course, 'id' | 'course_code' | 'course_title' | 'term' | 'instructor_name'>
): { ltiJson: string; imsccXml: string } {
  const launchUrl = `https://aniket-pandey1.github.io/nalanda-granthalaya/#academic?course=${encodeURIComponent(course.course_code)}`;
  const ltiJson = JSON.stringify(
    {
      title: `Nalanda Course Reserves — ${course.course_code}`,
      description: `${course.course_title} (${course.term}, ${course.instructor_name})`,
      oidc_initiation_url: launchUrl,
      target_link_uri: launchUrl,
      extensions: [
        {
          platform: 'canvas.instructure.com',
          settings: {
            placements: [{ placement: 'link_selection', message_type: 'LtiDeepLinkingRequest', target_link_uri: launchUrl }],
          },
        },
      ],
      public_jwk_url: 'https://aniket-pandey1.github.io/nalanda-granthalaya/.well-known/jwks.json',
    },
    null,
    2
  );
  const imsccXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="nalanda-${course.course_code}" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1">
  <metadata><schema>IMS Common Cartridge</schema><schemaversion>1.3.0</schemaversion></metadata>
  <organizations><organization identifier="org_${course.course_code}"><item identifier="res_main" identifierref="lti_res"><title>${course.course_code}: ${course.course_title}</title></item></organization></organizations>
  <resources><resource identifier="lti_res" type="imsbasiclti_xmlv1p3"><file href="${launchUrl}"/></resource></resources>
</manifest>`;
  return { ltiJson, imsccXml };
}

/** Computes SPARC-aligned OER Textbook Affordability savings and course licensing optimization ranks. */
export function computeOerAffordabilityReport(
  courses: Course[],
  reserveItems: CourseReserveItem[]
): {
  totalStudentSavingsInr: number;
  rows: Array<{ courseCode: string; title: string; students: number; bookCount: number; savingsInr: number }>;
} {
  const rows = courses.map((c) => {
    const items = reserveItems.filter((ri) => ri.course_id === c.id);
    const students = Math.max(10, c.enrolled_students ?? 45);
    const price = Math.max(200, c.commercial_textbook_price ?? 950);
    const savingsInr = items.length > 0 ? students * price : 0;
    return {
      courseCode: c.course_code,
      title: c.course_title,
      students,
      bookCount: items.length,
      savingsInr,
    };
  });
  const totalStudentSavingsInr = rows.reduce((sum, r) => sum + r.savingsInr, 0);
  return { totalStudentSavingsInr, rows: rows.sort((a, b) => b.savingsInr - a.savingsInr) };
}

/** LC Modern MARC (2026) $0/$1 Authority URI enrichment + Homosaurus & OCLC FAST + semantic deduplication. */
export function enrichModernMarcRecord(book: Book): {
  marc245_650Preview: string;
  fastHeadings: string[];
  homosaurusTerms: string[];
  authorityUris: string[];
} {
  const fastHeadings = book.genres.slice(0, 4).map((g) => `${g} (FAST)`);
  const textLower = `${book.title} ${book.synopsis} ${book.genres.join(' ')}`.toLowerCase();
  const homosaurusTerms: string[] = [];
  if (/gender|identity|queer|lgbt|feminis/i.test(textLower)) homosaurusTerms.push('LGBTQ+ literature ‡2 homoit');
  if (/access|disabil|braille|dyslex/i.test(textLower)) homosaurusTerms.push('Accessibility in libraries ‡2 homoit');
  const authorityUris = [
    ...book.authors.map((a) => `https://id.loc.gov/authorities/names/${encodeURIComponent(a.toLowerCase().replace(/\s+/g, '-'))}`),
    ...book.genres.slice(0, 2).map((g) => `https://www.wikidata.org/wiki/Special:Search/${encodeURIComponent(g)}`),
  ];
  const marc650Lines = book.genres
    .slice(0, 3)
    .map((g, idx) => `=650  \\7$a${g}.$2fast$0${authorityUris[idx % authorityUris.length]}`)
    .join('\n');
  return {
    marc245_650Preview: `=100  1\\$a${book.authors[0] ?? 'Unknown'}$0${authorityUris[0] ?? ''}\n=245  10$a${book.title}\n${marc650Lines}`,
    fastHeadings,
    homosaurusTerms,
    authorityUris,
  };
}

export function detectSemanticMarcDuplicates(books: Book[]): Array<{ pairTitle: string; reason: string; bookIds: [string, string] }> {
  const dups: Array<{ pairTitle: string; reason: string; bookIds: [string, string] }> = [];
  for (let i = 0; i < books.length; i += 1) {
    for (let j = i + 1; j < books.length; j += 1) {
      const a = books[i]!;
      const b = books[j]!;
      const normA = a.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const normB = b.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (a.isbn_13 && a.isbn_13 === b.isbn_13) {
        dups.push({ pairTitle: `${a.title} == ${b.title}`, reason: `Exact ISBN-13 (${a.isbn_13})`, bookIds: [a.id, b.id] });
      } else if (normA && normA === normB) {
        dups.push({ pairTitle: `${a.title} ~ ${b.title}`, reason: 'Normalized title match (FRBR candidate)', bookIds: [a.id, b.id] });
      }
    }
  }
  return dups;
}

/** Research Software Citation generator: GitHub CITATION.cff YAML + Schema.org CodeMeta v3 JSON-LD. */
export function buildCitationCffYaml(item: RepositoryItem): string {
  return [
    `cff-version: 1.2.0`,
    `message: "If you use this software/repository artifact, please cite it below."`,
    `title: "${item.title.replace(/"/g, "'")}"`,
    `version: "${item.version_number ?? 1}.0.0"`,
    `date-released: "${item.created_at.slice(0, 10)}"`,
    `doi: "${item.doi}"`,
    `license: "${item.license}"`,
    `authors:`,
    ...item.authors.map((a) => `  - name: "${a.replace(/"/g, "'")}"`),
    ...(item.swhid ? [`identifiers:\n  - type: swh\n    value: "${item.swhid}"`] : []),
  ].join('\n');
}

export function buildCodeMetaJsonLd(item: RepositoryItem): string {
  return JSON.stringify(
    {
      '@context': 'https://w3id.org/codemeta/3.0',
      '@type': 'SoftwareSourceCode',
      name: item.title,
      version: `${item.version_number ?? 1}.0.0`,
      description: item.abstract,
      license: `https://spdx.org/licenses/${encodeURIComponent(item.license)}`,
      identifier: item.swhid || `https://doi.org/${item.doi}`,
      author: item.authors.map((name) => ({ '@type': 'Person', name })),
      funder: item.funder_name ? { '@type': 'Organization', name: item.funder_name } : undefined,
      datePublished: String(item.publication_year),
    },
    null,
    2
  );
}

/** Europeana Data Model (EDM) JSON-LD + LIDO v1.1 XML Exporters + EPF Tier Scorecard. */
export function exportBookToEdmJsonLd(book: Book): string {
  return JSON.stringify(
    {
      '@context': {
        edm: 'http://www.europeana.eu/schemas/edm/',
        ore: 'http://www.openarchives.org/ore/terms/',
        dc: 'http://purl.org/dc/elements/1.1/',
        dcterms: 'http://purl.org/dc/terms/',
      },
      '@graph': [
        {
          '@id': `https://nalanda-library.org/edm/cho/${book.id}`,
          '@type': 'edm:ProvidedCHO',
          'dc:title': { '@value': book.title, '@language': book.language === 'Hindi' ? 'hi' : 'en' },
          'dc:creator': book.authors,
          'dc:subject': book.genres,
          'dcterms:issued': String(book.pub_year),
          'edm:type': 'TEXT',
        },
        {
          '@id': `https://nalanda-library.org/edm/aggregation/${book.id}`,
          '@type': 'ore:Aggregation',
          'edm:aggregatedCHO': { '@id': `https://nalanda-library.org/edm/cho/${book.id}` },
          'edm:provider': 'Nalanda Library Commons',
          'edm:rights': { '@id': 'http://creativecommons.org/licenses/by/4.0/' },
          'edm:isShownBy': book.iiif_manifest_url || book.digital_url || book.cover_url || undefined,
        },
      ],
    },
    null,
    2
  );
}

export function exportArchivalToLidoXml(input: {
  id: string;
  title: string;
  creator: string;
  dateLabel: string;
  extent?: string;
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<lido:lidoWrap xmlns:lido="http://www.lido-schema.org">
  <lido:lido>
    <lido:lidoRecID lido:type="local">${input.id}</lido:lidoRecID>
    <lido:descriptiveMetadata xml:lang="en">
      <lido:objectClassificationWrap><lido:objectWorkTypeWrap><lido:objectWorkType><lido:term>Manuscript / Library Object</lido:term></lido:objectWorkType></lido:objectWorkTypeWrap></lido:objectClassificationWrap>
      <lido:objectIdentificationWrap><lido:titleWrap><lido:titleSet><lido:appellationValue>${input.title}</lido:appellationValue></lido:titleSet></lido:titleWrap></lido:objectIdentificationWrap>
      <lido:eventWrap><lido:eventSet><lido:event><lido:eventType><lido:term>Creation</lido:term></lido:eventType><lido:eventActor><lido:actorInRole><lido:actor><lido:nameActorSet><lido:appellationValue>${input.creator}</lido:appellationValue></lido:nameActorSet></lido:actor></lido:actorInRole></lido:eventActor><lido:eventDate><lido:displayDate>${input.dateLabel}</lido:displayDate></lido:eventDate></lido:event></lido:eventSet></lido:eventWrap>
    </lido:descriptiveMetadata>
  </lido:lido>
</lido:lidoWrap>`;
}

export function scoreEuropeanaPublishingTier(book: Book): {
  contentTier: 'Tier 1' | 'Tier 2' | 'Tier 3' | 'Tier 4';
  metadataTier: 'Tier A' | 'Tier B' | 'Tier C';
  completenessPct: number;
} {
  let contentTier: 'Tier 1' | 'Tier 2' | 'Tier 3' | 'Tier 4' = 'Tier 1';
  if (book.cover_url && book.digital_url) contentTier = 'Tier 4';
  else if (book.iiif_manifest_url || book.digital_url) contentTier = 'Tier 3';
  else if (book.cover_url) contentTier = 'Tier 2';

  let points = 0;
  if (book.title) points += 20;
  if (book.authors.length > 0) points += 20;
  if (book.language) points += 20;
  if (book.genres.length > 0 && book.concept_tags?.length) points += 20;
  if (book.doi || book.lrm_work_uri || book.iiif_manifest_url) points += 20;
  const metadataTier = points >= 80 ? 'Tier C' : points >= 60 ? 'Tier B' : 'Tier A';
  return { contentTier, metadataTier, completenessPct: points };
}

/** Kiwix / OpenZIM Portable Offline Knowledge Pack Manifest Builder for rural campus nodes. */
export function buildKiwixZimManifestJson(books: Book[], oralHistories: OralHistory[] = []): string {
  return JSON.stringify(
    {
      schema: 'openzim-kiwix-hotspot-v1',
      nodeName: 'Nalanda Rural Campus Offline Box',
      generatedAt: new Date().toISOString(),
      zimPacks: [
        { id: 'nalanda_opds_local.zim', title: 'Nalanda Offline Catalog & EPUB Archive', entries: books.length, approxMb: books.length * 4 + 12 },
        { id: 'nalanda_oral_histories.zim', title: 'VTT Oral History Bundle', entries: oralHistories.length, approxMb: Math.max(5, oralHistories.length * 8) },
        { id: 'wikipedia_en_simple_all_maxi.zim', title: 'Simple Wikipedia Offline Pack', entries: 245000, approxMb: 1900 },
      ],
    },
    null,
    2
  );
}

/** Evaluates a 5x5 patron Reading Bingo board against loans and reading logs. */
export interface BingoCellStatus {
  id: string;
  label: string;
  completed: boolean;
}

export function evaluateReadingBingoBoard(
  loans: Loan[],
  books: Book[]
): { completedCount: number; cells: BingoCellStatus[] } {
  const borrowedBookIds = new Set(loans.map((l) => l.book_id));
  const borrowedBooks = books.filter((b) => borrowedBookIds.has(b.id));
  const cells: BingoCellStatus[] = [
    { id: 'b1', label: 'Classic (Published ≤ 1950)', completed: borrowedBooks.some((b) => b.pub_year <= 1950) },
    { id: 'b2', label: 'Hindi or Multilingual Script', completed: borrowedBooks.some((b) => /hindi|sanskrit|marathi|bengali/i.test(b.language)) },
    { id: 'b3', label: 'Open Ebook / Digital Edition', completed: borrowedBooks.some((b) => b.format === 'Ebook' || Boolean(b.digital_url)) },
    { id: 'b4', label: 'Computer Science or Tech', completed: borrowedBooks.some((b) => b.genres.some((g) => /computer|tech|data|java/i.test(g))) },
    { id: 'b5', label: 'Free Choice: Any Returned Book', completed: loans.some((l) => l.status === 'Returned') },
  ];
  return { completedCount: cells.filter((c) => c.completed).length, cells };
}

/** Renders a MARC 541 Donor Endowment Bookplate SVG/HTML certificate string. */
export function buildDonorBookplateCard(bookTitle: string, donorName: string, endowmentFund: string): string {
  return `Bookplate (MARC 541): "${bookTitle}" — Generously presented by ${donorName || 'Library Patron'} via ${endowmentFund || 'Nalanda General Endowment Fund'}.`;
}
