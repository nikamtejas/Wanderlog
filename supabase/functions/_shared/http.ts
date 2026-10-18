import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.118.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/**
 * A Supabase client that acts as the caller, so every query goes through RLS,
 * plus the verified user. Returns null when the request isn't signed in.
 */
export async function asCaller(
  req: Request,
): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return null;
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.auth.getUser(authorization.slice('Bearer '.length));
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

/** Shared request handling: CORS preflight, POST only, JSON body, signed-in caller. */
export function serveJson(
  handler: (
    body: unknown,
    caller: { supabase: SupabaseClient; user: User },
  ) => Promise<Response>,
) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const caller = await asCaller(req);
    if (!caller) return json({ error: 'Not signed in' }, 401);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ error: 'Body must be JSON' }, 400);
    }

    try {
      return await handler(body, caller);
    } catch (error) {
      // Log the detail for us; never send internals (or secrets) back to the app.
      console.error(error);
      return json({ error: 'Something went wrong' }, 500);
    }
  });
}
