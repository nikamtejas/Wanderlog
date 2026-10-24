import { useMutationState } from '@tanstack/react-query';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { dbErrorMessage } from '../../trips/errors';
import { useIsOnline } from '../network';
import { onSyncIssue, OFFLINE_SCOPE, SyncConflictError } from '../sync';

const t = strings.offline;

function issueMessage(error: unknown): string {
  if (error instanceof SyncConflictError) {
    return error.reason === 'newer' ? t.conflictNewer : t.conflictDeleted;
  }
  return t.syncFailed(dbErrorMessage(error as Error));
}

/** Offline / syncing banner at the top of every screen, plus toasts for failed syncs. */
export function OfflineStatus() {
  const toast = useToast();
  const online = useIsOnline();
  const waiting = useMutationState({
    filters: { status: 'pending', predicate: (m) => m.options.scope?.id === OFFLINE_SCOPE.id },
  }).length;

  useEffect(
    () => onSyncIssue((error) => toast.show({ message: issueMessage(error), type: 'error' })),
    [toast],
  );

  if (online && waiting === 0) return null;
  const message = online ? t.syncing(waiting) : waiting > 0 ? t.offlineWaiting(waiting) : t.offline;
  return <Banner message={message} offline={!online} />;
}

function Banner({ message, offline }: { message: string; offline: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={FadeInUp}
      exiting={FadeOutUp}
      pointerEvents="none"
      style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0 }}
      className="items-center px-4"
    >
      <View
        className="flex-row items-center gap-2 rounded-full border border-line bg-surface px-4 py-2"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Icon
          name={offline ? 'cloud-offline-outline' : 'sync-outline'}
          size={16}
          color={colors.inkMuted}
        />
        <Text variant="caption">{message}</Text>
      </View>
    </Animated.View>
  );
}
