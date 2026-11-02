// Pure helpers for the revenuecat-webhook function. No Deno APIs here, so Jest can test them.

/** The RevenueCat entitlement identifier that unlocks Wanderlog Premium. */
export const PREMIUM_ENTITLEMENT = 'premium';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Every Supabase user a webhook event may have changed. The app logs in to RevenueCat with
 * the Supabase user id, so anonymous RevenueCat ids ($RCAnonymousID:…) are skipped.
 * Transfers name both the old and the new owner. Returns null for a malformed body.
 */
export function affectedUserIds(body: unknown): string[] | null {
  if (!isRecord(body) || !isRecord(body.event)) return null;
  const event = body.event;
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && UUID.test(value)) ids.add(value.toLowerCase());
  };
  add(event.app_user_id);
  add(event.original_app_user_id);
  for (const key of ['aliases', 'transferred_from', 'transferred_to'] as const) {
    const list = event[key];
    if (Array.isArray(list)) list.forEach(add);
  }
  return [...ids];
}

export type EntitlementRow = {
  user_id: string;
  product_id: string;
  store: string;
  period_type: string;
  expires_at: string | null;
  will_renew: boolean;
  billing_issue: boolean;
};

/**
 * The entitlements row for one user from RevenueCat's GET /v1/subscribers/{id} response,
 * or null when the user has never had Premium (or it was transferred away).
 * Expired Premium is kept as a row with a past expires_at; private.is_premium() ignores it.
 */
export function entitlementFromSubscriber(userId: string, response: unknown): EntitlementRow | null {
  if (!isRecord(response) || !isRecord(response.subscriber)) return null;
  const subscriber = response.subscriber;
  const entitlements = isRecord(subscriber.entitlements) ? subscriber.entitlements : {};
  const premium = entitlements[PREMIUM_ENTITLEMENT];
  if (!isRecord(premium)) return null;

  const productId = stringOrNull(premium.product_identifier);
  if (!productId) return null;

  const subscriptions = isRecord(subscriber.subscriptions) ? subscriber.subscriptions : {};
  const subscription = isRecord(subscriptions[productId]) ? subscriptions[productId] : null;

  return {
    user_id: userId,
    product_id: productId,
    store: stringOrNull(subscription?.store) ?? 'unknown',
    // Lifetime purchases have no subscription entry.
    period_type: stringOrNull(subscription?.period_type) ?? 'normal',
    expires_at: stringOrNull(premium.expires_date),
    will_renew: subscription ? subscription.unsubscribe_detected_at == null : false,
    billing_issue: subscription ? subscription.billing_issues_detected_at != null : false,
  };
}

/** Compares secrets without leaking their length or content through timing. */
export function secretsMatch(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i += 1) diff |= (a[i] ?? 0) ^ b[i]!;
  return diff === 0 && expected.length > 0;
}
