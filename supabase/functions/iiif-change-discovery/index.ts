// Supabase Edge Function: iiif-change-discovery
// Implements IIIF Change Discovery API 1.0 (W3C ActivityStreams 2.0 OrderedCollection)
// so aggregators (Europeana, DPLA, Trove) can harvest Create/Update/Delete manifest events.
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

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const url = new URL(req.url);
  const pageParam = url.searchParams.get('page');
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  const { data: books, error } = await sb
    .from('books')
    .select('id,title,is_archived,created_at,updated_at')
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const rows = (books ?? []) as Array<{
    id: string;
    title: string;
    is_archived: boolean;
    created_at: string;
    updated_at: string;
  }>;

  const baseEndpoint = `${supabaseUrl}/functions/v1/iiif-change-discovery`;
  const manifestBase = `${supabaseUrl}/functions/v1/iiif-manifest`;

  if (pageParam === null) {
    const collection = {
      '@context': 'http://iiif.io/api/discovery/1/context.json',
      id: baseEndpoint,
      type: 'OrderedCollection',
      totalItems: rows.length,
      first: {
        id: `${baseEndpoint}?page=0`,
        type: 'OrderedCollectionPage',
      },
      last: {
        id: `${baseEndpoint}?page=0`,
        type: 'OrderedCollectionPage',
      },
    };
    return new Response(req.method === 'HEAD' ? null : JSON.stringify(collection, null, 2), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/ld+json;profile="http://iiif.io/api/discovery/1/context.json"; charset=utf-8',
        'Cache-Control': 'public, max-age=180',
      },
    });
  }

  const orderedItems = rows.map((row) => ({
    type: row.is_archived ? 'Delete' : row.created_at === row.updated_at ? 'Create' : 'Update',
    endTime: row.updated_at,
    summary: row.title,
    object: {
      id: `${manifestBase}?id=${encodeURIComponent(row.id)}`,
      type: 'Manifest',
    },
  }));

  const page = {
    '@context': 'http://iiif.io/api/discovery/1/context.json',
    id: `${baseEndpoint}?page=0`,
    type: 'OrderedCollectionPage',
    partOf: {
      id: baseEndpoint,
      type: 'OrderedCollection',
    },
    orderedItems,
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(page, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/ld+json;profile="http://iiif.io/api/discovery/1/context.json"; charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    },
  });
});
