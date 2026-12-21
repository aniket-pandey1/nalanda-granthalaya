// Supabase Edge Function: activitypub
// Implements W3C ActivityPub Actor + Outbox OrderedCollection broadcasting library arrivals & repository releases.
// Deploy with verify_jwt = false for Mastodon / Fediverse scholarly integration.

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
  const sb = createClient(supabaseUrl, supabaseAnonKey);
  const url = new URL(req.url);
  const view = url.searchParams.get('resource') ?? 'outbox';

  const baseId = `${supabaseUrl}/functions/v1/activitypub`;
  if (view === 'actor') {
    const actor = {
      '@context': ['https://www.w3.org/ns/activitystreams', 'https://w3id.org/security/v1'],
      id: `${baseId}?resource=actor`,
      type: 'Service',
      preferredUsername: 'nalanda_library',
      name: 'Nalanda Library & Open Repository',
      summary: 'Federated public library catalog and institutional research repository outbox.',
      outbox: baseId,
      url: 'https://aniket-pandey1.github.io/nalanda-granthalaya/',
    };
    return new Response(req.method === 'HEAD' ? null : JSON.stringify(actor, null, 2), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/activity+json; charset=utf-8' },
    });
  }

  const [{ data: books }, { data: repo }] = await Promise.all([
    sb.from('books').select('id,title,authors,created_at').eq('is_archived', false).order('created_at', { ascending: false }).limit(5),
    sb.from('repository_items').select('id,title,doi,created_at').eq('status', 'Published').order('created_at', { ascending: false }).limit(5),
  ]);

  const orderedItems = [
    ...(books ?? []).map((b: Record<string, unknown>) => ({
      id: `${baseId}#create-book-${b.id}`,
      type: 'Create',
      actor: `${baseId}?resource=actor`,
      published: b.created_at,
      object: {
        id: `https://aniket-pandey1.github.io/nalanda-granthalaya/#book/${b.id}`,
        type: 'Note',
        content: `Catalog Addition: "${b.title}" by ${Array.isArray(b.authors) ? b.authors.join(', ') : 'Nalanda Author'}`,
        url: `https://aniket-pandey1.github.io/nalanda-granthalaya/#book/${b.id}`,
      },
    })),
    ...(repo ?? []).map((r: Record<string, unknown>) => ({
      id: `${baseId}#create-repo-${r.id}`,
      type: 'Create',
      actor: `${baseId}?resource=actor`,
      published: r.created_at,
      object: {
        id: r.doi ? `https://doi.org/${r.doi}` : `${baseId}#repo-${r.id}`,
        type: 'Article',
        name: r.title,
        content: `Repository Release: ${r.title}${r.doi ? ` (DOI: ${r.doi})` : ''}`,
        url: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#academic',
      },
    })),
  ];

  const collection = {
    '@context': 'https://www.w3.org/ns/activitystreams',
    id: baseId,
    type: 'OrderedCollection',
    totalItems: orderedItems.length,
    orderedItems,
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(collection, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/activity+json; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
    },
  });
});
