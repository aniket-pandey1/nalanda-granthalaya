// Supabase Edge Function: opds
// Exposes an OPDS 1.2 Atom XML catalog feed + OpenSearch descriptor for Koreader / Thorium / Calibre readers.
// Deploy with verify_jwt = false so open-source e-book reader apps can browse the public catalog directly.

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
  }

  const reqUrl = new URL(req.url);
  const mode = reqUrl.searchParams.get('mode') ?? 'acquisition';
  const query = (reqUrl.searchParams.get('q') ?? '').trim().toLowerCase();
  const formatFilter = (reqUrl.searchParams.get('format') ?? '').trim();

  if (mode === 'opensearch') {
    const selfBase = `${reqUrl.origin}${reqUrl.pathname}`;
    const osXml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Nalanda Library OPDS</ShortName>
  <Description>Search the Nalanda Digital &amp; Print Library Catalog</Description>
  <Url type="application/atom+xml;profile=opds-catalog;kind=acquisition" template="${escXml(selfBase)}?q={searchTerms}" />
</OpenSearchDescription>`;
    return new Response(osXml, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/opensearchdescription+xml; charset=utf-8',
      },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response('<error>Missing Supabase environment variables</error>', {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const sb = createClient(supabaseUrl, supabaseAnonKey);
  const { data: books, error } = await sb
    .from('books')
    .select(
      'id, title, authors, publisher, pub_year, language, format, synopsis, genres, isbn_13, call_number, digital_url, doi, updated_at, created_at, is_archived'
    )
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return new Response(`<error>${escXml(error.message)}</error>`, {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const filtered = (books ?? []).filter((b) => {
    if (formatFilter && b.format !== formatFilter) return false;
    if (!query) return true;
    const hay = `${b.title} ${(b.authors ?? []).join(' ')} ${(b.genres ?? []).join(' ')} ${b.isbn_13 ?? ''} ${b.synopsis ?? ''}`.toLowerCase();
    return hay.includes(query);
  });

  const updated = new Date().toISOString();
  const selfHref = `${reqUrl.origin}${reqUrl.pathname}${reqUrl.search}`;

  const entriesXml = filtered
    .map((b) => {
      const authorsXml = (b.authors ?? ['Unknown'])
        .map((a: string) => `    <author><name>${escXml(a)}</name></author>`)
        .join('\n');
      const categoriesXml = (b.genres ?? [])
        .map((g: string) => `    <category term="${escXml(g)}" label="${escXml(g)}"/>`)
        .join('\n');
      const acqLink = b.digital_url
        ? `    <link rel="http://opds-spec.org/acquisition/open-access" href="${escXml(b.digital_url)}" type="application/epub+zip"/>`
        : `    <link rel="http://opds-spec.org/acquisition/borrow" href="${escXml(
            `https://aniket-pandey1.github.io/nalanda-granthalaya/#catalog?book=${encodeURIComponent(b.id)}`
          )}" type="text/html"/>`;

      return `  <entry>
    <title>${escXml(b.title)}</title>
    <id>urn:nalanda:book:${escXml(b.id)}</id>
    <updated>${escXml(b.updated_at || b.created_at || updated)}</updated>
${authorsXml}
    <dc:language xmlns:dc="http://purl.org/dc/terms/">${escXml(b.language || 'English')}</dc:language>
    <dc:publisher xmlns:dc="http://purl.org/dc/terms/">${escXml(b.publisher || 'Nalanda Library')}</dc:publisher>
    <dc:issued xmlns:dc="http://purl.org/dc/terms/">${escXml(String(b.pub_year))}</dc:issued>
    ${b.isbn_13 ? `<dc:identifier xmlns:dc="http://purl.org/dc/terms/">urn:isbn:${escXml(b.isbn_13)}</dc:identifier>` : ''}
${categoriesXml}
    <summary type="text">${escXml(b.synopsis || `Call number ${b.call_number}`)}</summary>
${acqLink}
  </entry>`;
    })
    .join('\n');

  const feedXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"
      xmlns:opds="http://opds-spec.org/2010/catalog"
      xmlns:dc="http://purl.org/dc/terms/">
  <id>urn:nalanda:opds:catalog</id>
  <title>Nalanda Library OPDS 1.2 Catalog Feed</title>
  <updated>${escXml(updated)}</updated>
  <author><name>Nalanda Library System</name></author>
  <link rel="self" href="${escXml(selfHref)}" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
  <link rel="start" href="${escXml(`${reqUrl.origin}${reqUrl.pathname}`)}" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
  <link rel="search" href="${escXml(`${reqUrl.origin}${reqUrl.pathname}?mode=opensearch`)}" type="application/opensearchdescription+xml"/>
${entriesXml}
</feed>`;

  return new Response(feedXml, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/atom+xml;profile=opds-catalog;charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    },
  });
});
