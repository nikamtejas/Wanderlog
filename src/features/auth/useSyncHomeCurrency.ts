import { useEffect } from 'react';

import { useOnboarding } from '../onboarding/OnboardingProvider';
import { updateHomeCurrency } from './api';
import { useAuth } from './AuthProvider';

/**
 * Writes the currency picked during onboarding to the new profile once a session
 * exists. Runs after sign-up only, so it never overwrites an existing account's choice.
 */
export function useSyncHomeCurrency() {
  const { session } = useAuth();
  const { prefs, update } = useOnboarding();
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId || !prefs.pendingCurrencySync || !prefs.currency) return;
    updateHomeCurrency(userId, prefs.currency)
      .then(() => update({ pendingCurrencySync: false }))
      // Keep the flag so it retries next launch; the default currency still works meanwhile.
      .catch(() => undefined);
  }, [userId, prefs.pendingCurrencySync, prefs.currency, update]);
}
