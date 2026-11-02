import type { PurchasesPackage } from 'react-native-purchases';

import type { Database } from '@/types/database';

export type Entitlement = Database['public']['Tables']['entitlements']['Row'];

export type PremiumStatus = {
  isPremium: boolean;
  /** The server copy (null for users who never had Premium). Drives RLS and AI limits. */
  entitlement: Entitlement | null;
};

/** The two plans the paywall offers, from the current RevenueCat offering. */
export type PremiumPlans = {
  monthly: PurchasesPackage | null;
  yearly: PurchasesPackage | null;
};
