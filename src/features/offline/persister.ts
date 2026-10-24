import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

import { deleteValue, readValue, writeValue } from './db';

const KEY = 'query-client';
/** Saving on every cache change would be wasteful; save at most once a second. */
const THROTTLE_MS = 1000;

/** Keeps the query cache and queued writes in SQLite between app launches. */
export function createPersister(): Persister {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: PersistedClient | null = null;

  const write = async () => {
    timer = null;
    const client = latest;
    latest = null;
    if (client) await writeValue(KEY, JSON.stringify(client));
  };

  return {
    persistClient: (client) => {
      latest = client;
      timer ??= setTimeout(() => void write(), THROTTLE_MS);
    },
    restoreClient: async () => {
      const value = await readValue(KEY);
      return value ? (JSON.parse(value) as PersistedClient) : undefined;
    },
    removeClient: () => deleteValue(KEY),
  };
}
