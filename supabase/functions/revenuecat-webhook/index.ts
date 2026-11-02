// revenuecat-webhook: RevenueCat calls this after every purchase, renewal, cancellation,
// expiration or transfer. We don't trust the event body: it only tells us *who* changed.
// For each of those users we ask RevenueCat's REST API for the current state and store it in
// public.entitlements (service role). RLS and ai-write then read it via private.is_premium().
//
// Secrets: REVENUECAT_WEBHOOK_SECRET (the Authorization header set in the RevenueCat dashboard)
// and REVENUECAT_SECRET_API_KEY (a V1 secret key, read-only use).

import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

import { json } from '../_shared/http.ts';
import { affectedUserIds, entitlementFromSubscriber, secretsMatch } from '../_shared/premium.ts';

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing Edge Function secret ${name}`);
  return value;
}

async function fetchSubscriber(userId: string): Promise<unknown> {
  const response = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
    {
      headers: { Authorization: `Bearer ${env('REVENUECAT_SECRET_API_KEY')}` },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) throw new Error(`RevenueCat ${response.status}: ${await response.text()}`);
  return response.json();
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // RevenueCat sends the configured value verbatim; accept it with or without "Bearer ".
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!secretsMatch(given, Deno.env.get('REVENUECAT_WEBHOOK_SECRET') ?? '')) {
    return json({ error: 'Unauthorized' }, 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Body must be JSON' }, 400);
  }
  const userIds = affectedUserIds(body);
  if (userIds === null) return json({ error: 'Not a RevenueCat event' }, 400);
  // e.g. the dashboard's TEST event, or an anonymous user who never logged in.
  if (userIds.length === 0) return json({ synced: 0 });

  try {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    });
    // Only users that exist in Wanderlog (the foreign key would reject others).
    const { data: profiles, error: profilesError } = await admin
      .from('profiles')
      .select('id')
      .in('id', userIds);
    if (profilesError) throw profilesError;

    for (const { id } of profiles) {
      const row = entitlementFromSubscriber(id, await fetchSubscriber(id));
      const { error } = row
        ? await admin
            .from('entitlements')
            .upsert({ ...row, synced_at: new Date().toISOString() }, { onConflict: 'user_id' })
        : await admin.from('entitlements').delete().eq('user_id', id);
      if (error) throw error;
    }
    return json({ synced: profiles.length });
  } catch (error) {
    // A non-2xx makes RevenueCat retry later, which is what we want.
    console.error('revenuecat-webhook', error);
    return json({ error: 'Something went wrong' }, 500);
  }
});
