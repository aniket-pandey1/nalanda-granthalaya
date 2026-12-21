// Supabase Edge Function: oai-pmh
// Standards-compliant OAI-PMH 2.0 metadata harvester endpoint for NDLI, BASE, CORE, and university harvesters.
// Supports Identify, ListMetadataFormats, ListSets, ListIdentifiers, ListRecords, GetRecord in oai_dc.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function escXml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapOaiPmh(baseUrl: string, verb: string, bodyXml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://www.openarchives.org/OAI/2.0/ http://www.openarchives.org/OAI/2.0/OAI-PMH.xsd">
  <responseDate>${new Date().toISOString()}</responseDate>
  <request${verb ? ` verb="${escXml(verb)}"` : ''}>${escXml(baseUrl)}</request>
${bodyXml}
</OAI-PMH>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const reqUrl = new URL(req.url);
  const baseUrl = `${reqUrl.origin}${reqUrl.pathname}`;
  const verb = reqUrl.searchParams.get('verb') ?? 'Identify';
  const metadataPrefix = reqUrl.searchParams.get('metadataPrefix') ?? 'oai_dc';
  const identifier = reqUrl.searchParams.get('identifier') ?? '';
  const setSpec = reqUrl.searchParams.get('set') ?? '';

  if (verb === 'Identify') {
    const body = `  <Identify>
    <repositoryName>Nalanda Library &amp; Open Repository</repositoryName>
    <baseURL>${escXml(baseUrl)}</baseURL>
    <protocolVersion>2.0</protocolVersion>
    <adminEmail>library-admin@nalanda.example.org</adminEmail>
    <earliestDatestamp>2026-01-01T00:00:00Z</earliestDatestamp>
    <deletedRecord>no</deletedRecord>
    <granularity>YYYY-MM-DDThh:mm:ssZ</granularity>
  </Identify>`;
    return new Response(wrapOaiPmh(baseUrl, verb, body), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
    });
  }

  if (verb === 'ListMetadataFormats') {
    const body = `  <ListMetadataFormats>
    <metadataFormat>
      <metadataPrefix>oai_dc</metadataPrefix>
      <schema>http://www.openarchives.org/OAI/2.0/oai_dc.xsd</schema>
      <metadataNamespace>http://www.openarchives.org/OAI/2.0/oai_dc/</metadataNamespace>
    </metadataFormat>
  </ListMetadataFormats>`;
    return new Response(wrapOaiPmh(baseUrl, verb, body), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
    });
  }

  if (verb === 'ListSets') {
    const body = `  <ListSets>
    <set><setSpec>catalog</setSpec><setName>Monographs &amp; Library Catalog</setName></set>
    <set><setSpec>repository</setSpec><setName>Institutional Theses &amp; Open Repository</setName></set>
  </ListSets>`;
    return new Response(wrapOaiPmh(baseUrl, verb, body), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
    });
  }

  if (metadataPrefix !== 'oai_dc') {
    const err = `  <error code="cannotDisseminateFormat">Only oai_dc metadataPrefix is supported</error>`;
    return new Response(wrapOaiPmh(baseUrl, verb, err), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  const includeCatalog = !setSpec || setSpec === 'catalog';
  const includeRepo = !setSpec || setSpec === 'repository';

  const [booksRes, repoRes] = await Promise.all([
    includeCatalog
      ? sb
          .from('books')
          .select('id, title, authors, publisher, pub_year, language, synopsis, genres, isbn_13, doi, created_at')
          .eq('is_archived', false)
          .limit(60)
      : Promise.resolve({ data: [] as Record<string, unknown>[], error: null }),
    includeRepo
      ? sb
          .from('repository_items')
          .select('id, title, authors, department, publication_year, abstract, doi, license, item_type, created_at')
          .eq('status', 'Published')
          .limit(60)
      : Promise.resolve({ data: [] as Record<string, unknown>[], error: null }),
  ]);

  interface OaiItem {
    id: string;
    set: string;
    datestamp: string;
    title: string;
    creators: string[];
    subjects: string[];
    description: string;
    publisher: string;
    date: string;
    type: string;
    identifiers: string[];
    language: string;
  }

  const items: OaiItem[] = [
    ...((booksRes.data ?? []) as Array<{
      id: string;
      title: string;
      authors: string[];
      publisher: string;
      pub_year: number;
      language: string;
      synopsis: string;
      genres: string[];
      isbn_13: string;
      doi?: string | null;
      created_at: string;
    }>).map((b) => ({
      id: `oai:nalanda:catalog:${b.id}`,
      set: 'catalog',
      datestamp: b.created_at || new Date().toISOString(),
      title: b.title,
      creators: b.authors ?? [],
      subjects: b.genres ?? [],
      description: b.synopsis ?? '',
      publisher: b.publisher || 'Nalanda Library',
      date: String(b.pub_year),
      type: 'Text',
      identifiers: [b.isbn_13 ? `urn:isbn:${b.isbn_13}` : '', b.doi ? `https://doi.org/${b.doi}` : ''].filter(Boolean),
      language: b.language || 'English',
    })),
    ...((repoRes.data ?? []) as Array<{
      id: string;
      title: string;
      authors: string[];
      department: string;
      publication_year: number;
      abstract: string;
      doi?: string | null;
      license: string;
      item_type: string;
      created_at: string;
    }>).map((r) => ({
      id: `oai:nalanda:repository:${r.id}`,
      set: 'repository',
      datestamp: r.created_at || new Date().toISOString(),
      title: r.title,
      creators: r.authors ?? [],
      subjects: [r.department],
      description: r.abstract ?? '',
      publisher: `Nalanda Repository · ${r.department}`,
      date: String(r.publication_year),
      type: r.item_type || 'Thesis',
      identifiers: [r.doi ? `https://doi.org/${r.doi}` : '', `rights:${r.license}`].filter(Boolean),
      language: 'English',
    })),
  ];

  if (verb === 'GetRecord') {
    const found = items.find((i) => i.id === identifier);
    if (!found) {
      return new Response(
        wrapOaiPmh(baseUrl, verb, '  <error code="idDoesNotExist">No matching record found</error>'),
        { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' } }
      );
    }
    const recXml = renderOaiRecord(found);
    return new Response(wrapOaiPmh(baseUrl, verb, `  <GetRecord>\n${recXml}\n  </GetRecord>`), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
    });
  }

  const resumptionToken = reqUrl.searchParams.get('resumptionToken') ?? '';
  const pageSize = 25;
  const startOffset = resumptionToken && /^offset:(\d+)$/.test(resumptionToken)
    ? Number(resumptionToken.split(':')[1] ?? 0)
    : 0;
  const pagedItems = items.slice(startOffset, startOffset + pageSize);
  const nextOffset = startOffset + pageSize < items.length ? startOffset + pageSize : null;
  const tokenXml = nextOffset !== null
    ? `    <resumptionToken completeListSize="${items.length}" cursor="${startOffset}">offset:${nextOffset}</resumptionToken>`
    : `    <resumptionToken completeListSize="${items.length}" cursor="${startOffset}"/>`;

  if (verb === 'ListIdentifiers') {
    const headersXml = pagedItems
      .map(
        (i) =>
          `    <header><identifier>${escXml(i.id)}</identifier><datestamp>${escXml(
            i.datestamp
          )}</datestamp><setSpec>${escXml(i.set)}</setSpec></header>`
      )
      .join('\n');
    return new Response(
      wrapOaiPmh(baseUrl, verb, `  <ListIdentifiers>\n${headersXml}\n${tokenXml}\n  </ListIdentifiers>`),
      { headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' } }
    );
  }

  const recordsXml = pagedItems.map(renderOaiRecord).join('\n');
  return new Response(wrapOaiPmh(baseUrl, 'ListRecords', `  <ListRecords>\n${recordsXml}\n${tokenXml}\n  </ListRecords>`), {
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/xml; charset=utf-8' },
  });

  function renderOaiRecord(i: OaiItem): string {
    return `    <record>
      <header>
        <identifier>${escXml(i.id)}</identifier>
        <datestamp>${escXml(i.datestamp)}</datestamp>
        <setSpec>${escXml(i.set)}</setSpec>
      </header>
      <metadata>
        <oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/"
                   xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>${escXml(i.title)}</dc:title>
${i.creators.map((c) => `          <dc:creator>${escXml(c)}</dc:creator>`).join('\n')}
${i.subjects.map((s) => `          <dc:subject>${escXml(s)}</dc:subject>`).join('\n')}
          <dc:description>${escXml(i.description)}</dc:description>
          <dc:publisher>${escXml(i.publisher)}</dc:publisher>
          <dc:date>${escXml(i.date)}</dc:date>
          <dc:type>${escXml(i.type)}</dc:type>
          <dc:language>${escXml(i.language)}</dc:language>
${i.identifiers.map((idv) => `          <dc:identifier>${escXml(idv)}</dc:identifier>`).join('\n')}
        </oai_dc:dc>
      </metadata>
    </record>`;
  }
});
