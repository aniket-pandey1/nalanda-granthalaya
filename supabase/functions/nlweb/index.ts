// Supabase Edge Function: nlweb
// Implements Microsoft NLWeb (/ask) open natural-language Schema.org discovery endpoint.
// Deploy with verify_jwt = false for external conversational AI agents & research assistants.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  let query = (url.searchParams.get('query') ?? url.searchParams.get('q') ?? '').trim();
  if (req.method === 'POST') {
    try {
      const body = (await req.json()) as { query?: string; q?: string };
      query = String(body.query ?? body.q ?? query).trim();
    } catch {
      // Keep query parameter fallback
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  const [{ data: books }, { data: repoItems }] = await Promise.all([
    sb
      .from('books')
      .select('id,title,authors,publisher,pub_year,isbn_13,doi,genres,synopsis')
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .limit(40),
    sb
      .from('repository_items')
      .select('id,title,authors,department,publication_year,doi,abstract,item_type')
      .eq('status', 'Published')
      .limit(20),
  ]);

  const qLower = query.toLowerCase();
  const matchedBooks = (books ?? [])
    .filter((b: Record<string, unknown>) => {
      if (!qLower) return true;
      const hay = `${b.title ?? ''} ${Array.isArray(b.authors) ? b.authors.join(' ') : ''} ${Array.isArray(b.genres) ? b.genres.join(' ') : ''} ${b.synopsis ?? ''}`.toLowerCase();
      return qLower.split(/\s+/).some((tok) => tok.length >= 2 && hay.includes(tok));
    })
    .slice(0, 6);

  const matchedRepo = (repoItems ?? [])
    .filter((r: Record<string, unknown>) => {
      if (!qLower) return true;
      const hay = `${r.title ?? ''} ${r.department ?? ''} ${r.abstract ?? ''}`.toLowerCase();
      return qLower.split(/\s+/).some((tok) => tok.length >= 2 && hay.includes(tok));
    })
    .slice(0, 4);

  const payload = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Nalanda Library NLWeb Response',
    protocol: 'NLWeb /ask v1.0',
    query,
    numberOfItems: matchedBooks.length + matchedRepo.length,
    itemListElement: [
      ...matchedBooks.map((b: Record<string, unknown>, idx: number) => ({
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Book',
          name: b.title,
          author: Array.isArray(b.authors) ? b.authors : [],
          isbn: b.isbn_13 || undefined,
          identifier: b.doi ? `https://doi.org/${b.doi}` : b.id,
          datePublished: String(b.pub_year ?? ''),
          url: `https://aniket-pandey1.github.io/nalanda-granthalaya/#book/${b.id}`,
        },
      })),
      ...matchedRepo.map((r: Record<string, unknown>, idx: number) => ({
        '@type': 'ListItem',
        position: matchedBooks.length + idx + 1,
        item: {
          '@type': 'ScholarlyArticle',
          headline: r.title,
          author: Array.isArray(r.authors) ? r.authors : [],
          identifier: r.doi ? `https://doi.org/${r.doi}` : r.id,
          datePublished: String(r.publication_year ?? ''),
          url: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#academic',
        },
      })),
    ],
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/ld+json; charset=utf-8',
      'X-NLWeb-Crawler-Policy': 'polite-rate-limit-60rpm',
      'Cache-Control': 'public, max-age=120',
    },
  });
});
