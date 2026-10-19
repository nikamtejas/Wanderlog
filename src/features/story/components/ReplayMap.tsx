import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type CircleLayerSpecification,
  type LineLayerSpecification,
} from '@maplibre/maplibre-react-native';
import { memo, useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/components/ui';

import { buildTripMapData } from '../../map/geojson';
import { mapStyleUrl } from '../../map/support';
import type { Step } from '../../steps/types';

const lineLayout: LineLayerSpecification['layout'] = { 'line-cap': 'round', 'line-join': 'round' };
const routePaint: LineLayerSpecification['paint'] = {
  'line-color': ['get', 'color'],
  'line-width': 4,
};
/** Room for the story card at the bottom of the screen. */
const PADDING = { top: 100, right: 48, bottom: 360, left: 48 };
const FLY_MS = 2600;

type ReplayMapProps = {
  /** Steps with a location, in travel order. */
  steps: readonly Step[];
  tripStart: string;
  /** The step the camera flies to; null shows the whole route (end card). */
  activeId: string | null;
};

/** The trip route with the camera flying from stop to stop. Native only: load via React.lazy. */
export function ReplayMap({ steps, tripStart, activeId }: ReplayMapProps) {
  const { scheme } = useTheme();
  const cameraRef = useRef<CameraRef>(null);
  const reduceMotion = useReducedMotion();
  const data = useMemo(() => buildTripMapData(steps, tripStart), [steps, tripStart]);
  const active = steps.find((step) => step.id === activeId);

  useEffect(() => {
    const camera = cameraRef.current;
    if (!camera) return;
    if (active) {
      const target = { center: [active.lng, active.lat] as [number, number], zoom: 12, pitch: 45 };
      if (reduceMotion) camera.jumpTo(target);
      else camera.flyTo({ ...target, duration: FLY_MS, easing: 'fly' });
    } else if (data.bounds) {
      // End card: pull back to show the whole journey.
      camera.fitBounds(data.bounds, {
        padding: PADDING,
        pitch: 0,
        duration: reduceMotion ? 0 : FLY_MS,
      });
    }
  }, [active, data.bounds, reduceMotion]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyleUrl(scheme)}
      compass={false}
      dragPan={false}
      touchZoom={false}
      logoPosition={{ top: 8, left: 8 }}
      attributionPosition={{ top: 8, right: 8 }}
    >
      <Camera
        ref={cameraRef}
        initialViewState={data.bounds ? { bounds: data.bounds, padding: PADDING } : undefined}
      />
      <RouteLayer route={data.route} />
      <PointLayer points={data.points} activeId={activeId} />
    </Map>
  );
}

const RouteLayer = memo(function RouteLayer({
  route,
}: {
  route: ReturnType<typeof buildTripMapData>['route'];
}) {
  return (
    <GeoJSONSource id="replay-route" data={route}>
      <Layer id="replay-route-line" type="line" layout={lineLayout} paint={routePaint} />
    </GeoJSONSource>
  );
});

const PointLayer = memo(function PointLayer({
  points,
  activeId,
}: {
  points: ReturnType<typeof buildTripMapData>['points'];
  activeId: string | null;
}) {
  const paint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': ['get', 'color'],
      'circle-radius': ['case', ['==', ['get', 'id'], activeId ?? ''], 14, 6],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    }),
    [activeId],
  );
  return (
    <GeoJSONSource id="replay-points" data={points}>
      <Layer id="replay-point" type="circle" paint={paint} />
    </GeoJSONSource>
  );
});
