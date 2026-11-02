import {
  affectedUserIds,
  entitlementFromSubscriber,
  secretsMatch,
} from '../../../../supabase/functions/_shared/premium';
import { isPremiumActive, yearlySavingsPercent } from '../rules';

const USER = '3b241101-e2bb-4255-8caf-4136c566a962';
const OTHER = '8f14e45f-ceea-467a-9575-0f4e4c4a3f2b';

describe('affectedUserIds', () => {
  it('collects the buyer, aliases and both sides of a transfer, skipping anonymous ids', () => {
    expect(
      affectedUserIds({
        event: {
          type: 'TRANSFER',
          app_user_id: USER.toUpperCase(),
          original_app_user_id: '$RCAnonymousID:abc',
          aliases: [USER, '$RCAnonymousID:abc'],
          transferred_from: [OTHER],
          transferred_to: [USER],
        },
      }),
    ).toEqual([USER, OTHER]);
  });

  it('returns an empty list for the dashboard test event', () => {
    expect(affectedUserIds({ event: { type: 'TEST', app_user_id: '$RCAnonymousID:x' } })).toEqual(
      [],
    );
  });

  it('rejects bodies that are not RevenueCat events', () => {
    expect(affectedUserIds(null)).toBeNull();
    expect(affectedUserIds({ hello: 'world' })).toBeNull();
  });
});

describe('entitlementFromSubscriber', () => {
  const subscriber = (overrides: Record<string, unknown> = {}) => ({
    subscriber: {
      entitlements: {
        premium: {
          expires_date: '2027-01-01T00:00:00Z',
          product_identifier: 'wanderlog_premium_yearly',
        },
      },
      subscriptions: {
        wanderlog_premium_yearly: {
          store: 'app_store',
          period_type: 'trial',
          unsubscribe_detected_at: null,
          billing_issues_detected_at: null,
          ...overrides,
        },
      },
    },
  });

  it('maps an active trial', () => {
    expect(entitlementFromSubscriber(USER, subscriber())).toEqual({
      user_id: USER,
      product_id: 'wanderlog_premium_yearly',
      store: 'app_store',
      period_type: 'trial',
      expires_at: '2027-01-01T00:00:00Z',
      will_renew: true,
      billing_issue: false,
    });
  });

  it('notes a cancelled auto-renew and billing problems', () => {
    const row = entitlementFromSubscriber(
      USER,
      subscriber({
        unsubscribe_detected_at: '2026-11-01T10:00:00Z',
        billing_issues_detected_at: '2026-11-01T11:00:00Z',
      }),
    );
    expect(row?.will_renew).toBe(false);
    expect(row?.billing_issue).toBe(true);
  });

  it('treats a lifetime purchase as never expiring', () => {
    const row = entitlementFromSubscriber(USER, {
      subscriber: {
        entitlements: { premium: { expires_date: null, product_identifier: 'lifetime' } },
        subscriptions: {},
      },
    });
    expect(row).toMatchObject({ expires_at: null, store: 'unknown', period_type: 'normal' });
  });

  it('returns null when the user has no Premium entitlement', () => {
    expect(entitlementFromSubscriber(USER, { subscriber: { entitlements: {} } })).toBeNull();
    expect(entitlementFromSubscriber(USER, 'nope')).toBeNull();
  });
});

describe('secretsMatch', () => {
  it('accepts only the exact secret', () => {
    expect(secretsMatch('s3cret-value', 's3cret-value')).toBe(true);
    expect(secretsMatch('s3cret-valuX', 's3cret-value')).toBe(false);
    expect(secretsMatch('s3cret', 's3cret-value')).toBe(false);
    expect(secretsMatch('s3cret-value-and-more', 's3cret-value')).toBe(false);
  });

  it('never matches when no secret is configured', () => {
    expect(secretsMatch('', '')).toBe(false);
  });
});

describe('isPremiumActive', () => {
  const now = new Date('2026-11-01T12:00:00Z');

  it('follows the expiry date', () => {
    expect(isPremiumActive({ expires_at: '2026-11-02T00:00:00Z' }, now)).toBe(true);
    expect(isPremiumActive({ expires_at: '2026-11-01T11:59:59Z' }, now)).toBe(false);
  });

  it('treats no expiry as lifetime and no row as free', () => {
    expect(isPremiumActive({ expires_at: null }, now)).toBe(true);
    expect(isPremiumActive(null, now)).toBe(false);
  });
});

describe('yearlySavingsPercent', () => {
  it('rounds down so we never overstate the saving', () => {
    // 12 × 4.99 = 59.88; 39.99 is 33.2% less.
    expect(yearlySavingsPercent(4.99, 39.99)).toBe(33);
  });

  it('returns null when yearly is not cheaper or a price is missing', () => {
    expect(yearlySavingsPercent(4.99, 59.88)).toBeNull();
    expect(yearlySavingsPercent(0, 39.99)).toBeNull();
    expect(yearlySavingsPercent(Number.NaN, 39.99)).toBeNull();
  });
});
