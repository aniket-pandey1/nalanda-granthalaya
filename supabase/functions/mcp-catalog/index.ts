// Supabase Edge Function: mcp-catalog
// Exposes a read-only Model Context Protocol (JSON-RPC 2.0) discovery endpoint
// supporting `initialize`, `tools/list`, and `tools/call` over public catalog & repository holdings.
// Inspired by RAG-MCP (arXiv:2505.03275). Deploy with verify_jwt = false.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TOOLS = [
  {
    name: 'search_catalog',
    description: 'Search public non-archived library books by keyword across title, authors, or genres.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' }, limit: { type: 'number' } },
      required: ['query'],
    },
  },
  {
    name: 'check_availability',
    description: 'Return real-time physical copy status & branch locations for a book UUID.',
    inputSchema: {
      type: 'object',
      properties: { book_id: { type: 'string' } },
      required: ['book_id'],
    },
  },
  {
    name: 'cite_verified_work',
    description: 'Verify exact ISBN/DOI metadata for a catalog title or institutional repository preprint.',
    inputSchema: {
      type: 'object',
      properties: { identifier: { type: 'string' } },
      required: ['identifier'],
    },
  },
  {
    name: 'search_repository',
    description: 'Search published Institutional Repository theses, preprints, datasets & SWHID records.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
  },
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method === 'GET') {
    return new Response(
      JSON.stringify(
        {
          name: 'nalanda-library-mcp',
          protocolVersion: '2025-03-26',
          capabilities: { tools: {} },
          tools: TOOLS,
        },
        null,
        2
      ),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let body: { id?: unknown; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON-RPC payload' } }),
      { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const rpcId = body.id ?? 1;
  if (body.method === 'initialize') {
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'nalanda-library-mcp', version: '1.0.0' },
          capabilities: { tools: {} },
        },
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  if (body.method === 'tools/list') {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: rpcId, result: { tools: TOOLS } }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  if (body.method === 'tools/call') {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const sb = createClient(supabaseUrl, supabaseAnonKey);
    const toolName = body.params?.name ?? '';
    const args = body.params?.arguments ?? {};

    if (toolName === 'search_catalog') {
      const q = String(args.query ?? '').toLowerCase();
      const lim = Math.max(1, Math.min(20, Number(args.limit ?? 8)));
      const { data } = await sb
        .from('books')
        .select('id,title,authors,pub_year,isbn_13,call_number,genres')
        .eq('is_archived', false)
        .limit(40);
      const matched = ((data ?? []) as Array<Record<string, unknown>>)
        .filter((b) =>
          !q ||
          String(b.title ?? '').toLowerCase().includes(q) ||
          JSON.stringify(b.authors ?? []).toLowerCase().includes(q)
        )
        .slice(0, lim);
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id: rpcId, result: { content: [{ type: 'text', text: JSON.stringify(matched) }] } }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    if (toolName === 'check_availability') {
      const bookId = String(args.book_id ?? '');
      const { data } = await sb
        .from('copies')
        .select('copy_code,barcode,branch,shelf_location,status')
        .eq('book_id', bookId);
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id: rpcId, result: { content: [{ type: 'text', text: JSON.stringify(data ?? []) }] } }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    if (toolName === 'search_repository') {
      const q = String(args.query ?? '').toLowerCase();
      const { data } = await sb
        .from('repository_items')
        .select('id,title,authors,doi,concept_doi,version_number,swhid,license,publication_year')
        .eq('status', 'Published')
        .limit(20);
      const matched = ((data ?? []) as Array<Record<string, unknown>>).filter(
        (r) => !q || String(r.title ?? '').toLowerCase().includes(q)
      );
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id: rpcId, result: { content: [{ type: 'text', text: JSON.stringify(matched) }] } }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    if (toolName === 'cite_verified_work') {
      const id = String(args.identifier ?? '').trim();
      const { data } = await sb
        .from('books')
        .select('id,title,authors,publisher,pub_year,isbn_13,doi')
        .or(`isbn_13.eq.${id},doi.eq.${id}`)
        .limit(1);
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id: rpcId, result: { content: [{ type: 'text', text: JSON.stringify(data ?? []) }] } }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }
  }

  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: 'Method or tool not found' } }),
    { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } }
  );
});
