import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  isCountryCode,
  isSupportedCurrency,
  type CountryCode,
  type CurrencyCode,
} from './countries';

const KEY = 'wanderlog.onboarding.v1';

export type OnboardingPrefs = {
  completed: boolean;
  country: CountryCode | null;
  currency: CurrencyCode | null;
  /** Currency chosen before sign-up, still to be written to the profile. */
  pendingCurrencySync: boolean;
};

export const initialPrefs: OnboardingPrefs = {
  completed: false,
  country: null,
  currency: null,
  pendingCurrencySync: false,
};

/** Reads saved prefs, ignoring anything malformed (e.g. from an older app version). */
export function parsePrefs(raw: string | null): OnboardingPrefs {
  if (!raw) return initialPrefs;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return initialPrefs;
    const data = value as Record<string, unknown>;
    return {
      completed: data.completed === true,
      country:
        typeof data.country === 'string' && isCountryCode(data.country) ? data.country : null,
      currency:
        typeof data.currency === 'string' && isSupportedCurrency(data.currency)
          ? data.currency
          : null,
      pendingCurrencySync: data.pendingCurrencySync === true,
    };
  } catch {
    return initialPrefs;
  }
}

export async function loadPrefs(): Promise<OnboardingPrefs> {
  return parsePrefs(await AsyncStorage.getItem(KEY));
}

export async function savePrefs(prefs: OnboardingPrefs): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
}
