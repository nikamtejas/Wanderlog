import type { Mutation } from '@tanstack/react-query';

import type { EditStamp } from '../offline/sync';

export type SaveDiaryVars = { id: string; tripId: string; date: string; body: string } & EditStamp;

/** Autosave queues a write per pause in typing; only the newest one per day needs to run. */
export function isSuperseded(mutations: readonly Mutation[], vars: SaveDiaryVars) {
  return mutations.some((mutation) => {
    const other = mutation.state.variables as SaveDiaryVars | undefined;
    return (
      mutation.state.status === 'pending' &&
      mutation.options.mutationKey?.[0] === 'diary' &&
      mutation.options.mutationKey[1] === 'save' &&
      other?.id === vars.id &&
      Date.parse(other.editedAt) > Date.parse(vars.editedAt)
    );
  });
}
