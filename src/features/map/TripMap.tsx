import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CircleLayerSpecification,
  type LineLayerSpecification,
  type MapRef,
  type PressEvent,
  type SymbolLayerSpecification,
} from '@maplibre/maplibre-react-native';
import type { FeatureCollection, Point } from 'geojson';
import { memo, useMemo, useRef } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '@/components/ui';

import { liveSelectionId } from '../live/members';
import type { LiveMember } from '../live/types';
import type { Step } from '../steps/types';
import { buildTripMapData, type TripMapData } from './geojson';
import { mapStyleUrl } from './support';

const CAMERA_PADDING = { top: 120, right: 48, bottom: 220, left: 48 };
const STEP_LAYERS = ['trip-step-circle', 'trip-step-number', 'live-member-circle'];
/** Finger-sized tap area around the tapped point, in pixels. */
const TAP_SLOP = 14;

// Style objects live at module scope so re-renders don't resend them to the native map.
const lineLayout: LineLayerSpecification['layout'] = { 'line-cap': 'round', 'line-join': 'round' };
const routePaint: LineLayerSpecification['paint'] = {
  'line-color': ['get', 'color'],
  'line-width': 4,
};
const numberLayout: SymbolLayerSpecification['layout'] = {
  'text-field': ['to-string', ['get', 'number']],
  'text-font': ['Noto Sans Bold'],
  'text-size': 12,
  'text-allow-overlap': true,
  'text-ignore-placement': true,
};
const numberPaint: SymbolLayerSpecification['paint'] = { 'text-color': '#FFFFFF' };
const liveCirclePaint: CircleLayerSpecification['paint'] = {
  'circle-color': ['get', 'color'],
  'circle-radius': 17,
  'circle-stroke-color': '#FFFFFF',
  'circle-stroke-width': 3,
};
const liveInitialsLayout: SymbolLayerSpecification['layout'] = {
  ...numberLayout,
  'text-field': ['get', 'initials'],
  'text-size': 13,
};

type TripMapProps = {
  steps: readonly Step[];
  tripStart: string;
  selectedId: string | null;
  onSelect: (stepId: string | null) => void;
  /** Group members sharing live right now (T-4.3). */
  live?: readonly LiveMember[];
};

/** Numbered steps and the day-colored route of one trip. Native only: load via React.lazy. */
export function TripMap({ steps, tripStart, selectedId, onSelect, live = [] }: TripMapProps) {
  const { scheme } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const data = useMemo(() => buildTripMapData(steps, tripStart), [steps, tripStart]);

  const handlePress = async ({ nativeEvent: { point } }: NativeSyntheticEvent<PressEvent>) => {
    const [x, y] = point;
    const features = await mapRef.current?.queryRenderedFeatures(
      [
        [x - TAP_SLOP, y - TAP_SLOP],
        [x + TAP_SLOP, y + TAP_SLOP],
      ],
      { layers: STEP_LAYERS },
    );
    const id = features?.[0]?.properties?.id;
    onSelect(typeof id === 'string' ? id : null);
  };

  return (
    <Map
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyleUrl(scheme)}
      onPress={handlePress}
      compass={false}
      logoPosition={{ bottom: 8, left: 8 }}
      attributionPosition={{ bottom: 8, right: 8 }}
    >
      {data.bounds ? (
        <Camera initialViewState={{ bounds: data.bounds, padding: CAMERA_PADDING }} />
      ) : live[0] ? (
        <Camera initialViewState={{ center: [live[0].lng, live[0].lat], zoom: 13 }} />
      ) : null}
      <RouteLayers route={data.route} />
      <StepLayers points={data.points} selectedId={selectedId} />
      <LiveLayers live={live} />
    </Map>
  );
}

const RouteLayers = memo(function RouteLayers({ route }: { route: TripMapData['route'] }) {
  const { colors } = useTheme();
  // A canvas-colored casing keeps the line readable over busy map areas.
  const casingPaint = useMemo(
    (): LineLayerSpecification['paint'] => ({
      'line-color': colors.canvas,
      'line-width': 7,
      'line-opacity': 0.9,
    }),
    [colors.canvas],
  );

  return (
    <GeoJSONSource id="trip-route" data={route}>
      <Layer id="trip-route-casing" type="line" layout={lineLayout} paint={casingPaint} />
      <Layer id="trip-route-line" type="line" layout={lineLayout} paint={routePaint} />
    </GeoJSONSource>
  );
});

const StepLayers = memo(function StepLayers({
  points,
  selectedId,
}: {
  points: TripMapData['points'];
  selectedId: string | null;
}) {
  const circlePaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': ['get', 'color'],
      // The selected step grows so it's clear which one the preview card shows.
      'circle-radius': ['case', ['==', ['get', 'id'], selectedId ?? ''], 16, 12],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    }),
    [selectedId],
  );

  return (
    <GeoJSONSource id="trip-steps" data={points}>
      <Layer id="trip-step-circle" type="circle" paint={circlePaint} />
      <Layer id="trip-step-number" type="symbol" layout={numberLayout} paint={numberPaint} />
    </GeoJSONSource>
  );
});

type LiveProps = { id: string; color: string; initials: string };

/** One colored dot with initials per member sharing live, drawn above the steps. */
const LiveLayers = memo(function LiveLayers({ live }: { live: readonly LiveMember[] }) {
  const data = useMemo(
    (): FeatureCollection<Point, LiveProps> => ({
      type: 'FeatureCollection',
      features: live.map((member) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [member.lng, member.lat] },
        properties: {
          id: liveSelectionId(member.userId),
          color: member.color,
          initials: member.initials,
        },
      })),
    }),
    [live],
  );

  return (
    <GeoJSONSource id="live-members" data={data}>
      <Layer id="live-member-circle" type="circle" paint={liveCirclePaint} />
      <Layer
        id="live-member-initials"
        type="symbol"
        layout={liveInitialsLayout}
        paint={numberPaint}
      />
    </GeoJSONSource>
  );
});
