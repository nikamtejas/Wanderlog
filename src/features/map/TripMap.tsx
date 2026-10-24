import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CircleLayerSpecification,
  type LineLayerSpecification,
  type MapRef,
  type PressEvent,
  type SymbolLayerSpecification,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import type { FeatureCollection, Point } from 'geojson';
import { memo, useMemo, useRef, useState } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '@/components/ui';

import { liveSelectionId } from '../live/members';
import type { LiveMember } from '../live/types';
import type { MediaUrls } from '../media/types';
import type { Step } from '../steps/types';
import { pinOffset, StepPin } from './components/StepPin';
import { buildTripMapData, type TripMapData } from './geojson';
import {
  buildStepPins,
  fitsPhotoPins,
  showPinLabels,
  type StepCover,
  type StepPin as StepPinData,
} from './pins';
import { mapStyleUrl } from './support';

const CAMERA_PADDING = { top: 120, right: 48, bottom: 220, left: 48 };
const STEP_LAYERS = ['trip-step-circle', 'trip-step-number'];
const LIVE_LAYERS = ['live-member-circle'];
/** A marker tap can also reach the map; ignore the map's press right after one. */
const MARKER_PRESS_MS = 400;
const NO_COVERS: Readonly<Record<string, StepCover>> = {};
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
  /** First photo per step id, for the photo pins. */
  covers?: Readonly<Record<string, StepCover>>;
  /** File URLs per media id (the covers' small size is used). */
  coverUrls?: Readonly<Record<string, MediaUrls>>;
};

/**
 * The day-colored route of one trip with a pin per step: its first photo and name, or a
 * numbered dot on very long trips. Native only: load via React.lazy.
 */
export function TripMap({
  steps,
  tripStart,
  selectedId,
  onSelect,
  live = [],
  covers = NO_COVERS,
  coverUrls,
}: TripMapProps) {
  const { scheme } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const lastMarkerPress = useRef(0);
  const data = useMemo(() => buildTripMapData(steps, tripStart), [steps, tripStart]);
  const photoPins = fitsPhotoPins(steps.length);
  const pins = useMemo(
    () => (photoPins ? buildStepPins(data.points, steps, covers) : []),
    [photoPins, data.points, steps, covers],
  );
  // Only the boolean is state, so panning doesn't re-render every pin.
  const [labels, setLabels] = useState(() => showPinLabels(0, pins.length));

  const handleRegion = ({ nativeEvent }: NativeSyntheticEvent<ViewStateChangeEvent>) =>
    setLabels(showPinLabels(nativeEvent.zoom, pins.length));

  const handlePress = async ({ nativeEvent: { point } }: NativeSyntheticEvent<PressEvent>) => {
    if (Date.now() - lastMarkerPress.current < MARKER_PRESS_MS) return;
    const [x, y] = point;
    const features = await mapRef.current?.queryRenderedFeatures(
      [
        [x - TAP_SLOP, y - TAP_SLOP],
        [x + TAP_SLOP, y + TAP_SLOP],
      ],
      { layers: photoPins ? LIVE_LAYERS : [...STEP_LAYERS, ...LIVE_LAYERS] },
    );
    const id = features?.[0]?.properties?.id;
    onSelect(typeof id === 'string' ? id : null);
  };

  const selectPin = (id: string) => {
    lastMarkerPress.current = Date.now();
    onSelect(id);
  };

  return (
    <Map
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyleUrl(scheme)}
      onPress={handlePress}
      onRegionDidChange={handleRegion}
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
      {photoPins ? null : <StepLayers points={data.points} selectedId={selectedId} />}
      <LiveLayers live={live} />
      {photoPins ? (
        <StepPins
          pins={pins}
          coverUrls={coverUrls}
          selectedId={selectedId}
          showLabels={labels}
          onSelect={selectPin}
        />
      ) : null}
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

type StepPinsProps = {
  pins: readonly StepPinData[];
  coverUrls: Readonly<Record<string, MediaUrls>> | undefined;
  selectedId: string | null;
  showLabels: boolean;
  onSelect: (id: string) => void;
};

/** Photo pins as native markers; the selected one is drawn last so it sits on top. */
const StepPins = memo(function StepPins({
  pins,
  coverUrls,
  selectedId,
  showLabels,
  onSelect,
}: StepPinsProps) {
  const ordered = useMemo(
    () => [...pins].sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId)),
    [pins, selectedId],
  );

  return ordered.map((pin) => (
    <Marker
      key={pin.id}
      id={`step-pin-${pin.id}`}
      lngLat={pin.lngLat}
      // The pin hangs from its top edge and is lifted so the pointer tip marks the spot.
      anchor="top"
      offset={[0, -pinOffset(!!pin.cover)]}
      onPress={() => onSelect(pin.id)}
    >
      <StepPin
        pin={pin}
        photoUri={pin.cover ? coverUrls?.[pin.cover.id]?.['sm.jpg'] : undefined}
        selected={pin.id === selectedId}
        showLabel={showLabels}
      />
    </Marker>
  ));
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
