import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { supabase } from './supabase';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Trips and steps are saved for offline use for 7 days (features/offline);
      // a query dropped from memory earlier would also be dropped from the saved cache.
      gcTime: 7 * 24 * 60 * 60_000,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

// Refetch stale queries when the app comes back to the foreground (the web does this itself).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
}

// Never show one account's cached data to the next person who signs in on this device.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') queryClient.clear();
});
