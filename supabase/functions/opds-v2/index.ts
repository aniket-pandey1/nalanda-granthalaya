// Supabase Edge Function: opds-v2
// Exposes an OPDS 2.0 JSON (application/opds+json) catalog compliant with Readium Web Publication (RWP)
// and EPUB Accessibility 1.1 metadata. Deploy with verify_jwt = false for public catalog readers.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase environment variables' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
  const a11yFilter = (url.searchParams.get('accessibilityFeature') ?? '').trim();

  const sb = createClient(supabaseUrl, supabaseAnonKey);
  const { data: books, error } = await sb
    .from('books')
    .select(
      'id,isbn_13,title,authors,publisher,pub_year,genres,language,format,synopsis,cover_url,digital_url,doi,accessibility_features,a11y_schema,is_cdl_restricted,updated_at'
    )
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const filtered = (books ?? []).filter((b: Record<string, unknown>) => {
    const title = String(b.title ?? '').toLowerCase();
    const authors = Array.isArray(b.authors) ? b.authors.join(' ').toLowerCase() : '';
    if (q && !title.includes(q) && !authors.includes(q)) return false;
    if (a11yFilter) {
      const a11yObj = (b.a11y_schema ?? {}) as { accessibilityFeature?: string[] };
      const tags = Array.isArray(b.accessibility_features) ? (b.accessibility_features as string[]) : [];
      const merged = [...tags, ...(a11yObj.accessibilityFeature ?? [])];
      if (!merged.some((f) => f.toLowerCase().includes(a11yFilter.toLowerCase()))) return false;
    }
    return true;
  });

  const publications = filtered.map((b: Record<string, unknown>) => {
    const a11y = (b.a11y_schema ?? {}) as Record<string, unknown>;
    const hasDigital = Boolean(b.digital_url);
    return {
      metadata: {
        '@type': 'http://schema.org/Book',
        identifier: b.isbn_13 ? `urn:isbn:${b.isbn_13}` : `urn:uuid:${b.id}`,
        title: b.title,
        author: Array.isArray(b.authors)
          ? b.authors.map((name) => ({ name }))
          : [],
        publisher: b.publisher || 'Nalanda Library',
        published: String(b.pub_year ?? ''),
        language: b.language || 'en',
        subject: Array.isArray(b.genres)
          ? b.genres.map((name) => ({ name }))
          : [],
        description: b.synopsis || '',
        modified: b.updated_at || new Date().toISOString(),
        accessibility: {
          conformsTo: a11y.conformsTo ?? 'EPUB Accessibility 1.1 - WCAG 2.1 AA',
          accessMode: a11y.accessMode ?? ['textual'],
          accessModeSufficient: a11y.accessModeSufficient ?? ['textual'],
          feature: a11y.accessibilityFeature ?? b.accessibility_features ?? [],
          hazard: a11y.accessibilityHazard ?? ['none'],
          summary: a11y.summary ?? 'Accessible digital library record',
        },
      },
      links: [
        {
          rel: hasDigital
            ? b.is_cdl_restricted
              ? 'http://opds-spec.org/acquisition/borrow'
              : 'http://opds-spec.org/acquisition/open-access'
            : 'alternate',
          href: hasDigital
            ? String(b.digital_url)
            : `https://aniket-pandey1.github.io/nalanda-granthalaya/#book/${b.id}`,
          type: hasDigital ? 'application/epub+zip' : 'text/html',
          ...(b.is_cdl_restricted
            ? {
                properties: {
                  authenticate: `${supabaseUrl}/functions/v1/opds-auth`,
                  indirectAcquisition: [
                    {
                      type: 'application/vnd.readium.lcp.license.v1.0+json',
                      child: [{ type: 'application/epub+zip' }],
                    },
                  ],
                },
              }
            : {}),
        },
      ],
      images: b.cover_url
        ? [{ href: String(b.cover_url), type: 'image/jpeg' }]
        : [],
    };
  });

  const payload = {
    metadata: {
      '@context': 'https://readium.org/webpub-manifest/context.jsonld',
      title: 'Nalanda Library OPDS 2.0 Catalog Feed',
      modified: new Date().toISOString(),
      numberOfItems: publications.length,
    },
    links: [
      {
        rel: 'self',
        href: req.url,
        type: 'application/opds+json',
      },
      {
        rel: 'search',
        href: `${url.origin}${url.pathname}?q={query}`,
        type: 'application/opds+json',
        templated: true,
      },
    ],
    publications,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/opds+json; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
    },
  });
});
