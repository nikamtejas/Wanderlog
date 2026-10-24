import { lazy, Suspense, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { useTheme } from '@/components/ui';

import { MapUnavailable } from '../../map/MapUnavailable';
import { isMapSupported } from '../../map/support';
import type { Step } from '../../steps/types';

// Loaded only when maps are supported, so Expo Go never evaluates the native module.
const TripMap = lazy(() =>
  import('../../map/TripMap').then((module) => ({ default: module.TripMap })),
);

type ShareMapProps = { steps: readonly Step[]; tripStart: string };

/** The route on the share page in the app (the web build uses ShareMap.web.tsx). */
export function ShareMap({ steps, tripStart }: ShareMapProps) {
  const { colors } = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!isMapSupported) return <MapUnavailable />;
  return (
    <Suspense fallback={<ActivityIndicator color={colors.accent} className="flex-1" />}>
      <TripMap
        steps={steps}
        tripStart={tripStart}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
    </Suspense>
  );
}
