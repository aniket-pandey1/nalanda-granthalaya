// Supabase Edge Function: iiif-auth
// Implements IIIF Authorization Flow API 2.0 Probe Service (`AuthProbeResult2`)
// aligned with Mukurtu 4 Cultural Protocols & Patron Roles. Deploy with verify_jwt = false.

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
  const viewerRole = (url.searchParams.get('role') ?? 'anon').toLowerCase();

  let protocolTier = 'Open';
  let title = 'Catalog Resource';
  if (bookId && supabaseUrl && supabaseAnonKey) {
    const sb = createClient(supabaseUrl, supabaseAnonKey);
    const { data } = await sb
      .from('books')
      .select('title,cultural_protocol')
      .eq('id', bookId)
      .maybeSingle();
    if (data) {
      title = String((data as { title?: string }).title ?? title);
      protocolTier = String((data as { cultural_protocol?: string }).cultural_protocol ?? 'Open');
    }
  }

  const staff = viewerRole === 'librarian' || viewerRole === 'admin';
  const permitted =
    protocolTier === 'Open'
      ? true
      : protocolTier === 'CommunityOnly'
        ? viewerRole !== 'anon'
        : staff;

  const probeResult = {
    '@context': 'http://iiif.io/api/auth/2/context.json',
    type: 'AuthProbeResult2',
    protocol: 'IIIF Authorization Flow API 2.0',
    status: permitted ? 200 : 401,
    resourceTitle: title,
    culturalProtocol: protocolTier,
    heading: permitted ? 'Authorized IIIF Access' : 'Restricted Cultural Protocol',
    note: permitted
      ? `Viewer role (${viewerRole}) permitted under ${protocolTier} policy.`
      : `Blocked under Mukurtu ${protocolTier} protocol; staff/community sign-in required.`,
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(probeResult, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/ld+json;profile="http://iiif.io/api/auth/2/context.json"; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
});
