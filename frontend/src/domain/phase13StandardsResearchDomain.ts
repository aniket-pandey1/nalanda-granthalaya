import type { Book, RepositoryItem } from '../schemas/index.ts';

/** 1. NISO RP-8-2026 Journal Article Versions (JAV) Lifecycle Stages & JATS Exporter. */
export type NisoJavStage = 'AO' | 'SMUR' | 'AM' | 'P' | 'VoR' | 'CVoR' | 'EVoR';

export const NISO_RP8_2026_JAV_STAGES: Record<
  NisoJavStage,
  { code: NisoJavStage; fullName: string; description: string }
> = {
  AO: { code: 'AO', fullName: "Author's Original", description: 'Preprint prior to formal journal peer review submission.' },
  SMUR: { code: 'SMUR', fullName: 'Submitted Manuscript Under Review', description: 'Under active editorial / peer-review evaluation.' },
  AM: { code: 'AM', fullName: 'Accepted Manuscript', description: 'Peer-reviewed & accepted postprint before publisher typesetting.' },
  P: { code: 'P', fullName: 'Proof', description: 'Copyedited proof awaiting final pagination and release.' },
  VoR: { code: 'VoR', fullName: 'Version of Record', description: 'Fixed, citable canonical scholarly publication.' },
  CVoR: { code: 'CVoR', fullName: 'Corrected Version of Record', description: 'Version of Record updated with erratum / corrigendum notice.' },
  EVoR: { code: 'EVoR', fullName: 'Enhanced Version of Record', description: 'VoR enriched with linked datasets, code, or executable notebooks.' },
};

export function formatJavBadgeLabel(stage?: NisoJavStage): string {
  const info = NISO_RP8_2026_JAV_STAGES[stage ?? 'VoR'] ?? NISO_RP8_2026_JAV_STAGES.VoR;
  return `NISO JAV: ${info.code} (${info.fullName})`;
}

export function buildJatsArticleVersionXml(item: RepositoryItem): string {
  const stage = NISO_RP8_2026_JAV_STAGES[item.jav_stage ?? 'VoR'];
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<article-meta xmlns:ali="http://www.niso.org/schemas/ali/1.0/">`,
    `  <article-id pub-id-type="doi">${item.doi || item.id}</article-id>`,
    `  <title-group><article-title>${item.title.replace(/[<>&]/g, ' ')}</article-title></title-group>`,
    `  <custom-meta-group>`,
    `    <custom-meta>`,
    `      <meta-name>niso-jav-version</meta-name>`,
    `      <meta-value>${stage.code} - ${stage.fullName}</meta-value>`,
    `    </custom-meta>`,
    `  </custom-meta-group>`,
    `</article-meta>`,
  ].join('\n');
}

/** 2. DataCite Metadata Schema 4.6 Exporter (Project, Award, RRID, CSTR, Translation Relations). */
export interface DataCite46Options {
  resourceTypeGeneral?: 'Dataset' | 'Text' | 'Software' | 'Project' | 'Award';
  rrid?: string;
  cstr?: string;
  translationOfDoi?: string;
  translatorName?: string;
}

export function buildDataCite46Xml(item: RepositoryItem, opts: DataCite46Options = {}): string {
  const rType =
    opts.resourceTypeGeneral ??
    (item.item_type === 'Dataset' ? 'Dataset' : item.item_type === 'Report' ? 'Project' : 'Text');
  const rrid = opts.rrid?.trim() || item.datacite_rrid?.trim() || '';
  const cstr = opts.cstr?.trim() || item.datacite_cstr?.trim() || '';
  const transDoi = opts.translationOfDoi?.trim() || '';
  const translator = opts.translatorName?.trim() || '';

  const relatedLines: string[] = [];
  if (rrid) {
    relatedLines.push(
      `    <relatedIdentifier relatedIdentifierType="RRID" relationType="References">${rrid}</relatedIdentifier>`
    );
  }
  if (cstr) {
    relatedLines.push(
      `    <relatedIdentifier relatedIdentifierType="CSTR" relationType="IsIdenticalTo">${cstr}</relatedIdentifier>`
    );
  }
  if (transDoi) {
    relatedLines.push(
      `    <relatedIdentifier relatedIdentifierType="DOI" relationType="IsTranslationOf">${transDoi}</relatedIdentifier>`
    );
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<resource xmlns="http://datacite.org/schema/kernel-4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://datacite.org/schema/kernel-4 http://schema.datacite.org/meta/kernel-4.6/metadata.xsd">`,
    `  <identifier identifierType="DOI">${item.doi || `10.5281/nalanda.${item.id.slice(0, 8)}`}</identifier>`,
    `  <creators>`,
    ...item.authors.map((a) => `    <creator><creatorName>${a.replace(/[<>&]/g, ' ')}</creatorName></creator>`),
    `  </creators>`,
    `  <titles><title>${item.title.replace(/[<>&]/g, ' ')}</title></titles>`,
    `  <publisher>Nalanda Open Repository</publisher>`,
    `  <publicationYear>${item.publication_year}</publicationYear>`,
    `  <resourceType resourceTypeGeneral="${rType}">${item.item_type}</resourceType>`,
    ...(translator
      ? [
          `  <contributors>`,
          `    <contributor contributorType="Translator"><contributorName>${translator}</contributorName></contributor>`,
          `  </contributors>`,
        ]
      : []),
    ...(relatedLines.length > 0 ? [`  <relatedIdentifiers>`, ...relatedLines, `  </relatedIdentifiers>`] : []),
    `</resource>`,
  ].join('\n');
}

/** 3. Frictionless Data Package (datapackage.json) + FAIR Digital Object (FDO) PID Kernel Record. */
export function buildFrictionlessDataPackageJson(item: RepositoryItem): string {
  const pkg = {
    $schema: 'https://datapackage.org/profiles/2.0/datapackage.json',
    name: `nalanda-${item.id.slice(0, 8)}`,
    title: item.title,
    description: item.abstract,
    version: `${item.version_number ?? 1}.0.0`,
    licenses: [{ name: item.license || 'CC-BY-4.0' }],
    contributors: item.authors.map((name) => ({ title: name, role: 'author' })),
    resources: [
      {
        name: item.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32) || 'primary_artifact',
        path: item.file_url || `https://aniket-pandey1.github.io/nalanda-granthalaya/#academic`,
        mediatype: item.item_type === 'Dataset' ? 'text/csv' : 'application/pdf',
        hash: item.swhid || `sha256:${item.id.replace(/-/g, '')}`,
      },
    ],
  };
  return JSON.stringify(pkg, null, 2);
}

export function buildFairDigitalObjectRecord(item: RepositoryItem): string {
  const fdo = {
    fdoSpecVersion: 'FDO-Forum-2026-1.0',
    stapCompliance: ['Sovereignty', 'Transparency', 'Accountability', 'Persistence'],
    pid: item.doi ? `https://doi.org/${item.doi}` : `urn:fdo:nalanda:${item.id}`,
    pidKernelInformation: {
      digitalObjectType: item.item_type === 'Dataset' ? '21.T11148/dataset' : '21.T11148/scholarly-work',
      profile: 'https://fairdo.org/profiles/core-2026',
      dateCreated: item.created_at,
      checksumAlgorithm: 'SHA-256',
      checksumValue: item.id.replace(/-/g, ''),
      licenseSpdx: item.license || 'CC-BY-4.0',
      javLifecycleStage: item.jav_stage ?? 'VoR',
    },
    bitstreamLocation: item.file_url || 'https://aniket-pandey1.github.io/nalanda-granthalaya/#academic',
    metadataRecord: {
      title: item.title,
      department: item.department,
      rorId: item.ror_id || null,
    },
  };
  return JSON.stringify(fdo, null, 2);
}

/** 4. Code4Lib Issue 62 Lib-Static Minimal-Computing Standalone HTML Edition Builder. */
export function buildLibStaticArchivalHtml(input: {
  title: string;
  authors: string[];
  year: number | string;
  identifier: string;
  summary: string;
  citationLine: string;
}): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return [
    `<!DOCTYPE html>`,
    `<html lang="en">`,
    `<head>`,
    `  <meta charset="utf-8" />`,
    `  <meta name="viewport" content="width=device-width,initial-scale=1" />`,
    `  <title>${esc(input.title)} — Nalanda Lib-Static Edition</title>`,
    `  <meta name="DC.title" content="${esc(input.title)}" />`,
    ...input.authors.map((a) => `  <meta name="DC.creator" content="${esc(a)}" />`),
    `  <meta name="DC.date" content="${esc(String(input.year))}" />`,
    `  <meta name="DC.identifier" content="${esc(input.identifier)}" />`,
    `  <style>body{max-width:44rem;margin:2.5rem auto;padding:0 1rem;font-family:Georgia,serif;line-height:1.6;color:#1c1917;background:#faf8f5}header{border-bottom:2px solid #064e3b;padding-bottom:1rem;margin-bottom:1.5rem}code{background:#e7e5e4;padding:.15rem .35rem;border-radius:4px}</style>`,
    `</head>`,
    `<body>`,
    `  <header>`,
    `    <small>Lib-Static Minimal Computing Documentary Edition · Zero External Runtime Dependencies</small>`,
    `    <h1>${esc(input.title)}</h1>`,
    `    <p><strong>Authors:</strong> ${esc(input.authors.join(', '))} · <strong>Year:</strong> ${esc(String(input.year))}</p>`,
    `    <p><code>${esc(input.identifier)}</code></p>`,
    `  </header>`,
    `  <main><p>${esc(input.summary)}</p></main>`,
    `  <footer><hr /><p><small>Cite as: ${esc(input.citationLine)}</small></p></footer>`,
    `</body>`,
    `</html>`,
  ].join('\n');
}

/** 5. Code4Lib Issue 60 Unstructured Citation Text -> Machine-Readable BibTeX Extractor. */
export function parsePlainCitationsToBibtex(rawCitations: string): {
  entriesCount: number;
  bibtex: string;
} {
  const lines = rawCitations
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 8);
  const blocks = lines.map((line, idx) => {
    const yearMatch = line.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : '2026';
    const doiMatch = line.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
    const quotedTitle = line.match(/[“"]([^”"]+)[”"]/);
    const segments = line.split('.').map((s) => s.trim()).filter(Boolean);
    const rawAuthor = segments[0]?.replace(/\(\d{4}\)/g, '').trim() || `Scholar${idx + 1}`;
    const firstSurname = rawAuthor.split(/[\s,]+/).find((w) => w.length > 2)?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ref';
    const title = quotedTitle?.[1] ?? segments[1] ?? line.slice(0, 80);
    const key = `${firstSurname}${year}_${idx + 1}`;
    const isBook = /\b(press|ed\.|edition|handbook|isbn|monograph)\b/i.test(line);
    return [
      `@${isBook ? 'book' : 'article'}{${key},`,
      `  author = {${rawAuthor}},`,
      `  title = {${title}},`,
      `  year = {${year}},`,
      ...(doiMatch ? [`  doi = {${doiMatch[0]}},`] : []),
      `  note = {Extracted via Code4Lib-60 structured citation parser}`,
      `}`,
    ].join('\n');
  });
  return { entriesCount: blocks.length, bibtex: blocks.join('\n\n') };
}

/** 6. IFLA ISBDM (ISBD for Manifestation) Profile Builder & Conformance Checker. */
export interface IsbdmManifestationProfile {
  statementOfTitleAndResponsibility: string;
  carrierCategory: string;
  extentStatement: string;
  intendedAudience: string;
  mandatoryElementsPresent: number;
  isbdmCompliant: boolean;
}

export function buildIsbdmManifestationRecord(book: Book): IsbdmManifestationProfile {
  const titleStmt =
    book.isbdm_statement?.trim() ||
    `${book.title} / ${book.authors.join('; ')}${book.edition ? ` — ${book.edition}` : ''}`;
  const carrierCategory =
    book.format === 'Audiobook'
      ? 'audio :: spoken word resource'
      : book.format === 'Ebook' || Boolean(book.digital_url)
        ? 'computer :: online resource'
        : 'unmediated :: volume';
  const extentStatement =
    book.audio_duration_minutes && book.audio_duration_minutes > 0
      ? `1 audio resource (${book.audio_duration_minutes} min)`
      : book.page_list_count && book.page_list_count > 0
        ? `1 volume (${book.page_list_count} pages)`
        : '1 volume / digital manifestation';
  const checks = [
    Boolean(book.title.trim()),
    book.authors.length > 0,
    Boolean(book.publisher.trim() || book.pub_year),
    Boolean(book.call_number.trim()),
  ];
  const mandatoryElementsPresent = checks.filter(Boolean).length;
  return {
    statementOfTitleAndResponsibility: titleStmt,
    carrierCategory,
    extentStatement,
    intendedAudience: book.reading_level ?? 'General',
    mandatoryElementsPresent,
    isbdmCompliant: mandatoryElementsPresent >= 4,
  };
}

/** 13. Course Reading List CLA / Fair-Dealing Copyright Compliance Evaluator (10% or 1 Chapter Rule). */
export function evaluateCourseExcerptCompliance(
  totalBookPages: number,
  excerptPages: number,
  chaptersRequested: number
): {
  extentPct: number;
  withinTenPercent: boolean;
  withinSingleChapter: boolean;
  compliant: boolean;
  determination: string;
} {
  const safeTotal = Math.max(1, totalBookPages);
  const extentPct = Number(((Math.max(0, excerptPages) / safeTotal) * 100).toFixed(1));
  const withinTenPercent = extentPct <= 10;
  const withinSingleChapter = chaptersRequested <= 1;
  const compliant = withinTenPercent || withinSingleChapter;
  return {
    extentPct,
    withinTenPercent,
    withinSingleChapter,
    compliant,
    determination: compliant
      ? `Permitted under Fair-Dealing / CLA (${extentPct}% of work, ${chaptersRequested} chapter(s)).`
      : `Exceeds CLA Fair-Dealing cap (${extentPct}% across ${chaptersRequested} chapters); transactional license required.`,
  };
}

/** 16b. InvenioRDM v14 GeoJSON Gazetteer Spatial Bounds & Preview Extractor. */
export function buildGeoJsonSpatialPreview(rawGeoJson: string): {
  valid: boolean;
  featureCount: number;
  bboxLabel: string;
  centroid: [number, number] | null;
  normalizedPoints: Array<{ x: number; y: number }>;
} {
  try {
    const parsed = JSON.parse(rawGeoJson) as {
      type?: string;
      features?: Array<{ geometry?: { coordinates?: unknown } }>;
      geometry?: { coordinates?: unknown };
      coordinates?: unknown;
    };
    const coords: Array<[number, number]> = [];
    const walk = (node: unknown) => {
      if (!Array.isArray(node)) return;
      if (node.length >= 2 && typeof node[0] === 'number' && typeof node[1] === 'number') {
        coords.push([node[0], node[1]]);
        return;
      }
      for (const child of node) walk(child);
    };
    if (Array.isArray(parsed.features)) {
      parsed.features.forEach((f) => walk(f.geometry?.coordinates));
    } else if (parsed.geometry) {
      walk(parsed.geometry.coordinates);
    } else if (parsed.coordinates) {
      walk(parsed.coordinates);
    }
    if (coords.length === 0) {
      return { valid: false, featureCount: 0, bboxLabel: 'No coordinates found', centroid: null, normalizedPoints: [] };
    }
    const minLon = Math.min(...coords.map((c) => c[0]));
    const maxLon = Math.max(...coords.map((c) => c[0]));
    const minLat = Math.min(...coords.map((c) => c[1]));
    const maxLat = Math.max(...coords.map((c) => c[1]));
    const spanLon = Math.max(0.01, maxLon - minLon);
    const spanLat = Math.max(0.01, maxLat - minLat);
    return {
      valid: true,
      featureCount: parsed.features?.length ?? 1,
      bboxLabel: `[${minLon.toFixed(2)}, ${minLat.toFixed(2)}] → [${maxLon.toFixed(2)}, ${maxLat.toFixed(2)}]`,
      centroid: [Number(((minLon + maxLon) / 2).toFixed(3)), Number(((minLat + maxLat) / 2).toFixed(3))],
      normalizedPoints: coords.slice(0, 24).map(([lon, lat]) => ({
        x: Math.round(((lon - minLon) / spanLon) * 180 + 10),
        y: Math.round((1 - (lat - minLat) / spanLat) * 80 + 10),
      })),
    };
  } catch {
    return { valid: false, featureCount: 0, bboxLabel: 'Invalid GeoJSON payload', centroid: null, normalizedPoints: [] };
  }
}
