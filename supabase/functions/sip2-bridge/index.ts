// Supabase Edge Function: sip2-bridge
// HTTPS SIP2 Bridge for self-checkout kiosks, RFID pads, and ESP32/Raspberry Pi desk scanners.
// Supports SIP2 command codes: 99 (SC Status), 11 (Checkout), 09 (Checkin), 63 (Patron Information).
// Translates SIP2 commands into Supabase RLS-enforced RPC calls (`kiosk_checkout_by_codes`, `return_copy`).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, x-sip2-secret, content-type',
};

interface Sip2Request {
  command?: '99' | '63' | '11' | '09';
  member_code?: string;
  item_barcode?: string;
  institution_id?: string;
}

function sip2Timestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}    ${pad(
    now.getUTCHours()
  )}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Sip2Request;
    const cmd = body.command ?? '99';
    const inst = (body.institution_id ?? 'NALANDA').trim();
    const ts = sip2Timestamp();

    if (cmd === '99') {
      return new Response(
        JSON.stringify({
          code: '98',
          online: true,
          sip2_frame: `98YYYYYY010010${ts}2.00AO${inst}|BXYYYYYYYYYYYNYYNN|`,
          message: 'Nalanda HTTPS SIP2 Bridge online',
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const authHeader = req.headers.get('authorization');
    const sipSecretHeader = req.headers.get('x-sip2-secret');
    const configuredSecret = Deno.env.get('SIP2_BRIDGE_SECRET');

    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    let client;

    if (configuredSecret && sipSecretHeader === configuredSecret && serviceRoleKey) {
      client = createClient(supabaseUrl, serviceRoleKey);
    } else if (authHeader) {
      client = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
    } else {
      return new Response(
        JSON.stringify({
          error: 'Authentication required: supply staff/patron Bearer JWT or configured x-sip2-secret.',
        }),
        { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    if (cmd === '11') {
      const memberCode = (body.member_code ?? '').trim();
      const itemBarcode = (body.item_barcode ?? '').trim();
      if (!memberCode || !itemBarcode) {
        return new Response(
          JSON.stringify({ code: '12', ok: false, error: 'member_code and item_barcode required' }),
          { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const { data, error } = await client.rpc('kiosk_checkout_by_codes', {
        p_member_code: memberCode,
        p_barcode: itemBarcode,
      });

      if (error) {
        return new Response(
          JSON.stringify({
            code: '12',
            ok: false,
            sip2_frame: `120NNU${ts}AO${inst}|AA${memberCode}|AB${itemBarcode}|AF${error.message}|`,
            error: error.message,
          }),
          { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const loan = data as { id: string; due_date?: string };
      return new Response(
        JSON.stringify({
          code: '12',
          ok: true,
          loan,
          sip2_frame: `121NNY${ts}AO${inst}|AA${memberCode}|AB${itemBarcode}|AH${loan?.due_date ?? ''}|AFChecked out|`,
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    if (cmd === '09') {
      const itemBarcode = (body.item_barcode ?? '').trim();
      if (!itemBarcode) {
        return new Response(
          JSON.stringify({ code: '10', ok: false, error: 'item_barcode required' }),
          { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
      const { data: copyRow } = await client
        .from('copies')
        .select('id, copy_code, barcode')
        .or(`barcode.eq.${itemBarcode},copy_code.eq.${itemBarcode}`)
        .maybeSingle();

      if (!copyRow?.id) {
        return new Response(
          JSON.stringify({ code: '10', ok: false, error: 'Copy not found' }),
          { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const { data, error } = await client.rpc('return_copy', { p_copy_id: copyRow.id });
      if (error) {
        return new Response(
          JSON.stringify({ code: '10', ok: false, error: error.message }),
          { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          code: '10',
          ok: true,
          result: data,
          sip2_frame: `101YNN${ts}AO${inst}|AB${itemBarcode}|AFReturned cleanly|`,
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    if (cmd === '63') {
      const memberCode = (body.member_code ?? '').trim();
      const { data: member } = await client
        .from('members')
        .select('id, member_code, full_name, status')
        .eq('member_code', memberCode)
        .maybeSingle();
      if (!member) {
        return new Response(JSON.stringify({ code: '64', valid: false, error: 'Patron not found' }), {
          status: 404,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          code: '64',
          valid: member.status === 'Active',
          member,
          sip2_frame: `64              000${ts}AO${inst}|AA${member.member_code}|AE${member.full_name}|BL${
            member.status === 'Active' ? 'Y' : 'N'
          }|`,
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: `Unsupported SIP2 command: ${cmd}` }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
