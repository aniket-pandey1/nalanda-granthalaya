// Supabase Edge Function: iiif-manifest
// Dynamically generates valid IIIF Presentation API v3.0 JSON-LD Manifests from `books`,
// OCR folios (`ocr_pages`) and public W3C Web Annotations (`web_annotations`).
// Deploy with verify_jwt = false for public IIIF Mirador / Universal Viewer clients.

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
    return new Response(JSON.stringify({ error: 'Missing Supabase env config' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  const bookId = url.searchParams.get('id')?.trim();
  const sb = createClient(supabaseUrl, supabaseAnonKey);

  let bookQuery = sb
    .from('books')
    .select('id,title,authors,publisher,pub_year,isbn_13,cover_url,digital_url,language,ocr_pages,call_number')
    .eq('is_archived', false);

  if (bookId) {
    bookQuery = bookQuery.eq('id', bookId);
  } else {
    bookQuery = bookQuery.order('created_at', { ascending: false }).limit(1);
  }

  const { data: books, error } = await bookQuery;
  if (error || !books || books.length === 0) {
    return new Response(JSON.stringify({ error: error?.message ?? 'Book not found for IIIF manifest' }), {
      status: books?.length === 0 ? 404 : 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const book = books[0] as Record<string, unknown>;
  const id = String(book.id);
  const { data: annotations } = await sb
    .from('web_annotations')
    .select('id,body_value,target_selector,motivation')
    .eq('book_id', id)
    .eq('visibility', 'Public')
    .limit(25);

  const ocrPages = Array.isArray(book.ocr_pages)
    ? (book.ocr_pages as Array<{ page?: number; text?: string }>)
    : [{ page: 1, text: `${String(book.title ?? '')} — Folio 1` }];

  const manifestId = `${supabaseUrl}/functions/v1/iiif-manifest?id=${encodeURIComponent(id)}`;
  const coverUrl = String(book.cover_url || 'https://aniket-pandey1.github.io/nalanda-granthalaya/icon.svg');

  const items = (ocrPages.length > 0 ? ocrPages : [{ page: 1, text: String(book.title) }]).map((pg, idx) => {
    const pageNum = pg.page ?? idx + 1;
    const canvasId = `${manifestId}#canvas/${pageNum}`;
    const pageAnns = ((annotations ?? []) as Array<Record<string, unknown>>).filter((a) => {
      const sel = (a.target_selector ?? {}) as Record<string, unknown>;
      return Number(sel.page ?? 1) === pageNum;
    });

    return {
      id: canvasId,
      type: 'Canvas',
      label: { en: [`Folio ${pageNum}`] },
      height: 1600,
      width: 1200,
      items: [
        {
          id: `${canvasId}/page`,
          type: 'AnnotationPage',
          items: [
            {
              id: `${canvasId}/painting`,
              type: 'Annotation',
              motivation: 'painting',
              body: {
                id: coverUrl,
                type: 'Image',
                format: 'image/svg+xml',
                height: 1600,
                width: 1200,
              },
              target: canvasId,
            },
          ],
        },
      ],
      annotations: [
        {
          id: `${canvasId}/ocr-and-notes`,
          type: 'AnnotationPage',
          items: [
            ...(pg.text
              ? [
                  {
                    id: `${canvasId}/ocr`,
                    type: 'Annotation',
                    motivation: 'supplementing',
                    body: { type: 'TextualBody', value: String(pg.text), format: 'text/plain' },
                    target: canvasId,
                  },
                ]
              : []),
            ...pageAnns.map((ann) => ({
              id: `urn:uuid:${String(ann.id)}`,
              type: 'Annotation',
              motivation: String(ann.motivation ?? 'commenting'),
              body: { type: 'TextualBody', value: String(ann.body_value ?? ''), format: 'text/plain' },
              target: canvasId,
            })),
          ],
        },
      ],
    };
  });

  const preziVersion = url.searchParams.get('version') === '4' ? '4' : '3';
  const manifest = preziVersion === '4'
    ? {
        '@context': 'http://iiif.io/api/presentation/4/context.json',
        id: manifestId,
        type: 'Manifest',
        label: { en: [String(book.title ?? 'Nalanda Library Item')] },
        metadata: [
          { label: { en: ['Creators'] }, value: { en: [Array.isArray(book.authors) ? book.authors.join(', ') : ''] } },
          { label: { en: ['Call Number'] }, value: { en: [String(book.call_number ?? '')] } },
          { label: { en: ['ISBN-13'] }, value: { en: [String(book.isbn_13 ?? '')] } },
        ],
        rights: 'http://creativecommons.org/licenses/by/4.0/',
        items: [
          ...items,
          {
            id: `${manifestId}#scene/1`,
            type: 'Scene',
            label: { en: [`3D Archival Binding Model — ${String(book.title ?? 'Volume')}`] },
          },
          {
            id: `${manifestId}#timeline/1`,
            type: 'Timeline',
            label: { en: ['Audio Narration & SMIL Overlay Track'] },
            duration: 180,
          },
        ],
      }
    : {
        '@context': 'http://iiif.io/api/presentation/3/context.json',
        id: manifestId,
        type: 'Manifest',
        label: { en: [String(book.title ?? 'Nalanda Library Item')] },
        metadata: [
          { label: { en: ['Creators'] }, value: { en: [Array.isArray(book.authors) ? book.authors.join(', ') : ''] } },
          { label: { en: ['Call Number'] }, value: { en: [String(book.call_number ?? '')] } },
          { label: { en: ['ISBN-13'] }, value: { en: [String(book.isbn_13 ?? '')] } },
        ],
        rights: 'http://creativecommons.org/licenses/by/4.0/',
        items,
      };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
    },
  });
});
