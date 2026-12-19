import { parseMarcXmlRecords, type ParsedMarcRecord } from './bibliographicFormats.ts';

export interface OpenWorkRecord {
  source: 'OpenAlex' | 'DOAB' | 'DOAJ' | 'Unpaywall';
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  doi: string | null;
  isbn: string | null;
  openAccessUrl: string | null;
  venueOrPublisher: string;
  abstractText: string;
  subjects: string[];
}

function reconstructAbstract(invertedIndex?: Record<string, number[]> | null): string {
  if (!invertedIndex) return '';
  const words: string[] = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words[pos] = token;
    }
  }
  return words.filter(Boolean).join(' ').slice(0, 600);
}

/**
 * Searches OpenAlex works API (free, CORS-enabled, no API key required).
 */
export async function searchOpenAlexWorks(query: string, limit = 6): Promise<OpenWorkRecord[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=${limit}&select=id,title,publication_year,doi,authorships,primary_location,open_access,abstract_inverted_index,concepts`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenAlex request failed (${res.status})`);
  const json = (await res.json()) as {
    results?: Array<{
      id: string;
      title?: string;
      publication_year?: number;
      doi?: string;
      authorships?: Array<{ author?: { display_name?: string } }>;
      primary_location?: { source?: { display_name?: string }; landing_page_url?: string };
      open_access?: { oa_url?: string; is_oa?: boolean };
      abstract_inverted_index?: Record<string, number[]>;
      concepts?: Array<{ display_name?: string }>;
    }>;
  };

  return (json.results ?? []).map((w) => ({
    source: 'OpenAlex',
    id: w.id,
    title: w.title ?? 'Untitled OpenAlex Work',
    authors: (w.authorships ?? []).map((a) => a.author?.display_name ?? '').filter(Boolean),
    year: w.publication_year ?? null,
    doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//, '') : null,
    isbn: null,
    openAccessUrl: w.open_access?.oa_url ?? w.primary_location?.landing_page_url ?? w.doi ?? null,
    venueOrPublisher: w.primary_location?.source?.display_name ?? 'OpenAlex Repository',
    abstractText: reconstructAbstract(w.abstract_inverted_index),
    subjects: (w.concepts ?? []).slice(0, 3).map((c) => c.display_name ?? '').filter(Boolean),
  }));
}

/**
 * Searches Directory of Open Access Books (DOAB) public REST API.
 */
export async function searchDoabBooks(query: string, limit = 6): Promise<OpenWorkRecord[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://directory.doabooks.org/rest/search?query=${encodeURIComponent(q)}&limit=${limit}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`DOAB request failed (${res.status})`);
  const data = (await res.json()) as Array<{
    uuid?: string;
    name?: string;
    handle?: string;
    metadata?: Array<{ key?: string; value?: string }>;
  }>;

  return (Array.isArray(data) ? data : []).slice(0, limit).map((item, idx) => {
    const meta = item.metadata ?? [];
    const getAll = (k: string) => meta.filter((m) => m.key === k).map((m) => m.value ?? '').filter(Boolean);
    const title = getAll('dc.title')[0] ?? item.name ?? 'DOAB Open Monograph';
    const authors = getAll('dc.contributor.author');
    const yearRaw = getAll('dc.date.issued')[0] ?? '';
    const yearMatch = yearRaw.match(/\d{4}/);
    const doi = getAll('dc.identifier.doi')[0] ?? null;
    const isbn = getAll('dc.identifier.isbn')[0]?.replace(/[^0-9Xx]/g, '') ?? null;
    const publisher = getAll('publisher.name')[0] ?? 'DOAB Open Access';
    const abstractText = getAll('dc.description.abstract')[0] ?? '';
    const subjects = getAll('dc.subject').slice(0, 3);
    return {
      source: 'DOAB',
      id: item.uuid ?? item.handle ?? `doab-${idx}`,
      title,
      authors: authors.length > 0 ? authors : ['Open Access Author'],
      year: yearMatch ? Number(yearMatch[0]) : null,
      doi,
      isbn,
      openAccessUrl: item.handle ? `https://library.oapen.org/handle/${item.handle}` : doi ? `https://doi.org/${doi}` : null,
      venueOrPublisher: publisher,
      abstractText: abstractText.slice(0, 600),
      subjects,
    };
  });
}

/**
 * Searches DOAJ Open Access peer-reviewed articles.
 */
export async function searchDoajArticles(query: string, limit = 6): Promise<OpenWorkRecord[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://doaj.org/api/search/articles/${encodeURIComponent(q)}?pageSize=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DOAJ request failed (${res.status})`);
  const json = (await res.json()) as {
    results?: Array<{
      id: string;
      bibjson?: {
        title?: string;
        year?: string;
        abstract?: string;
        author?: Array<{ name?: string }>;
        journal?: { title?: string };
        identifier?: Array<{ type?: string; id?: string }>;
        link?: Array<{ url?: string; type?: string }>;
        keywords?: string[];
      };
    }>;
  };

  return (json.results ?? []).map((r) => {
    const b = r.bibjson ?? {};
    const doi = b.identifier?.find((i) => i.type === 'doi')?.id ?? null;
    const fulltext = b.link?.find((l) => l.type === 'fulltext')?.url ?? b.link?.[0]?.url ?? null;
    return {
      source: 'DOAJ',
      id: r.id,
      title: b.title ?? 'DOAJ Open Article',
      authors: (b.author ?? []).map((a) => a.name ?? '').filter(Boolean),
      year: b.year && /^\d{4}$/.test(b.year) ? Number(b.year) : null,
      doi,
      isbn: null,
      openAccessUrl: fulltext ?? (doi ? `https://doi.org/${doi}` : null),
      venueOrPublisher: b.journal?.title ?? 'DOAJ Open Journal',
      abstractText: (b.abstract ?? '').slice(0, 600),
      subjects: (b.keywords ?? []).slice(0, 3),
    };
  });
}

/**
 * Queries Unpaywall by DOI to check legal Open-Access repository / PDF availability.
 */
export async function lookupUnpaywallDoi(
  doi: string,
  contactEmail = 'library@nalanda.example.org'
): Promise<{ isOa: boolean; bestOaUrl: string | null; license: string | null; journalName: string | null }> {
  const cleanDoi = doi.trim().replace(/^https?:\/\/doi\.org\//, '');
  if (!cleanDoi) return { isOa: false, bestOaUrl: null, license: null, journalName: null };
  const url = `https://api.unpaywall.org/v2/${encodeURIComponent(cleanDoi)}?email=${encodeURIComponent(contactEmail)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Unpaywall lookup failed (${res.status})`);
  const json = (await res.json()) as {
    is_oa?: boolean;
    journal_name?: string;
    best_oa_location?: { url_for_pdf?: string; url?: string; license?: string } | null;
  };
  return {
    isOa: Boolean(json.is_oa),
    bestOaUrl: json.best_oa_location?.url_for_pdf ?? json.best_oa_location?.url ?? null,
    license: json.best_oa_location?.license ?? null,
    journalName: json.journal_name ?? null,
  };
}

/**
 * Queries Library of Congress HTTP SRU 1.1 endpoint returning MARCXML (`lx2.loc.gov:210/LCDB`),
 * allowing standards-compliant MARC copy-cataloging without raw Z39.50 TCP sockets.
 */
export async function searchLibraryOfCongressSru(query: string, maxRecords = 5): Promise<ParsedMarcRecord[]> {
  const clean = query.trim();
  if (!clean) return [];
  const isIsbn = /^[0-9Xx-]{10,17}$/.test(clean);
  const cql = isIsbn ? `bath.isbn="${clean.replace(/-/g, '')}"` : `bath.title="${clean}"`;
  const url = `https://lx2.loc.gov:210/LCDB?version=1.1&operation=searchRetrieve&query=${encodeURIComponent(
    cql
  )}&maximumRecords=${maxRecords}&recordSchema=marcxml`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`LOC SRU request failed (${res.status})`);
  const xmlText = await res.text();
  return parseMarcXmlRecords(xmlText);
}

/**
 * Deep federated lookup links for Indian national consortia (INFLIBNET IndCat, Shodhganga, NDLI, DELNET).
 */
export function buildConsortiaLookupLinks(query: string, isbn?: string | null) {
  const q = encodeURIComponent(isbn?.trim() || query.trim());
  const titleQ = encodeURIComponent(query.trim());
  return {
    ndliUrl: `https://ndl.iitkgp.ac.in/se_search?key=${titleQ}`,
    indcatUrl: `https://indcat.inflibnet.ac.in/index.php/search?q=${q}&type=book`,
    shodhgangaUrl: `https://shodhganga.inflibnet.ac.in/simple-search?query=${titleQ}`,
    delnetUrl: `https://delnet.in/`,
    locSruUrl: `https://lx2.loc.gov:210/LCDB?version=1.1&operation=searchRetrieve&query=bath.title%3D%22${titleQ}%22&maximumRecords=5&recordSchema=marcxml`,
  };
}
