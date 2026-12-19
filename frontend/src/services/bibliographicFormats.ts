import type { Book } from '../schemas/index.ts';

function firstLast(author: string): { first: string; last: string } {
  const parts = author.trim().split(/\s+/);
  if (parts.length <= 1) return { first: '', last: author.trim() };
  return {
    first: parts.slice(0, -1).join(' '),
    last: parts[parts.length - 1] ?? author.trim(),
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an ANSI/NISO Z39.88 OpenURL ContextObject KEV string for COinS `<span class="Z3988" title="...">`,
 * enabling Zotero / Mendeley browser extensions to auto-detect every book in the catalog.
 */
export function buildCoinsTitleAttr(book: Book): string {
  const params = new URLSearchParams();
  params.set('url_ver', 'Z39.88-2004');
  params.set('ctx_ver', 'Z39.88-2004');
  params.set('rft_val_fmt', 'info:ofi/fmt:kev:mtx:book');
  params.set('rft.genre', 'book');
  params.set('rft.btitle', book.title);
  if (book.authors[0]) {
    params.set('rft.au', book.authors[0]);
  }
  if (book.publisher) params.set('rft.pub', book.publisher);
  params.set('rft.date', String(book.pub_year));
  if (book.isbn_13) params.set('rft.isbn', book.isbn_13);
  if (book.doi) params.set('rft_id', `info:doi/${book.doi}`);
  return params.toString();
}

export function exportBookToRis(book: Book): string {
  const lines = [
    'TY  - BOOK',
    `TI  - ${book.title}`,
    ...book.authors.map((a) => `AU  - ${a}`),
    `PY  - ${book.pub_year}`,
    ...(book.publisher ? [`PB  - ${book.publisher}`] : []),
    ...(book.isbn_13 ? [`SN  - ${book.isbn_13}`] : []),
    ...(book.doi ? [`DO  - ${book.doi}`] : []),
    ...(book.edition ? [`ET  - ${book.edition}`] : []),
    ...book.genres.map((g) => `KW  - ${g}`),
    `LA  - ${book.language}`,
    `CN  - ${book.call_number}`,
    ...(book.synopsis ? [`AB  - ${book.synopsis.replace(/\r?\n/g, ' ')}`] : []),
    'ER  - ',
  ];
  return lines.join('\r\n');
}

export function exportBookToBibTeX(book: Book): string {
  const leadLast = firstLast(book.authors[0] ?? 'unknown').last.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'book';
  const titleSlug =
    book.title
      .split(/\s+/)[0]
      ?.replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() ?? 'work';
  const citeKey = `${leadLast}${book.pub_year}${titleSlug}`;
  const safe = (v: string) => v.replace(/[{}]/g, '');

  const fields = [
    `  title = {${safe(book.title)}}`,
    `  author = {${safe(book.authors.join(' and '))}}`,
    `  year = {${book.pub_year}}`,
    book.publisher ? `  publisher = {${safe(book.publisher)}}` : null,
    book.isbn_13 ? `  isbn = {${book.isbn_13}}` : null,
    book.doi ? `  doi = {${book.doi}}` : null,
    book.edition ? `  edition = {${safe(book.edition)}}` : null,
  ].filter(Boolean);

  return `@book{${citeKey},\n${fields.join(',\n')}\n}`;
}

export function exportBookToCslJson(book: Book): string {
  const csl = {
    id: book.id,
    type: 'book',
    title: book.title,
    author: book.authors.map((a) => {
      const { first, last } = firstLast(a);
      return first ? { family: last, given: first } : { literal: a };
    }),
    issued: { 'date-parts': [[book.pub_year]] },
    publisher: book.publisher || undefined,
    ISBN: book.isbn_13 || book.isbn_10 || undefined,
    DOI: book.doi || undefined,
    edition: book.edition || undefined,
    language: book.language,
    'call-number': book.call_number,
    abstract: book.synopsis || undefined,
  };
  return JSON.stringify(csl, null, 2);
}

/**
 * Exports a book to Library of Congress BIBFRAME 2.0 Linked Data JSON-LD (Work + Instance).
 */
export function exportBookToBibframeJsonLd(book: Book, libraryName = 'Nalanda Library'): string {
  const workUri = `urn:nalanda:work:${book.work_group_id || book.id}`;
  const instanceUri = `urn:nalanda:instance:${book.id}`;
  const graph = {
    '@context': {
      bf: 'http://id.loc.gov/ontologies/bibframe/',
      rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    },
    '@graph': [
      {
        '@id': workUri,
        '@type': 'bf:Work',
        'bf:title': { '@type': 'bf:Title', 'bf:mainTitle': book.title },
        'bf:contribution': book.authors.map((a) => ({
          '@type': 'bf:Contribution',
          'bf:agent': { '@type': 'bf:Agent', 'rdfs:label': a },
        })),
        'bf:subject': book.genres.map((g) => ({ '@type': 'bf:Topic', 'rdfs:label': g })),
        'bf:language': { '@type': 'bf:Language', 'rdfs:label': book.language },
        'bf:summary': book.synopsis ? { '@type': 'bf:Summary', 'rdfs:label': book.synopsis } : undefined,
      },
      {
        '@id': instanceUri,
        '@type': 'bf:Instance',
        'bf:instanceOf': { '@id': workUri },
        'bf:title': { '@type': 'bf:Title', 'bf:mainTitle': book.title },
        'bf:editionStatement': book.edition || undefined,
        'bf:provisionActivity': {
          '@type': 'bf:Publication',
          'bf:agent': { '@type': 'bf:Agent', 'rdfs:label': book.publisher || libraryName },
          'bf:date': String(book.pub_year),
        },
        'bf:identifiedBy': [
          book.isbn_13 ? { '@type': 'bf:Isbn', 'rdf:value': book.isbn_13 } : null,
          book.doi ? { '@type': 'bf:Doi', 'rdf:value': book.doi } : null,
        ].filter(Boolean),
        'bf:classification': {
          '@type': 'bf:ClassificationDdc',
          'bf:classificationPortion': book.call_number,
        },
        'bf:media': book.format,
      },
    ],
  };
  return JSON.stringify(graph, null, 2);
}

/**
 * Serializes a catalog book record into strict MARCXML (LOC schema) for ILS interoperability.
 */
export function exportBookToMarcXml(book: Book): string {
  const leadAuthor = book.authors[0] ?? '';
  const datafields: string[] = [];
  if (book.isbn_13) {
    datafields.push(
      `  <datafield tag="020" ind1=" " ind2=" "><subfield code="a">${escapeXml(book.isbn_13)}</subfield></datafield>`
    );
  }
  datafields.push(
    `  <datafield tag="082" ind1="0" ind2="4"><subfield code="a">${escapeXml(book.call_number)}</subfield></datafield>`
  );
  if (leadAuthor) {
    datafields.push(
      `  <datafield tag="100" ind1="1" ind2=" "><subfield code="a">${escapeXml(leadAuthor)}</subfield></datafield>`
    );
  }
  datafields.push(
    `  <datafield tag="245" ind1="1" ind2="0"><subfield code="a">${escapeXml(book.title)}</subfield></datafield>`
  );
  if (book.edition) {
    datafields.push(
      `  <datafield tag="250" ind1=" " ind2=" "><subfield code="a">${escapeXml(book.edition)}</subfield></datafield>`
    );
  }
  datafields.push(
    `  <datafield tag="264" ind1=" " ind2="1"><subfield code="b">${escapeXml(book.publisher || 'Independent')}</subfield><subfield code="c">${book.pub_year}</subfield></datafield>`
  );
  if (book.synopsis) {
    datafields.push(
      `  <datafield tag="520" ind1=" " ind2=" "><subfield code="a">${escapeXml(book.synopsis)}</subfield></datafield>`
    );
  }
  for (const g of book.genres) {
    datafields.push(
      `  <datafield tag="650" ind1=" " ind2="0"><subfield code="a">${escapeXml(g)}</subfield></datafield>`
    );
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<collection xmlns="http://www.loc.gov/MARC21/slim">',
    '<record>',
    '  <leader>00000nam a2200000 i 4500</leader>',
    `  <controlfield tag="001">${escapeXml(book.id)}</controlfield>`,
    ...datafields,
    '</record>',
    '</collection>',
  ].join('\n');
}

export interface ParsedMarcRecord {
  title: string;
  authors: string[];
  isbn_13: string;
  publisher: string;
  pub_year: number;
  call_number: string;
  genres: string[];
  synopsis: string;
  edition: string;
}

/**
 * Parses standard LOC MARCXML `<record>` or `<collection>` XML into catalog form fields.
 */
export function parseMarcXmlRecords(xmlText: string): ParsedMarcRecord[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const records = Array.from(doc.getElementsByTagName('record'));
  if (records.length === 0) return [];

  const getSubfields = (rec: Element, tag: string, code: string): string[] => {
    const dfs = Array.from(rec.getElementsByTagName('datafield'));
    const out: string[] = [];
    for (const df of dfs) {
      if (df.getAttribute('tag') !== tag) continue;
      for (const sf of Array.from(df.getElementsByTagName('subfield'))) {
        if (sf.getAttribute('code') === code && sf.textContent?.trim()) {
          out.push(sf.textContent.trim().replace(/[/:;,]+$/, '').trim());
        }
      }
    }
    return out;
  };

  return records.map((rec) => {
    const titleParts = [
      ...getSubfields(rec, '245', 'a'),
      ...getSubfields(rec, '245', 'b'),
    ];
    const authors = [...getSubfields(rec, '100', 'a'), ...getSubfields(rec, '700', 'a')];
    const isbnRaw = getSubfields(rec, '020', 'a')[0] ?? '';
    const isbnClean = isbnRaw.replace(/[^0-9Xx]/g, '').slice(0, 13);
    const publisher = getSubfields(rec, '264', 'b')[0] ?? getSubfields(rec, '260', 'b')[0] ?? '';
    const yearStr = getSubfields(rec, '264', 'c')[0] ?? getSubfields(rec, '260', 'c')[0] ?? '';
    const yearMatch = yearStr.match(/\d{4}/);
    const pubYear = yearMatch ? Number(yearMatch[0]) : new Date().getFullYear();
    const callNumber =
      [...getSubfields(rec, '082', 'a'), ...getSubfields(rec, '050', 'a')][0] ?? '000.00 GEN';
    const genres = [...getSubfields(rec, '650', 'a')];
    const synopsis = getSubfields(rec, '520', 'a')[0] ?? '';
    const edition = getSubfields(rec, '250', 'a')[0] ?? '';

    return {
      title: titleParts.join(' : ') || 'Untitled MARC Record',
      authors: authors.length > 0 ? authors : ['Unknown Author'],
      isbn_13: isbnClean.length === 13 ? isbnClean : '',
      publisher,
      pub_year: pubYear >= 1000 && pubYear <= 2100 ? pubYear : 2024,
      call_number: callNumber,
      genres: genres.length > 0 ? genres : ['General'],
      synopsis,
      edition,
    };
  });
}
