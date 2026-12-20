// Supabase Edge Function: sushi-counter
// COUNTER Release 5.1 OpenAPI SUSHI Usage Harvesting endpoint (#31).
// Serves /status, /reports, and ?report=tr_b1|tr_j1|ir cleanly over HTTPS JSON without PII.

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

  const url = new URL(req.url);
  const path = url.pathname.toLowerCase();
  const reportParam = (url.searchParams.get('report') ?? '').toUpperCase();

  if (path.endsWith('/status')) {
    return new Response(
      JSON.stringify([
        {
          Description: 'Nalanda Library COUNTER Release 5.1 SUSHI API',
          Service_Active: true,
          Registry_URL: url.origin + url.pathname,
          Note: 'Zero patron PII; open-access & aggregated circulation metrics.',
        },
      ]),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  if (path.endsWith('/reports') && !reportParam) {
    return new Response(
      JSON.stringify([
        { Report_Name: 'Book Requests', Report_ID: 'TR_B1', Release: '5.1', Report_Description: 'Full-Text / Title Requests excluding OA_Gold' },
        { Report_Name: 'Journal Requests', Report_ID: 'TR_J1', Release: '5.1', Report_Description: 'Journal / Serial Requests across OA_Gold and Controlled' },
        { Report_Name: 'Item Requests', Report_ID: 'IR', Release: '5.1', Report_Description: 'Granular Chapter / Thesis / Repository Item Usage' },
      ]),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const reportId =
    reportParam === 'TR_J1' || reportParam === 'IR' || reportParam === 'TR_B1'
      ? reportParam
      : 'TR_B1';

  const sb = createClient(supabaseUrl, supabaseAnonKey);
  const { data, error } = await sb.rpc('get_counter_r51_summary', { p_report_id: reportId });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const payload = {
    Report_Header: {
      Created: new Date().toISOString(),
      Created_By: 'Nalanda Library Consortium',
      Release: '5.1',
      Report_ID: reportId,
      Report_Name:
        reportId === 'TR_B1'
          ? 'Book Requests (Release 5.1)'
          : reportId === 'TR_J1'
            ? 'Journal Requests (Release 5.1)'
            : 'Item Requests (Release 5.1)',
      Institution_Name: 'Nalanda Open Community Library',
    },
    Report_Items: rows.map((r) => ({
      Title: r.title,
      Publisher: r.package_name,
      Access_Type: r.access_type,
      Performance: [
        {
          Period: { Begin_Date: `${r.reporting_period}-01`, End_Date: `${r.reporting_period}-28` },
          Instance: [{ Metric_Type: r.metric_type, Count: r.request_count }],
        },
      ],
    })),
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
