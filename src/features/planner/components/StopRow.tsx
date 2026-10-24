import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Button, Icon, IconButton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { formatMoney } from '../../expenses/money';
import type { PlannedStop } from '../types';

const s = strings.planner;

type StopRowProps = {
  stop: PlannedStop;
  canEdit: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onMarkVisited: () => void;
};

/** One planned stop: place, nights, cost and note; tap to edit; arrows to reorder. */
export function StopRow({
  stop,
  canEdit,
  canMoveUp,
  canMoveDown,
  onMove,
  onMarkVisited,
}: StopRowProps) {
  const { colors } = useTheme();
  const name = stop.title ?? stop.placeName ?? '';
  const details = [
    stop.title && stop.placeName ? stop.placeName : null,
    stop.nights ? s.nights(stop.nights) : null,
    stop.estimatedCost !== null && stop.estimatedCurrency
      ? formatMoney(stop.estimatedCost, stop.estimatedCurrency)
      : null,
  ].filter(Boolean);

  return (
    <View className="flex-row items-center gap-2 py-2">
      <Pressable
        disabled={!canEdit}
        accessibilityRole={canEdit ? 'button' : undefined}
        accessibilityLabel={[name, ...details].join(', ')}
        accessibilityHint={canEdit ? s.editStop : undefined}
        onPress={() =>
          router.push({
            pathname: '/trips/[tripId]/plan/stop',
            params: { tripId: stop.tripId, stopId: stop.id },
          })
        }
        className="flex-1 flex-row items-center gap-3"
      >
        <View
          className={`h-9 w-9 items-center justify-center rounded-full ${
            stop.stepId ? 'bg-accent' : 'bg-accent-soft'
          }`}
        >
          <Icon
            name={stop.stepId ? 'checkmark' : 'location-outline'}
            size={18}
            color={stop.stepId ? colors.onAccent : colors.accent}
          />
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {details.length ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {details.join(' · ')}
            </Text>
          ) : null}
          {stop.note ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {stop.note}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {stop.stepId ? (
        <Button
          label={s.visited}
          variant="ghost"
          accessibilityHint={s.openStep}
          onPress={() =>
            router.push({
              pathname: '/steps/[stepId]',
              params: { stepId: stop.stepId!, tripId: stop.tripId },
            })
          }
        />
      ) : canEdit ? (
        <>
          {stop.location ? (
            <IconButton
              icon="flag-outline"
              variant="plain"
              accessibilityLabel={s.markVisited}
              onPress={onMarkVisited}
            />
          ) : null}
          <View>
            <IconButton
              icon="chevron-up"
              variant="plain"
              accessibilityLabel={s.moveUp}
              disabled={!canMoveUp}
              onPress={() => onMove(-1)}
            />
            <IconButton
              icon="chevron-down"
              variant="plain"
              accessibilityLabel={s.moveDown}
              disabled={!canMoveDown}
              onPress={() => onMove(1)}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}
