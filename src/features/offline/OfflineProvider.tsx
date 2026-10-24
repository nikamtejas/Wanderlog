import {
  defaultShouldDehydrateMutation,
  defaultShouldDehydrateQuery,
  hashKey,
  type QueryClient,
} from '@tanstack/react-query';
import {
  PersistQueryClientProvider,
  type PersistQueryClientOptions,
} from '@tanstack/react-query-persist-client';
import type { ReactNode } from 'react';

import { registerDiaryMutations } from '../diary/api';
import { expenseKeys, registerExpenseMutations } from '../expenses/api';
import { registerStepMutations } from '../steps/api';
import { registerTripMutations } from '../trips/api';
import './network';
import { createPersister } from './persister';

/** Query and mutation key roots that work offline ('fx': exchange rates, cached per day). */
const OFFLINE_ROOTS = new Set(['trips', 'steps', 'diary', 'expenses', 'fx']);

/** Cached data older than this is dropped on start. Must not exceed the queries' gcTime. */
export const OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60_000;

const isOfflineKey = (key: readonly unknown[] | undefined) =>
  !!key &&
  (OFFLINE_ROOTS.has(String(key[0])) || hashKey(key) === hashKey(expenseKeys.homeCurrency));

const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: createPersister(),
  maxAge: OFFLINE_MAX_AGE_MS,
  // Bump when cached shapes change, so old caches are thrown away instead of misread.
  buster: 'offline-v1',
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      defaultShouldDehydrateQuery(query) && isOfflineKey(query.queryKey),
    // Only writes still waiting for a connection; their code comes from setMutationDefaults.
    shouldDehydrateMutation: (mutation) =>
      defaultShouldDehydrateMutation(mutation) && isOfflineKey(mutation.options.mutationKey),
  },
};

/**
 * Registers the code for queued writes. Must run before the cache is restored, so
 * writes saved in an earlier session know how to resume.
 */
export function setupOfflineMutations(client: QueryClient) {
  registerTripMutations(client);
  registerStepMutations(client);
  registerDiaryMutations(client);
  registerExpenseMutations(client);
}

/** QueryClientProvider that also restores the saved cache and resumes queued writes. */
export function OfflineQueryProvider({
  client,
  children,
}: {
  client: QueryClient;
  children: ReactNode;
}) {
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={persistOptions}
      onSuccess={() => void client.resumePausedMutations()}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
