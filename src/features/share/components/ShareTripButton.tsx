import { useState } from 'react';
import { Switch, View } from 'react-native';

import { Button, IconButton, Sheet, Skeleton, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMyProfile } from '../../social/api';
import type { Trip } from '../../trips/types';
import {
  openShareSheet,
  shareConfig,
  useCreateShareLink,
  useRevokeShareLink,
  useShareLink,
  useUpdateShareLink,
} from '../api';
import { shareLinkUrl } from '../logic';

const s = strings.share;

/** Header button for the trip owner: create, share, tune and turn off the public link. */
export function ShareTripButton({ trip }: { trip: Pick<Trip, 'id' | 'title' | 'visibility'> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        icon="share-outline"
        variant="plain"
        accessibilityLabel={s.shareTrip}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title={s.sheetTitle}>
        {open ? <ShareTripBody trip={trip} /> : null}
      </Sheet>
    </>
  );
}

function ShareTripBody({ trip }: { trip: Pick<Trip, 'id' | 'title' | 'visibility'> }) {
  const { colors } = useTheme();
  const toast = useToast();
  const me = useMyProfile();
  const link = useShareLink(trip.id);
  const create = useCreateShareLink(trip.id);
  const update = useUpdateShareLink(trip.id);
  const revoke = useRevokeShareLink(trip.id);
  // Desktop browsers without a share sheet: the link stays visible to copy by hand.
  const [shareFailed, setShareFailed] = useState(false);

  const failed = () => toast.show({ message: s.actionFailed, type: 'error' });
  const share = async (token: string) => setShareFailed(!(await openShareSheet(trip.title, token)));

  if (link.isPending || me.isPending) {
    return (
      <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={60} />
        <Skeleton height={52} radius={26} />
      </View>
    );
  }

  // The database refuses links for anything a stranger couldn't see anyway.
  if (trip.visibility !== 'public' || me.data?.isPrivate) {
    return (
      <View className="gap-2">
        <Text variant="bodyStrong">{s.notPublicTitle}</Text>
        <Text tone="muted">{s.notPublicBody}</Text>
      </View>
    );
  }

  if (link.isError) {
    return (
      <Button label={s.retry} variant="secondary" fullWidth onPress={() => void link.refetch()} />
    );
  }

  if (!link.data) {
    return (
      <View className="gap-5">
        <Text tone="muted">{s.sheetBody}</Text>
        <Button
          label={s.createLink}
          icon="link-outline"
          fullWidth
          loading={create.isPending}
          onPress={() =>
            create.mutate(undefined, {
              onSuccess: (created) => void share(created.token),
              onError: failed,
            })
          }
        />
      </View>
    );
  }

  const current = link.data;
  const url = shareLinkUrl(shareConfig.siteUrl, current.token);

  return (
    <View className="gap-5">
      <View className="gap-1.5">
        <Text variant="label">{s.linkLabel}</Text>
        <View className="rounded-md border border-line bg-canvas px-4 py-3">
          <Text selectable numberOfLines={shareFailed ? undefined : 1} accessibilityLabel={url}>
            {url}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center gap-4">
        <View className="flex-1 gap-0.5">
          <Text variant="bodyStrong">{s.showExpenses}</Text>
          <Text variant="caption" tone="muted">
            {s.showExpensesBody}
          </Text>
        </View>
        <Switch
          accessibilityLabel={s.showExpenses}
          value={current.showExpenses}
          trackColor={{ true: colors.accent, false: colors.line }}
          onValueChange={(showExpenses) =>
            update.mutate({ id: current.id, showExpenses }, { onError: failed })
          }
        />
      </View>

      <View className="gap-2">
        <Button
          label={s.shareLink}
          icon="share-outline"
          fullWidth
          onPress={() => void share(current.token)}
        />
        <Button
          label={s.revoke}
          variant="ghost"
          fullWidth
          accessibilityHint={s.revokeHint}
          loading={revoke.isPending}
          onPress={() =>
            revoke.mutate(current.id, {
              onSuccess: () => toast.show({ message: s.revoked, type: 'success' }),
              onError: failed,
            })
          }
        />
      </View>
    </View>
  );
}
