// Supabase Edge Function: embed-book
// Generates 384-dimensional neural embeddings on Supabase Edge Runtime using built-in gte-small (Free Tier).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Supabase: {
  ai: {
    Session: new (model: string) => {
      run: (
        text: string,
        opts?: { mean_pool?: boolean; normalize?: boolean }
      ) => Promise<number[]>;
    };
  };
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const aiSession = new Supabase.ai.Session('gte-small');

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
    const body = (await req.json().catch(() => ({}))) as {
      input?: string;
      book_id?: string;
      backfill_all?: boolean;
    };

    if (typeof body.input === 'string' && body.input.trim().length > 0 && !body.book_id && !body.backfill_all) {
      const vec = await aiSession.run(body.input.trim(), {
        mean_pool: true,
        normalize: true,
      });
      return new Response(JSON.stringify({ embedding: vec, dimensions: vec.length }), {
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !serviceKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase service configuration' }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // Authorize caller: service role OR signed-in staff user
    const authHeader = req.headers.get('Authorization') ?? '';
    const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
    const isServiceCaller = bearer === serviceKey;

    if (!isServiceCaller) {
      const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (!userData.user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      const adminCheck = createClient(supabaseUrl, serviceKey);
      const { data: member } = await adminCheck
        .from('members')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();
      if (!member || (member.role !== 'admin' && member.role !== 'librarian')) {
        return new Response(JSON.stringify({ error: 'Staff privileges required' }), {
          status: 403,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const query = supabase
      .from('books')
      .select('id,title,authors,genres,tags,concept_tags,synopsis,language')
      .eq('is_archived', false);

    const { data: books, error } = body.book_id
      ? await query.eq('id', body.book_id)
      : await query;

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    let updated = 0;
    for (const book of books ?? []) {
      const corpus = [
        book.title,
        ...(book.authors ?? []),
        ...(book.genres ?? []),
        ...(book.tags ?? []),
        ...(book.concept_tags ?? []),
        book.synopsis ?? '',
        book.language ?? '',
      ]
        .filter(Boolean)
        .join(' ');
      const vec = await aiSession.run(corpus, { mean_pool: true, normalize: true });
      const vecLiteral = `[${vec.join(',')}]`;
      const { error: upErr } = await supabase
        .from('books')
        .update({ embedding_384: vecLiteral })
        .eq('id', book.id);
      if (!upErr) updated += 1;
    }

    return new Response(JSON.stringify({ updated, model: 'Supabase/gte-small', dimensions: 384 }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Inference error' }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
});
