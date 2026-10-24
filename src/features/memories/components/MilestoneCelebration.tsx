import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Button, Icon, Sheet, Text, notifyFeedback, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../../auth/AuthProvider';
import { useFootprint } from '../../profiles/api';
import { profileStats } from '../../profiles/stats';
import { loadSeenMilestones, saveSeenMilestones } from '../api';
import {
  milestoneIcon,
  milestoneToCelebrate,
  reachedMilestones,
  type MilestoneId,
} from '../milestones';
import { todayISO } from '../wrapped';

const s = strings.memories;

/**
 * Mounted while signed in. When my footprint reaches a new milestone (first country, 10,000 km…),
 * shows one small celebration. The first time, everything already reached counts as seen.
 */
export function MilestoneCelebration() {
  const { colors } = useTheme();
  const myId = useAuth().session?.user.id;
  const footprint = useFootprint(myId ?? '');
  const [celebrating, setCelebrating] = useState<MilestoneId | null>(null);

  const reached = useMemo(() => {
    if (!footprint.data) return null;
    const stats = profileStats(footprint.data.trips, footprint.data.steps, todayISO());
    return reachedMilestones({ ...stats, places: footprint.data.steps.length });
  }, [footprint.data]);

  useEffect(() => {
    if (!myId || !reached) return;
    let cancelled = false;
    void loadSeenMilestones(myId).then((seen) => {
      if (cancelled) return;
      const next = milestoneToCelebrate(reached, seen);
      // Everything reached so far is now seen, celebrated or not (only one at a time is shown).
      void saveSeenMilestones(myId, [...new Set([...(seen ?? []), ...reached])]);
      if (next) {
        setCelebrating(next);
        notifyFeedback('success');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [myId, reached]);

  const copy = celebrating ? s.milestones[celebrating] : null;
  return (
    <Sheet visible={celebrating !== null} onClose={() => setCelebrating(null)}>
      {celebrating && copy ? (
        <View className="items-center gap-4 pb-2 pt-2">
          <Animated.View entering={ZoomIn.springify().damping(12)}>
            {/* NativeWind doesn't style Reanimated views, so the circle is a plain View. */}
            <View className="h-20 w-20 items-center justify-center rounded-full bg-accent-soft">
              <Icon name={milestoneIcon(celebrating)} size={40} color={colors.accent} />
            </View>
          </Animated.View>
          <Text variant="label" tone="accent">
            {s.milestoneTitle}
          </Text>
          <Text variant="title" className="text-center" accessibilityRole="header">
            {copy.title}
          </Text>
          <Text tone="muted" className="text-center">
            {copy.body}
          </Text>
          <Button label={s.milestoneDone} fullWidth onPress={() => setCelebrating(null)} />
        </View>
      ) : null}
    </Sheet>
  );
}
