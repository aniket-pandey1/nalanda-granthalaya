// Supabase Edge Function: coar-notify
// Implements W3C Linked Data Notifications (LDN) & COAR Notify Protocol Inbox (DSpace 8 standard).
// Supports GET discovery and POST ActivityStreams 2.0 notifications. Deploy with verify_jwt = false.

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

  if (req.method === 'GET') {
    return new Response(
      JSON.stringify({
        protocol: 'COAR Notify / W3C LDN',
        version: '1.0',
        supportedPatterns: ['Offer / Peer Review Action', 'AnnounceRelationship', 'AcknowledgeAndAccept'],
        inbox: req.url,
        contains: 'Use POST with application/ld+json ActivityStreams 2.0 Offer payload.',
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/ld+json; charset=utf-8' },
      }
    );
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON-LD COAR Notify payload' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const notificationId = String(body.id ?? `urn:uuid:${crypto.randomUUID()}`);
  const originObj = (body.origin ?? {}) as Record<string, unknown>;
  const targetObj = (body.target ?? {}) as Record<string, unknown>;
  const objectObj = (body.object ?? {}) as Record<string, unknown>;
  const pattern = Array.isArray(body.type) ? body.type.join(' ') : String(body.type ?? 'Offer');

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (supabaseUrl && serviceRoleKey) {
    const sb = createClient(supabaseUrl, serviceRoleKey);
    const { error } = await sb.from('coar_notifications').insert({
      notification_id: notificationId,
      direction: 'Inbound',
      pattern: pattern.slice(0, 120),
      origin_inbox: String(originObj.inbox ?? originObj.id ?? 'https://external-overlay.org/inbox'),
      target_inbox: String(targetObj.inbox ?? req.url),
      object_uri: String(objectObj.id ?? objectObj['ietf:cite-as'] ?? ''),
      status: 'Received',
      payload: body,
    });
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  }

  return new Response(
    JSON.stringify({
      accepted: true,
      notificationId,
      pattern,
      timestamp: new Date().toISOString(),
    }),
    {
      status: 202,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
});
