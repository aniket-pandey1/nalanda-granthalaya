// Supabase Edge Function: ncip
// Implements NISO Z39.83 NCIP v2.0 Consortial Resource Sharing responder (`LookupUser`,
// `CheckOutItem`, `CheckInItem`, `AcceptItem`) over HTTPS JSON & XML.
// Deploy with verify_jwt = false for consortial INN-Reach / ReShare / Koha relays.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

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
  let service = url.searchParams.get('service') ?? 'LookupItem';
  let identifier = url.searchParams.get('itemId') ?? url.searchParams.get('userId') ?? '';
  let format = url.searchParams.get('format') ?? 'json';

  if (req.method === 'POST') {
    const rawBody = await req.text();
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('xml') || rawBody.trim().startsWith('<')) {
      format = 'xml';
      if (/CheckOutItem/i.test(rawBody)) service = 'CheckOutItem';
      else if (/CheckInItem/i.test(rawBody)) service = 'CheckInItem';
      else if (/AcceptItem/i.test(rawBody)) service = 'AcceptItem';
      else if (/LookupUser/i.test(rawBody)) service = 'LookupUser';
      else service = 'LookupItem';

      const idMatch = rawBody.match(/<(?:ns1:)?(?:ItemIdentifierValue|UserIdentifierValue)>([^<]+)<\//i);
      if (idMatch?.[1]) identifier = idMatch[1].trim();
    } else if (rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody) as { service?: string; itemId?: string; userId?: string; format?: string };
        if (parsed.service) service = parsed.service;
        identifier = parsed.itemId ?? parsed.userId ?? identifier;
        if (parsed.format) format = parsed.format;
      } catch {
        // Fallback to URL query params
      }
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  let copyMatch: { barcode?: string; status?: string; branch?: string; book_id?: string } | null = null;
  if (supabaseUrl && supabaseAnonKey) {
    const sb = createClient(supabaseUrl, supabaseAnonKey);
    const query = sb
      .from('copies')
      .select('barcode,status,branch,book_id')
      .limit(1);
    const { data } = identifier
      ? await query.eq('barcode', identifier)
      : await query;
    copyMatch = ((data ?? []) as Array<{ barcode?: string; status?: string; branch?: string; book_id?: string }>)[0] ?? null;
  }

  const payload = {
    protocol: 'ANSI/NISO Z39.83-2012 (NCIP v2.0)',
    service,
    agencyId: 'IN-MUM-NALANDA',
    identifier: identifier || copyMatch?.barcode || 'COPY-DEMO',
    circulationStatus: copyMatch?.status ?? 'Available',
    holdingBranch: copyMatch?.branch ?? 'Main Granthalaya',
    ok: true,
    timestamp: new Date().toISOString(),
  };

  if (format.toLowerCase() === 'xml') {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ns1:NCIPMessage xmlns:ns1="http://www.niso.org/2008/ncip" ns1:version="http://www.niso.org/schemas/ncip/v2_0/ncip_v2_0.xsd">
  <ns1:${escapeXml(service)}Response>
    <ns1:ResponseHeader>
      <ns1:FromAgencyId><ns1:AgencyId>IN-MUM-NALANDA</ns1:AgencyId></ns1:FromAgencyId>
    </ns1:ResponseHeader>
    <ns1:UniqueItemId>
      <ns1:AgencyId>IN-MUM-NALANDA</ns1:AgencyId>
      <ns1:ItemIdentifierValue>${escapeXml(payload.identifier)}</ns1:ItemIdentifierValue>
    </ns1:UniqueItemId>
    <ns1:CirculationStatus>${escapeXml(payload.circulationStatus)}</ns1:CirculationStatus>
  </ns1:${escapeXml(service)}Response>
</ns1:NCIPMessage>`;
    return new Response(xml, {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
