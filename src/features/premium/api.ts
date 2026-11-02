import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';

import { strings } from '@/lib/strings';
import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import {
  connectPurchases,
  deviceHasPremium,
  disconnectPurchases,
  hasPremium,
  isUserCancelled,
  purchasesAvailable,
} from './purchases';
import { isPremiumActive } from './rules';
import type { PremiumPlans, PremiumStatus } from './types';

export const premiumKeys = {
  all: ['premium'] as const,
  status: (userId: string) => [...premiumKeys.all, 'status', userId] as const,
  plans: () => [...premiumKeys.all, 'plans'] as const,
};

/** A friendly, translatable reason a purchase or restore failed. */
export class PremiumError extends Error {}

/**
 * Is the signed-in user Premium? Server row first (what RLS and AI limits use); the store's own
 * answer covers the few seconds after buying, before the webhook has arrived.
 */
export function usePremium() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: premiumKeys.status(userId ?? ''),
    enabled: !!userId,
    queryFn: async (): Promise<PremiumStatus> => {
      const { data, error } = await supabase
        .from('entitlements')
        .select('*')
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw error;
      const isPremium = isPremiumActive(data) || (await deviceHasPremium().catch(() => false));
      return { isPremium, entitlement: data };
    },
  });
}

/** Monthly and yearly packages from the current RevenueCat offering, with store prices in EUR. */
export function usePremiumPlans() {
  return useQuery({
    queryKey: premiumKeys.plans(),
    enabled: purchasesAvailable,
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<PremiumPlans> => {
      const offering = (await Purchases.getOfferings()).current;
      return { monthly: offering?.monthly ?? null, yearly: offering?.annual ?? null };
    },
  });
}

/** Buys a plan. Resolves false when the user closed the store sheet. */
export function usePurchasePremium() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (plan: PurchasesPackage): Promise<boolean> => {
      if (!purchasesAvailable) throw new PremiumError(strings.premium.errors.unavailable);
      try {
        const { customerInfo } = await Purchases.purchasePackage(plan);
        return hasPremium(customerInfo);
      } catch (error) {
        if (isUserCancelled(error)) return false;
        throw new PremiumError(strings.premium.errors.purchaseFailed);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: premiumKeys.all }),
  });
}

/** Restore purchases (required by the App Store). Resolves whether Premium was found. */
export function useRestorePremium() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<boolean> => {
      if (!purchasesAvailable) throw new PremiumError(strings.premium.errors.unavailable);
      try {
        return hasPremium(await Purchases.restorePurchases());
      } catch {
        throw new PremiumError(strings.premium.errors.restoreFailed);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: premiumKeys.all }),
  });
}

/** Mount once inside AuthProvider: logs RevenueCat in and out with the Supabase session. */
export function usePurchasesSession() {
  const userId = useAuth().session?.user.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!purchasesAvailable) return;
    const refresh = () => queryClient.invalidateQueries({ queryKey: premiumKeys.all });
    if (!userId) {
      disconnectPurchases().catch(() => undefined);
      return;
    }
    let active = true;
    let listening = false;
    connectPurchases(userId)
      .then(() => {
        if (!active) return;
        Purchases.addCustomerInfoUpdateListener(refresh);
        listening = true;
        refresh();
      })
      .catch((error: unknown) => console.warn('RevenueCat login failed', error));
    return () => {
      active = false;
      if (listening) Purchases.removeCustomerInfoUpdateListener(refresh);
    };
  }, [userId, queryClient]);
}
