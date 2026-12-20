// Supabase Edge Function: sru
// Exposes Library of Congress SRU 2.0 / CQL Search/Retrieval via URL + ZeeRex Explain XML.
// Supports `operation=explain` and `operation=searchRetrieve&query=...`. Deploy with verify_jwt = false.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseCqlTerm(cql: string): { field: 'isbn' | 'title' | 'author' | 'any'; term: string } {
  const clean = cql.trim();
  const isbnMatch = clean.match(/(?:bath\.)?isbn\s*=\s*"?([^"]+)"?/i);
  if (isbnMatch?.[1]) return { field: 'isbn', term: isbnMatch[1].replace(/[^0-9xX]/g, '') };

  const titleMatch = clean.match(/(?:dc\.|bath\.)?title\s*=\s*"?([^"]+)"?/i);
  if (titleMatch?.[1]) return { field: 'title', term: titleMatch[1].trim() };

  const authorMatch = clean.match(/(?:dc\.)?(?:creator|author)\s*=\s*"?([^"]+)"?/i);
  if (authorMatch?.[1]) return { field: 'author', term: authorMatch[1].trim() };

  return { field: 'any', term: clean.replace(/^["']|["']$/g, '') };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const operation = (url.searchParams.get('operation') ?? 'explain').toLowerCase();

  if (operation === 'explain') {
    const explainXml = `<?xml version="1.0" encoding="UTF-8"?>
<zs:explainResponse xmlns:zs="http://docs.oasis-open.org/ns/search-ws/sruResponse">
  <zs:version>2.0</zs:version>
  <zs:record>
    <zs:recordSchema>http://explain.z3950.org/dtd/2.0/</zs:recordSchema>
    <zs:recordXMLEscaping>xml</zs:recordXMLEscaping>
    <zs:recordData>
      <zr:explain xmlns:zr="http://explain.z3950.org/dtd/2.0/">
        <zr:serverInfo protocol="SRU" version="2.0">
          <zr:host>${escapeXml(url.host)}</zr:host>
          <zr:port>443</zr:port>
          <zr:database>nalanda-granthalaya</zr:database>
        </zr:serverInfo>
        <zr:databaseInfo>
          <zr:title lang="en" primary="true">Nalanda Library Catalog (SRU 2.0 / CQL)</zr:title>
        </zr:databaseInfo>
        <zr:indexInfo>
          <zr:set identifier="info:srw/cql-context-set/1/dc-v1.1" name="dc"/>
          <zr:set identifier="http://zing.z3950.org/cql/bath/2.0/" name="bath"/>
          <zr:index><zr:title>Title</zr:title><zr:map><zr:name set="dc">title</zr:name></zr:map></zr:index>
          <zr:index><zr:title>Creator</zr:title><zr:map><zr:name set="dc">creator</zr:name></zr:map></zr:index>
          <zr:index><zr:title>ISBN</zr:title><zr:map><zr:name set="bath">isbn</zr:name></zr:map></zr:index>
        </zr:indexInfo>
        <zr:schemaInfo>
          <zr:schema identifier="info:srw/schema/1/dc-v1.1" name="dc"><zr:title>Dublin Core</zr:title></zr:schema>
        </zr:schemaInfo>
      </zr:explain>
    </zs:recordData>
  </zs:record>
</zs:explainResponse>`;
    return new Response(req.method === 'HEAD' ? null : explainXml, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response('<zs:error>Missing Supabase configuration</zs:error>', {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const rawQuery = url.searchParams.get('query') ?? '';
  const maxRecords = Math.max(1, Math.min(25, Number(url.searchParams.get('maximumRecords') ?? 10)));
  const parsed = parseCqlTerm(rawQuery);
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  const { data, error } = await sb
    .from('books')
    .select('id,title,authors,publisher,pub_year,isbn_13,call_number,language,genres,synopsis')
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return new Response(`<zs:error>${escapeXml(error.message)}</zs:error>`, {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const rows = ((data ?? []) as Array<Record<string, unknown>>).filter((row) => {
    if (!parsed.term) return true;
    const t = parsed.term.toLowerCase();
    const title = String(row.title ?? '').toLowerCase();
    const authors = Array.isArray(row.authors) ? row.authors.join(' ').toLowerCase() : '';
    const isbn = String(row.isbn_13 ?? '').replace(/[^0-9xX]/g, '').toLowerCase();
    if (parsed.field === 'isbn') return isbn.includes(t);
    if (parsed.field === 'title') return title.includes(t);
    if (parsed.field === 'author') return authors.includes(t);
    return title.includes(t) || authors.includes(t) || isbn.includes(t);
  }).slice(0, maxRecords);

  const recordsXml = rows
    .map((b, idx) => {
      const authors = Array.isArray(b.authors) ? b.authors.map((a) => `<dc:creator>${escapeXml(String(a))}</dc:creator>`).join('') : '';
      return `    <zs:record>
      <zs:recordSchema>info:srw/schema/1/dc-v1.1</zs:recordSchema>
      <zs:recordXMLEscaping>xml</zs:recordXMLEscaping>
      <zs:recordPosition>${idx + 1}</zs:recordPosition>
      <zs:recordData>
        <srw_dc:dc xmlns:srw_dc="info:srw/schema/1/dc-schema" xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>${escapeXml(String(b.title ?? ''))}</dc:title>
          ${authors}
          <dc:publisher>${escapeXml(String(b.publisher ?? ''))}</dc:publisher>
          <dc:date>${escapeXml(String(b.pub_year ?? ''))}</dc:date>
          <dc:identifier>urn:isbn:${escapeXml(String(b.isbn_13 ?? ''))}</dc:identifier>
          <dc:language>${escapeXml(String(b.language ?? 'English'))}</dc:language>
          <dc:description>${escapeXml(String(b.synopsis ?? '').slice(0, 320))}</dc:description>
        </srw_dc:dc>
      </zs:recordData>
    </zs:record>`;
    })
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<zs:searchRetrieveResponse xmlns:zs="http://docs.oasis-open.org/ns/search-ws/sruResponse">
  <zs:numberOfRecords>${rows.length}</zs:numberOfRecords>
  <zs:records>
${recordsXml}
  </zs:records>
</zs:searchRetrieveResponse>`;

  return new Response(req.method === 'HEAD' ? null : body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    },
  });
});
