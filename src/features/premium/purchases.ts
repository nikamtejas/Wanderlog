// Thin wrapper around the RevenueCat SDK. The RevenueCat user id is always the Supabase user
// id, so the revenuecat-webhook function knows whose entitlement changed.
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo } from 'react-native-purchases';

import { PREMIUM_ENTITLEMENT } from '../../../supabase/functions/_shared/premium';

// Public SDK keys (safe in the app). Web purchases come later with Stripe (T-6.1).
const apiKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});

/** False on web and in builds without RevenueCat keys: Premium can't be bought there. */
export const purchasesAvailable = Platform.OS !== 'web' && !!apiKey;

let configured = false;

/** Ties purchases to the signed-in user. Safe to call again after switching accounts. */
export async function connectPurchases(userId: string): Promise<void> {
  if (!purchasesAvailable || !apiKey) return;
  if (!configured) {
    Purchases.configure({ apiKey, appUserID: userId });
    configured = true;
    return;
  }
  await Purchases.logIn(userId);
}

/** On sign-out, so the next person on this phone doesn't inherit Premium. */
export async function disconnectPurchases(): Promise<void> {
  if (!configured) return;
  if (!(await Purchases.isAnonymous())) await Purchases.logOut();
}

export function hasPremium(info: CustomerInfo): boolean {
  return info.entitlements.active[PREMIUM_ENTITLEMENT] !== undefined;
}

/** The store's own answer, which is ahead of the webhook for a few seconds after buying. */
export async function deviceHasPremium(): Promise<boolean> {
  if (!configured) return false;
  return hasPremium(await Purchases.getCustomerInfo());
}

export function isUserCancelled(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'userCancelled' in error
    ? error.userCancelled === true
    : false;
}
