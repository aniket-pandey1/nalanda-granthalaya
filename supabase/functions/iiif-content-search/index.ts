// Supabase Edge Function: iiif-content-search
// Implements IIIF Content Search API 2.0 (JSON-LD 1.1 Web Annotation AnnotationPage)
// searching OCR folio coordinates across digitized library manifests. Deploy with verify_jwt = false.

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
  const bookId = url.searchParams.get('id')?.trim();
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();

  const sb = createClient(supabaseUrl, supabaseAnonKey);
  let query = sb
    .from('books')
    .select('id,title,synopsis,ocr_pages')
    .eq('is_archived', false);
  if (bookId) query = query.eq('id', bookId);
  const { data: books, error } = await query.limit(1);

  if (error || !books || books.length === 0) {
    return new Response(JSON.stringify({ error: error?.message ?? 'Book not found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const book = books[0] as {
    id: string;
    title: string;
    synopsis?: string;
    ocr_pages?: Array<{
      page: number;
      text: string;
      boxes?: Array<{ x: number; y: number; w: number; h: number; text: string }>;
    }>;
  };

  const manifestId = `${supabaseUrl}/functions/v1/iiif-manifest?id=${encodeURIComponent(book.id)}`;
  const hits: Array<{ id: string; type: string; motivation: string; body: { type: string; value: string }; target: string }> = [];

  for (const pg of book.ocr_pages ?? []) {
    for (const box of pg.boxes ?? []) {
      if (!q || box.text.toLowerCase().includes(q) || pg.text.toLowerCase().includes(q)) {
        hits.push({
          id: `${manifestId}#search-hit-${pg.page}-${hits.length + 1}`,
          type: 'Annotation',
          motivation: 'highlighting',
          body: { type: 'TextualBody', value: `${box.text} — "${pg.text.slice(0, 110)}"` },
          target: `${manifestId}#canvas/${pg.page}#xywh=${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.w)},${Math.round(box.h)}`,
        });
      }
    }
    if ((pg.boxes ?? []).length === 0 && (!q || pg.text.toLowerCase().includes(q))) {
      hits.push({
        id: `${manifestId}#search-hit-${pg.page}-0`,
        type: 'Annotation',
        motivation: 'highlighting',
        body: { type: 'TextualBody', value: pg.text.slice(0, 140) },
        target: `${manifestId}#canvas/${pg.page}`,
      });
    }
  }

  if (hits.length === 0 && (!q || book.title.toLowerCase().includes(q) || (book.synopsis ?? '').toLowerCase().includes(q))) {
    hits.push({
      id: `${manifestId}#search-hit-meta-1`,
      type: 'Annotation',
      motivation: 'highlighting',
      body: { type: 'TextualBody', value: `${book.title}: ${(book.synopsis ?? '').slice(0, 140)}` },
      target: `${manifestId}#canvas/1#xywh=120,140,840,120`,
    });
  }

  const responsePayload = {
    '@context': 'http://iiif.io/api/search/2/context.json',
    id: `${supabaseUrl}/functions/v1/iiif-content-search?id=${encodeURIComponent(book.id)}&q=${encodeURIComponent(q)}`,
    type: 'AnnotationPage',
    items: hits,
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(responsePayload, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/ld+json;profile="http://iiif.io/api/search/2/context.json"; charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    },
  });
});
