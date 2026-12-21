// Supabase Edge Function: opds-auth
// Serves Authentication for OPDS v1.0 Document (application/vnd.opds.authentication.v1.0+json)
// compatible with The Palace Project / Readium / Thorium OPDS clients. Deploy with verify_jwt = false.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve((req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const payload = {
    id: `${supabaseUrl}/functions/v1/opds-auth`,
    title: 'Nalanda Library Commons',
    description: 'Sign in with your library card or request an instant Virtual Digital Library Card.',
    links: [
      {
        rel: 'self',
        href: `${supabaseUrl}/functions/v1/opds-auth`,
        type: 'application/vnd.opds.authentication.v1.0+json',
      },
      {
        rel: 'start',
        href: `${supabaseUrl}/functions/v1/opds-v2`,
        type: 'application/opds+json',
      },
      {
        rel: 'http://opds-spec.org/shelf',
        href: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#patron',
        type: 'text/html',
      },
      {
        rel: 'register',
        href: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#auth',
        type: 'text/html',
      },
    ],
    authentication: [
      {
        type: 'http://opds-spec.org/auth/basic',
        labels: { login: 'Library Card / Email', password: 'PIN / Password' },
      },
      {
        type: 'http://opds-spec.org/auth/oauth/implicit',
        description: 'Instant Virtual Card & Supabase Auth Flow',
        links: [
          {
            rel: 'authenticate',
            href: 'https://aniket-pandey1.github.io/nalanda-granthalaya/#auth',
            type: 'text/html',
          },
        ],
      },
    ],
  };

  return new Response(req.method === 'HEAD' ? null : JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/vnd.opds.authentication.v1.0+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
});
