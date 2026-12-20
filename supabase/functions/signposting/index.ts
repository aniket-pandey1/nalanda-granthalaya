// Supabase Edge Function: signposting
// Exposes RFC 9264 FAIR Signposting Level 2 metadata (application/linkset+json)
// and HTTP Link headers (cite-as, describes, item, license) for Academic Repository items.
// Deploy with verify_jwt = false for public FAIR harvesters.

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

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase env configuration' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  const itemId = (url.searchParams.get('id') ?? url.searchParams.get('item'))?.trim();
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  let query = sb
    .from('repository_items')
    .select('id,title,authors,orcid_ids,doi,license,file_url,publication_year,ror_id,status')
    .eq('status', 'Published');
  if (itemId) {
    query = query.eq('id', itemId);
  } else {
    query = query.order('created_at', { ascending: false }).limit(20);
  }

  const { data, error } = await query;
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const portalBase = 'https://aniket-pandey1.github.io/nalanda-granthalaya';
  const linkset = rows.map((row) => {
    const id = String(row.id ?? '');
    const doi = String(row.doi ?? '').trim();
    const license = String(row.license ?? 'CC-BY-4.0');
    const orcids = Array.isArray(row.orcid_ids) ? (row.orcid_ids as string[]) : [];
    const fileUrl = String(row.file_url ?? '').trim();
    return {
      anchor: `${portalBase}/#academic/${id}`,
      'cite-as': [{ href: doi ? `https://doi.org/${doi}` : `${portalBase}/#academic/${id}` }],
      type: [
        { href: 'https://schema.org/AboutPage' },
        { href: 'https://schema.org/ScholarlyArticle' },
      ],
      author: orcids.filter(Boolean).map((o) => ({ href: `https://orcid.org/${o}` })),
      license: [{ href: `https://spdx.org/licenses/${license}` }],
      item: fileUrl ? [{ href: fileUrl, type: 'application/pdf' }] : [],
    };
  });

  const first = rows[0];
  const firstDoi = first ? String(first.doi ?? '').trim() : '';
  const linkHeader = first
    ? [
        `<${firstDoi ? `https://doi.org/${firstDoi}` : `${portalBase}/#academic/${first.id}`}>; rel="cite-as"`,
        `<https://schema.org/ScholarlyArticle>; rel="type"`,
      ].join(', ')
    : '';

  return new Response(
    req.method === 'HEAD' ? null : JSON.stringify({ linkset }, null, 2),
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        ...(linkHeader ? { Link: linkHeader } : {}),
        'Content-Type': 'application/linkset+json; charset=utf-8',
        'Cache-Control': 'public, max-age=180',
      },
    }
  );
});
