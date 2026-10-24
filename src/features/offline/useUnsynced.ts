import { useMutationState } from '@tanstack/react-query';

import { OFFLINE_SCOPE } from './sync';

/** True while a queued write for this item hasn't reached the server yet. */
export function useIsUnsynced(id: string): boolean {
  return (
    useMutationState({
      filters: {
        status: 'pending',
        predicate: (mutation) =>
          mutation.options.scope?.id === OFFLINE_SCOPE.id &&
          (mutation.state.variables as { id?: unknown } | undefined)?.id === id,
      },
    }).length > 0
  );
}
