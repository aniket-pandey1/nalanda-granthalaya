// Supabase Edge Function: notify-patrons
// Dispatches transactional email alerts via Resend (or logs structured payload) for overdue, upcoming due, and ready holds.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface NotificationRecipient {
  type: 'overdue' | 'upcoming_due' | 'hold_ready';
  email: string;
  name: string;
  book_title: string;
  due_date?: string;
  amount?: number;
  currency?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
  const fromEmail = Deno.env.get('LIBRARY_FROM_EMAIL') ?? 'library@nalanda-granthalaya.example.com';

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase service configuration' }), {
      status: 500,
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const body = await req.json().catch(() => ({}));
  const { data: scanResult, error } = await supabase.rpc('process_overdue_loans', {
    p_scan_date: body.scan_date ?? new Date().toISOString().slice(0, 10),
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const notifications: NotificationRecipient[] = scanResult?.notifications ?? [];
  let sentCount = 0;

  if (resendApiKey && notifications.length > 0) {
    for (const item of notifications) {
      const subject =
        item.type === 'overdue'
          ? `Overdue Library Notice: ${item.book_title}`
          : item.type === 'hold_ready'
            ? `Hold Ready for Pickup: ${item.book_title}`
            : `Due Soon Reminder: ${item.book_title}`;

      const text =
        item.type === 'overdue'
          ? `Hello ${item.name},\n\n"${item.book_title}" was due on ${item.due_date} and is currently overdue. Accrued fine: ${item.currency ?? 'INR'} ${Number(item.amount ?? 0).toFixed(2)}.\n\nPlease return or renew at the Nalanda Granthalaya library portal.`
          : `Hello ${item.name},\n\nFriendly reminder that "${item.book_title}" is due on ${item.due_date}.`;

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [item.email],
          subject,
          text,
        }),
      });
      if (res.ok) sentCount += 1;
    }
  }

  return new Response(
    JSON.stringify({
      scan_result: scanResult,
      emails_dispatched: sentCount,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
