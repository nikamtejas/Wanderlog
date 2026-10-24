import type { MutationOptions } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';

import { readValue, writeValue } from './db';

/**
 * Offline writes are TanStack mutations that pause while offline, are saved with the
 * query cache (see persister.ts) and resume in order when the connection returns.
 */

/** All offline writes share one queue, so a trip is created before its first step. */
export const OFFLINE_SCOPE = { id: 'offline-writes' };

/** A request that failed because there was no connection, not because the server said no. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const message = (error as { message?: unknown } | null)?.message;
  return (
    typeof message === 'string' &&
    /network request failed|failed to fetch|load failed|network ?error/i.test(message)
  );
}

/** Shared settings for every mutation that should survive being offline. */
export const offlineMutation = {
  networkMode: 'online',
  scope: OFFLINE_SCOPE,
  // Keep retrying lost connections (paused while offline); give up on real errors.
  retry: (_failureCount: number, error: unknown) => isNetworkError(error),
  retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 30_000),
} satisfies Pick<MutationOptions, 'networkMode' | 'scope' | 'retry' | 'retryDelay'>;

/** Ids are made on the phone, so an item created offline can be opened and edited right away. */
export const newId = () => randomUUID();
export const nowISO = () => new Date().toISOString();

/** Postgres unique_violation: an insert that already happened (its answer was lost). */
export const isAlreadyInserted = (error: { code?: string } | null) => error?.code === '23505';

export class SyncConflictError extends Error {
  constructor(readonly reason: 'newer' | 'deleted') {
    super(`Offline edit not applied: ${reason}`);
    this.name = 'SyncConflictError';
  }
}

/** What the user edited: when, and which server version they started from. */
export type EditStamp = {
  editedAt: string;
  /** `updated_at` of the copy shown when editing began; null if it was never on the server. */
  baseUpdatedAt: string | null;
};

/** Postgres sends microseconds; cut to milliseconds so every JS engine parses it. */
const toMs = (timestamp: string) => Date.parse(timestamp.replace(/(\.\d{3})\d+/, '$1'));

const sameInstant = (a: string | null | undefined, b: string) => !!a && toMs(a) === toMs(b);

/**
 * Newest edit wins, decided on the server's `updated_at`:
 * - unchanged since the user's copy, or last changed by this phone's own queued
 *   write (e.g. two offline edits in a row): apply;
 * - changed by someone else after this edit was made: keep theirs;
 * - changed by someone else before this edit was made: apply (ours is newer);
 * - deleted: deletes win over edits.
 */
export function decideEdit(
  serverUpdatedAt: string | null,
  edit: EditStamp,
  ownLastWrite: string | null,
): 'apply' | 'newer' | 'deleted' {
  if (serverUpdatedAt === null) return 'deleted';
  if (sameInstant(edit.baseUpdatedAt, serverUpdatedAt)) return 'apply';
  if (sameInstant(ownLastWrite, serverUpdatedAt)) return 'apply';
  return toMs(serverUpdatedAt) > toMs(edit.editedAt) ? 'newer' : 'apply';
}

const ownWriteKey = (id: string) => `own-write:${id}`;

/** Remember the version this phone just wrote, so its next queued edit isn't a conflict. */
export function rememberOwnWrite(id: string, updatedAt: string | null | undefined) {
  return updatedAt ? writeValue(ownWriteKey(id), updatedAt) : Promise.resolve();
}

/** Throws SyncConflictError when the edit must not overwrite the server copy. */
export async function assertEditWins(
  id: string,
  current: { updated_at: string } | null,
  edit: EditStamp,
) {
  const decision = decideEdit(current?.updated_at ?? null, edit, await readValue(ownWriteKey(id)));
  if (decision !== 'apply') throw new SyncConflictError(decision);
}

type SyncIssueListener = (error: unknown) => void;
const listeners = new Set<SyncIssueListener>();

/** Called when a queued write finally fails; the offline provider shows a toast. */
export function reportSyncIssue(error: unknown) {
  listeners.forEach((listener) => listener(error));
}

export function onSyncIssue(listener: SyncIssueListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
