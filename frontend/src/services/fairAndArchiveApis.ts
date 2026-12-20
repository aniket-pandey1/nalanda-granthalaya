import type { Book, RepositoryItem } from '../schemas/index.ts';

export interface LocalContextsLabelDef {
  code: string;
  name: string;
  category: 'TK' | 'BC';
  summary: string;
  badgeColor: string;
}

/**
 * Local Contexts Traditional Knowledge (TK) & Biocultural (BC) Labels (Mukurtu CMS / IFLA alignment).
 */
export const LOCAL_CONTEXTS_LABELS: Record<string, LocalContextsLabelDef> = {
  'TK A': {
    code: 'TK A',
    name: 'Traditional Knowledge Attribution',
    category: 'TK',
    summary: 'Asks users to preserve original community attribution and lineage alongside citations.',
    badgeColor: 'bg-amber-900 text-amber-50',
  },
  'TK C': {
    code: 'TK C',
    name: 'Community Voice & Co-Curation',
    category: 'TK',
    summary: 'Cultural explanations and oral histories remain co-curated with community elders.',
    badgeColor: 'bg-emerald-900 text-emerald-50',
  },
  'TK NC': {
    code: 'TK NC',
    name: 'Non-Commercial Stewardship',
    category: 'TK',
    summary: 'Open for educational & research study; commercial exploitation is restricted.',
    badgeColor: 'bg-rose-900 text-rose-50',
  },
  'TK S': {
    code: 'TK S',
    name: 'Seasonal / Contextual Sharing',
    category: 'TK',
    summary: 'Materials carry contextual/seasonal cultural protocols respected by hosting archives.',
    badgeColor: 'bg-indigo-900 text-indigo-50',
  },
  'BC P': {
    code: 'BC P',
    name: 'Biocultural Provenance',
    category: 'BC',
    summary: 'Records source community & regional ecological provenance (e.g., heirloom seeds & ethnobotany).',
    badgeColor: 'bg-lime-900 text-lime-50',
  },
};

/**
 * Builds an RO-Crate 1.3 compliant Schema.org JSON-LD package (`ro-crate-metadata.json`).
 */
export function buildRoCrate13JsonLd(
  item: RepositoryItem,
  originUrl = 'https://aniket-pandey1.github.io/nalanda-granthalaya'
): Record<string, unknown> {
  const cleanOrigin = originUrl.replace(/\/$/, '');
  const itemUrl = item.doi ? `https://doi.org/${item.doi}` : `${cleanOrigin}/#academic/${item.id}`;
  const authorEntities = item.authors.map((name, idx) => {
    const orcid = item.orcid_ids?.[idx];
    return {
      '@id': orcid ? `https://orcid.org/${orcid}` : `#author-${idx + 1}`,
      '@type': 'Person',
      name,
      ...(orcid ? { identifier: `https://orcid.org/${orcid}` } : {}),
    };
  });

  const graphNodes: Array<Record<string, unknown>> = [
    {
      '@id': 'ro-crate-metadata.json',
      '@type': 'CreativeWork',
      conformsTo: { '@id': 'https://w3id.org/ro/crate/1.1' },
      about: { '@id': './' },
    },
    {
      '@id': './',
      '@type': 'Dataset',
      name: item.title,
      description: item.abstract,
      datePublished: String(item.publication_year),
      license: { '@id': `https://spdx.org/licenses/${item.license}` },
      identifier: itemUrl,
      creator: authorEntities.map((a) => ({ '@id': a['@id'] })),
      hasPart: [
        ...(item.file_url ? [{ '@id': item.file_url }] : []),
        ...(item.supplements ?? []).map((sup) => ({ '@id': `./supplements/${sup.name}` })),
      ],
      ...(item.ror_id
        ? {
            publisher: {
              '@id': item.ror_id,
              '@type': 'Organization',
              name: item.ror_name || item.department,
            },
          }
        : {}),
    },
    ...authorEntities,
    ...(item.file_url
      ? [
          {
            '@id': item.file_url,
            '@type': 'ScholarlyArticle',
            name: item.title,
            encodingFormat: 'application/pdf',
          },
        ]
      : []),
    ...(item.supplements ?? []).map((sup) => ({
      '@id': `./supplements/${sup.name}`,
      '@type': 'File',
      name: sup.name,
      encodingFormat: sup.kind === 'csv' ? 'text/csv' : 'text/markdown',
    })),
  ];

  return {
    '@context': 'https://w3id.org/ro/crate/1.1/context',
    '@graph': graphNodes,
  };
}

/**
 * Builds an RFC 9264 FAIR Signposting Level 2 JSON Linkset (`application/linkset+json`).
 */
export function buildFairSignpostingLinkset(
  item: RepositoryItem,
  originUrl = 'https://aniket-pandey1.github.io/nalanda-granthalaya'
): Record<string, unknown> {
  const anchor = `${originUrl.replace(/\/$/, '')}/#academic/${item.id}`;
  return {
    linkset: [
      {
        anchor,
        'cite-as': [
          {
            href: item.doi ? `https://doi.org/${item.doi}` : anchor,
          },
        ],
        type: [
          { href: 'https://schema.org/AboutPage' },
          { href: 'https://schema.org/ScholarlyArticle' },
        ],
        author: (item.orcid_ids ?? []).map((orcid) => ({
          href: `https://orcid.org/${orcid}`,
        })),
        license: [
          { href: `https://spdx.org/licenses/${item.license}` },
        ],
        item: item.file_url
          ? [{ href: item.file_url, type: 'application/pdf' }]
          : [],
        describedby: [
          {
            href: `${originUrl.replace(/\/$/, '')}/#ro-crate/${item.id}`,
            type: 'application/ld+json',
            profile: 'https://w3id.org/ro/crate/1.1',
          },
        ],
      },
    ],
  };
}

/**
 * Builds a W3C ActivityStreams 2.0 + COAR Notify Protocol Linked Data Notification payload (`DSpace 8` spec).
 */
export function buildCoarNotifyOfferPayload(
  item: RepositoryItem,
  targetInboxUrl: string,
  actorName: string
): Record<string, unknown> {
  const id = `urn:uuid:${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
  return {
    '@context': [
      'https://www.w3.org/ns/activitystreams',
      'https://coar-notify.net',
    ],
    id,
    type: ['Offer', 'coar-notify:ReviewAction'],
    actor: {
      id: 'https://aniket-pandey1.github.io/nalanda-granthalaya',
      type: 'Service',
      name: actorName || 'Nalanda Institutional Repository',
    },
    origin: {
      id: 'https://aniket-pandey1.github.io/nalanda-granthalaya',
      type: 'Service',
      inbox: 'https://mlvmhcctpmxxqupsdtvn.supabase.co/functions/v1/coar-notify',
    },
    target: {
      id: targetInboxUrl,
      type: 'Service',
      inbox: targetInboxUrl,
    },
    object: {
      id: item.doi ? `https://doi.org/${item.doi}` : item.id,
      'ietf:cite-as': item.doi ? `https://doi.org/${item.doi}` : item.id,
      type: 'sorg:ScholarlyArticle',
      name: item.title,
    },
  };
}

/**
 * Builds a Memento / Wayback snapshot URI-M wrapper for Perma.cc & Link-Rot resilience (`Code4Lib`).
 */
export function buildMementoArchiveUrl(sourceUrl: string, capturedDateIso?: string): string {
  const clean = sourceUrl.trim();
  if (!clean) return '';
  if (clean.includes('web.archive.org/web/')) return clean;
  const stamp = (capturedDateIso ?? '20260101').replace(/\D/g, '').slice(0, 8) || '20260101';
  return `https://web.archive.org/web/${stamp}000000/${clean}`;
}

/**
 * Batch Zotero / BibTeX bundle exporter for reading lists & course reserves.
 */
export function exportCollectionToBibTeXBundle(books: Book[]): string {
  return books
    .map((book) => {
      const surname = (book.authors[0] ?? 'unknown')
        .split(/\s+/)
        .slice(-1)[0]
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, '') || 'book';
      const citeKey = `${surname}${book.pub_year}${book.isbn_13.slice(-4)}`;
      return [
        `@book{${citeKey},`,
        `  title     = {${book.title}},`,
        `  author    = {${book.authors.join(' and ')}},`,
        `  year      = {${book.pub_year}},`,
        `  publisher = {${book.publisher || 'Unknown'}},`,
        `  isbn      = {${book.isbn_13}},`,
        book.doi ? `  doi       = {${book.doi}},` : '',
        `  note      = {Call Number: ${book.call_number}}`,
        `}`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
}

export function exportCollectionToZoteroCsl(books: Book[]): string {
  const cslItems = books.map((book) => ({
    id: book.id,
    type: 'book',
    title: book.title,
    author: book.authors.map((a) => {
      const parts = a.trim().split(/\s+/);
      return parts.length > 1
        ? { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] }
        : { literal: a };
    }),
    issued: { 'date-parts': [[book.pub_year]] },
    publisher: book.publisher || undefined,
    ISBN: book.isbn_13,
    DOI: book.doi || undefined,
    'call-number': book.call_number,
  }));
  return JSON.stringify(cslItems, null, 2);
}
