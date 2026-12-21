// Supabase Edge Function: openurl
// Implements inbound ANSI/NISO Z39.88 OpenURL Link Resolver for Google Scholar Library Links & external citations.
// Deploy with verify_jwt = false.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  const isbn = (url.searchParams.get('rft.isbn') ?? url.searchParams.get('isbn') ?? '').replace(/[^0-9X]/gi, '');
  const doi = (url.searchParams.get('rft.doi') ?? url.searchParams.get('doi') ?? '').trim();
  const btitle = (url.searchParams.get('rft.btitle') ?? url.searchParams.get('rft.title') ?? url.searchParams.get('title') ?? '').trim();

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  const { data: books } = await sb
    .from('books')
    .select('id,title,authors,isbn_13,isbn_10,doi,digital_url,call_number,is_cdl_restricted')
    .eq('is_archived', false)
    .limit(60);

  const matches = (books ?? []).filter((b: Record<string, unknown>) => {
    if (isbn && (String(b.isbn_13 ?? '').includes(isbn) || String(b.isbn_10 ?? '').includes(isbn))) return true;
    if (doi && String(b.doi ?? '').toLowerCase() === doi.toLowerCase()) return true;
    if (btitle && String(b.title ?? '').toLowerCase().includes(btitle.toLowerCase())) return true;
    return !isbn && !doi && !btitle;
  }).slice(0, 5);

  const resolution = {
    protocol: 'ANSI/NISO Z39.88-2004 OpenURL Link Resolver',
    query: { isbn: isbn || null, doi: doi || null, title: btitle || null },
    resolvedCount: matches.length,
    targets: matches.map((b: Record<string, unknown>) => ({
      bookId: b.id,
      title: b.title,
      callNumber: b.call_number,
      accessMode: b.digital_url ? (b.is_cdl_restricted ? 'CDL_2h_Loan' : 'OpenAccess') : 'PhysicalCopyLookup',
      catalogUrl: `https://aniket-pandey1.github.io/nalanda-granthalaya/#book/${b.id}`,
      directDigitalUrl: b.digital_url || null,
    })),
    illFallbackUrl: `https://aniket-pandey1.github.io/nalanda-granthalaya/#academic?illTitle=${encodeURIComponent(btitle || doi || isbn)}`,
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(resolution, null, 2), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
