// Supabase Edge Function: iso-18626
// Standards-compliant ISO 18626 Resource Sharing Interlibrary Loan (ILL) JSON bridge (#34).
// Accepts GET spec discovery & POST Request / SupplyingAgencyMessage payloads. Deploy with verify_jwt = false.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-iso18626-agency',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method === 'GET') {
    return new Response(
      JSON.stringify({
        protocol: 'ISO 18626:2021',
        agencyId: 'IN-NALANDA-LIB',
        agencyName: 'Nalanda Open Community Library (DELNET Partner)',
        supportedMessages: ['Request', 'SupplyingAgencyMessage', 'RequestingAgencyMessage'],
        endpoint: req.url,
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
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
    return new Response(JSON.stringify({ error: 'Invalid ISO 18626 JSON body' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const header = (body.header ?? {}) as Record<string, unknown>;
  const requestingAgencyId = String(header.requestingAgencyId ?? 'PARTNER-AGENCY');
  const supplyingAgencyId = String(header.supplyingAgencyId ?? 'IN-NALANDA-LIB');
  const messageType = String(body.messageType ?? 'Request');
  const msgId = `ISO18626-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  // Optional status lookup if authorized Bearer JWT supplied
  const authHeader = req.headers.get('authorization');
  if (authHeader && body.illRequestId) {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (supabaseUrl && supabaseAnonKey) {
      const sb = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      await sb
        .from('ill_requests')
        .update({
          iso18626_message_id: msgId,
          iso18626_payload: body,
        })
        .eq('id', String(body.illRequestId));
    }
  }

  const confirmation = {
    messageType: 'RequestConfirmation',
    header: {
      supplyingAgencyId,
      requestingAgencyId,
      timestamp: new Date().toISOString(),
      supplyingAgencyRequestId: msgId,
      multipleItemRequestId: body.illRequestId ?? null,
    },
    confirmStatus: 'OK',
    receivedMessageType: messageType,
  };

  return new Response(JSON.stringify(confirmation, null, 2), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
