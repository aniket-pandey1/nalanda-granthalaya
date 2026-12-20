import { getRuntimeSupabaseConfig } from './supabaseClient.ts';
import type { RepositoryItem } from '../schemas/index.ts';

export interface OpenAlexAuthorWorkDraft {
  openAlexId: string;
  title: string;
  doi: string;
  publicationYear: number;
  authors: string[];
  rorId: string;
  rorName: string;
  funderName: string;
  abstract: string;
  itemType: RepositoryItem['item_type'];
}

function reconstructInvertedAbstract(inv: Record<string, number[]> | null | undefined): string {
  if (!inv || typeof inv !== 'object') return '';
  const words: Array<{ pos: number; word: string }> = [];
  for (const [word, positions] of Object.entries(inv)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) words.push({ pos, word });
  }
  words.sort((a, b) => a.pos - b.pos);
  return words.map((w) => w.word).join(' ').slice(0, 600);
}

/**
 * Query OpenAlex Works API (DSpace 9 / IRINS Publication & CERIF Research Entity Claim Importer).
 */
export async function fetchOpenAlexWorksForClaim(queryOrOrcid: string): Promise<OpenAlexAuthorWorkDraft[]> {
  const q = queryOrOrcid.trim();
  if (!q) return [];
  const isOrcid = /^\d{4}-\d{4}-\d{4}-[\dX]{4}$/i.test(q);
  const endpoint = isOrcid
    ? `https://api.openalex.org/works?filter=author.orcid:${encodeURIComponent(q)}&per-page=5`
    : `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=5`;

  const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`OpenAlex returned HTTP ${res.status}.`);
  const data = (await res.json()) as {
    results?: Array<{
      id?: string;
      title?: string;
      doi?: string;
      publication_year?: number;
      type?: string;
      authorships?: Array<{
        author?: { display_name?: string };
        institutions?: Array<{ ror?: string; display_name?: string }>;
      }>;
      grants?: Array<{ funder_display_name?: string }>;
      abstract_inverted_index?: Record<string, number[]>;
    }>;
  };
  return (data.results ?? []).map((w) => {
    const firstInst = w.authorships?.[0]?.institutions?.[0];
    return {
      openAlexId: String(w.id ?? ''),
      title: String(w.title ?? 'Untitled Research Output'),
      doi: String(w.doi ?? '').replace(/^https?:\/\/doi\.org\//i, ''),
      publicationYear: Number(w.publication_year ?? 2025),
      authors: (w.authorships ?? []).map((a) => a.author?.display_name ?? 'Researcher').slice(0, 6),
      rorId: String(firstInst?.ror ?? ''),
      rorName: String(firstInst?.display_name ?? ''),
      funderName: String(w.grants?.[0]?.funder_display_name ?? ''),
      abstract: reconstructInvertedAbstract(w.abstract_inverted_index) || `Imported via OpenAlex (${w.id ?? ''}).`,
      itemType: w.type === 'dissertation' ? 'Thesis' : w.type === 'dataset' ? 'Dataset' : 'Preprint',
    };
  });
}

export interface WaybackCheckResult {
  url: string;
  waybackSnapshotUrl: string | null;
  waybackTimestamp: string | null;
  status: 'Healthy' | 'ArchivedOnly' | 'Broken';
}

/**
 * Query Internet Archive Wayback CDX Availability API (Garg et al., JCDL 2025 / Obadage et al., JCDL 2026).
 */
export async function checkUrlWaybackAvailability(targetUrl: string): Promise<WaybackCheckResult> {
  const cleanUrl = targetUrl.trim();
  const res = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(cleanUrl)}`);
  if (!res.ok) {
    return { url: cleanUrl, waybackSnapshotUrl: null, waybackTimestamp: null, status: 'Broken' };
  }
  const data = (await res.json()) as {
    archived_snapshots?: {
      closest?: { available?: boolean; url?: string; timestamp?: string; status?: string };
    };
  };
  const closest = data.archived_snapshots?.closest;
  if (closest?.available && closest.url) {
    return {
      url: cleanUrl,
      waybackSnapshotUrl: closest.url.replace(/^http:\/\//i, 'https://'),
      waybackTimestamp: closest.timestamp ?? null,
      status: closest.status === '200' ? 'Healthy' : 'ArchivedOnly',
    };
  }
  return { url: cleanUrl, waybackSnapshotUrl: null, waybackTimestamp: null, status: 'Broken' };
}

export interface IiifContentSearchResponse {
  id: string;
  type: 'AnnotationPage';
  hitsCount: number;
  items: Array<{
    id: string;
    body: { value: string };
    target: string;
    snippet?: string;
    page?: number;
  }>;
}

/** Resolve a book's IIIF Presentation v3.0 manifest URL, defaulting to the dynamic Supabase endpoint. */
export function resolveBookIiifManifestUrl(bookId: string, existingUrl?: string | null): string | null {
  const clean = (existingUrl ?? '').trim();
  if (clean) return clean;
  const cfg = getRuntimeSupabaseConfig();
  return cfg ? `${cfg.url}/functions/v1/iiif-manifest?id=${encodeURIComponent(bookId)}` : null;
}

/** Call live Supabase Edge Function `iiif-content-search` (IIIF Content Search API 2.0). */
export async function queryIiifContentSearch(bookId: string, query: string): Promise<IiifContentSearchResponse> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) {
    return { id: 'demo', type: 'AnnotationPage', hitsCount: 0, items: [] };
  }
  const res = await fetch(
    `${cfg.url}/functions/v1/iiif-content-search?id=${encodeURIComponent(bookId)}&q=${encodeURIComponent(query)}`
  );
  if (!res.ok) throw new Error(`IIIF Content Search returned HTTP ${res.status}.`);
  const json = (await res.json()) as {
    id: string;
    type: 'AnnotationPage';
    items?: Array<{ id: string; body?: { value?: string }; target: string }>;
  };
  const items = (json.items ?? []).map((it) => {
    const pageMatch = it.target.match(/canvas\/(\d+)/);
    return {
      id: it.id,
      body: { value: it.body?.value ?? '' },
      target: it.target,
      page: pageMatch ? Number(pageMatch[1]) : 1,
    };
  });
  return { id: json.id, type: 'AnnotationPage', hitsCount: items.length, items };
}

/** Call live Supabase Edge Function `iiif-auth` (IIIF Authorization Flow API 2.0 Probe Service). */
export async function probeIiifAuthorization(
  bookId: string,
  role: string
): Promise<{ status: number; protocol: string; heading: string; note: string }> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) {
    return { status: 200, protocol: 'IIIF Auth 2.0 Probe (Local)', heading: 'Authorized', note: 'Demo session allowed.' };
  }
  const res = await fetch(
    `${cfg.url}/functions/v1/iiif-auth?id=${encodeURIComponent(bookId)}&role=${encodeURIComponent(role)}`
  );
  return (await res.json()) as { status: number; protocol: string; heading: string; note: string };
}
