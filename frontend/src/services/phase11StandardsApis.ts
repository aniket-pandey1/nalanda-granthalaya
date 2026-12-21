import { getRuntimeSupabaseConfig } from './supabaseClient.ts';

export interface GokbPackageHit {
  uuid: string;
  name: string;
  provider: string;
  status: string;
  url: string;
}

/** Remote GOKB package & title search (FOLIO Trillium ERM). */
export async function searchGokbRemotePackages(query: string): Promise<GokbPackageHit[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(
    `https://gokb.org/gokb/api/find?componentType=Package&q=${encodeURIComponent(q)}&max=5`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw new Error(`GOKB returned HTTP ${res.status}.`);
  const data = (await res.json()) as {
    records?: Array<{ uuid?: string; name?: string; provider?: { name?: string }; status?: { name?: string } }>;
  };
  return (data.records ?? []).map((r) => ({
    uuid: String(r.uuid ?? ''),
    name: String(r.name ?? 'GOKB Package'),
    provider: String(r.provider?.name ?? 'Open Knowledge Base'),
    status: String(r.status?.name ?? 'Current'),
    url: `https://gokb.org/gokb/resource/show/${encodeURIComponent(String(r.uuid ?? ''))}`,
  }));
}

export interface ZoteroItemDraft {
  key: string;
  title: string;
  creators: string[];
  year: number;
  url: string;
  itemType: string;
}

/** Fetch items from Zotero Web API v3 public group/user library (VuFind 11 Zotero Sync). */
export async function fetchZoteroWebCollection(
  libraryType: 'users' | 'groups',
  libraryId: string,
  apiKey?: string
): Promise<ZoteroItemDraft[]> {
  const idClean = libraryId.trim();
  if (!idClean) return [];
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey?.trim()) headers['Zotero-API-Key'] = apiKey.trim();
  const res = await fetch(
    `https://api.zotero.org/${libraryType}/${encodeURIComponent(idClean)}/items?limit=10&format=json`,
    { headers }
  );
  if (!res.ok) throw new Error(`Zotero API v3 returned HTTP ${res.status}.`);
  const rows = (await res.json()) as Array<{
    key?: string;
    data?: {
      title?: string;
      date?: string;
      url?: string;
      itemType?: string;
      creators?: Array<{ firstName?: string; lastName?: string; name?: string }>;
    };
  }>;
  return rows
    .filter((r) => Boolean(r.data?.title))
    .map((r) => ({
      key: String(r.key ?? ''),
      title: String(r.data?.title ?? ''),
      creators: (r.data?.creators ?? [])
        .map((c) => c.name || [c.firstName, c.lastName].filter(Boolean).join(' '))
        .filter(Boolean),
      year: Number((r.data?.date ?? '').match(/\d{4}/)?.[0] ?? 2025),
      url: String(r.data?.url ?? ''),
      itemType: String(r.data?.itemType ?? 'book'),
    }));
}

export interface ScholixOpenLinkHit {
  sourceDoi: string;
  targetIdentifier: string;
  relationshipType: string;
  targetType: string;
  publisher: string;
}

/** Live OpenAIRE Scholexplorer dataset-literature graph lookup (Scholix v3). */
export async function fetchScholexplorerLinks(doiOrPid: string): Promise<ScholixOpenLinkHit[]> {
  const clean = doiOrPid.trim().replace(/^https?:\/\/doi\.org\//i, '');
  if (!clean) return [];
  const res = await fetch(
    `https://api.scholexplorer.openaire.eu/v2/Links?sourcePid=${encodeURIComponent(clean)}`
  );
  if (!res.ok) throw new Error(`Scholexplorer returned HTTP ${res.status}.`);
  const data = (await res.json()) as {
    result?: Array<{
      RelationshipType?: { Name?: string };
      target?: { Identifier?: Array<{ ID?: string }>; Type?: string; Publisher?: Array<{ name?: string }> };
    }>;
  };
  return (data.result ?? []).slice(0, 6).map((row) => ({
    sourceDoi: clean,
    targetIdentifier: String(row.target?.Identifier?.[0]?.ID ?? ''),
    relationshipType: String(row.RelationshipType?.Name ?? 'References'),
    targetType: String(row.target?.Type ?? 'dataset'),
    publisher: String(row.target?.Publisher?.[0]?.name ?? 'OpenAIRE Scholexplorer'),
  }));
}

export interface OpenAireGrantHit {
  grantId: string;
  projectTitle: string;
  funder: string;
}

/** Query OpenAIRE Research Graph API for funded projects & Grant IDs (OpenAIRE Guidelines v4). */
export async function fetchOpenAireGrantLinks(keywordOrDoi: string): Promise<OpenAireGrantHit[]> {
  const q = keywordOrDoi.trim();
  if (!q) return [];
  const res = await fetch(
    `https://api.openaire.eu/search/projects?keywords=${encodeURIComponent(q)}&format=json&size=4`
  );
  if (!res.ok) throw new Error(`OpenAIRE returned HTTP ${res.status}.`);
  const json = (await res.json()) as {
    response?: {
      results?: {
        result?: Array<{
          metadata?: {
            'oaf:entity'?: {
              'oaf:project'?: {
                code?: { $?: string };
                title?: { $?: string };
                fundingtree?: Array<{ funder?: { shortname?: { $?: string }; name?: { $?: string } } }>;
              };
            };
          };
        }>;
      };
    };
  };
  const items = json.response?.results?.result ?? [];
  return items.map((it) => {
    const p = it.metadata?.['oaf:entity']?.['oaf:project'];
    const ft = p?.fundingtree?.[0]?.funder;
    return {
      grantId: String(p?.code?.$ ?? ''),
      projectTitle: String(p?.title?.$ ?? 'OpenAIRE Funded Project'),
      funder: String(ft?.shortname?.$ ?? ft?.name?.$ ?? 'Research Funder'),
    };
  });
}

/** Calls live Nalanda Microsoft NLWeb /ask endpoint (returns Schema.org ItemList JSON-LD). */
export async function queryNlwebAsk(query: string): Promise<Record<string, unknown>> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) {
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      query,
      mode: 'demo-local',
      itemListElement: [],
    };
  }
  const res = await fetch(`${cfg.url}/functions/v1/nlweb`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  return (await res.json()) as Record<string, unknown>;
}

/** Fetches live W3C ActivityPub Outbox OrderedCollection from Supabase Edge Function. */
export async function fetchActivityPubOutbox(): Promise<Record<string, unknown>> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) {
    return { type: 'OrderedCollection', totalItems: 0, orderedItems: [] };
  }
  const res = await fetch(`${cfg.url}/functions/v1/activitypub`);
  return (await res.json()) as Record<string, unknown>;
}

/** Fetches live OPDS Authentication v1.0 document from Supabase Edge Function. */
export async function fetchOpdsAuthDocument(): Promise<Record<string, unknown>> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) {
    return { title: 'Nalanda Library OPDS Auth (Demo)', authentication: [] };
  }
  const res = await fetch(`${cfg.url}/functions/v1/opds-auth`);
  return (await res.json()) as Record<string, unknown>;
}

/** Queries inbound OpenURL Z39.88 resolver Edge Function. */
export async function resolveOpenUrlQuery(params: {
  isbn?: string;
  doi?: string;
  title?: string;
}): Promise<Record<string, unknown>> {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) return { matches: [], mode: 'demo-local' };
  const qs = new URLSearchParams({ url_ver: 'Z39.88-2004' });
  if (params.isbn) qs.set('rft.isbn', params.isbn);
  if (params.doi) qs.set('rft.doi', params.doi);
  if (params.title) qs.set('rft.btitle', params.title);
  const res = await fetch(`${cfg.url}/functions/v1/openurl?${qs.toString()}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Web Speech API helper for Indic/English Voice-to-Catalog search queries. */
export function startBrowserVoiceSearch(
  langCode: string,
  onTranscript: (text: string) => void,
  onError: (msg: string) => void
): () => void {
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) {
    onError('Browser Web Speech ASR is unavailable; type your Devanagari or English query directly.');
    return () => undefined;
  }
  const rec = new Ctor();
  rec.lang = langCode;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (ev) => {
    const text = ev.results?.[0]?.[0]?.transcript ?? '';
    if (text.trim()) onTranscript(text.trim());
  };
  rec.onerror = (ev) => onError(`Voice capture error: ${ev.error ?? 'unavailable'}`);
  rec.start();
  return () => {
    try {
      rec.stop();
    } catch {
      // Ignore already-stopped recognition
    }
  };
}
