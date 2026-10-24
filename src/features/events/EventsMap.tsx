import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type CircleLayerSpecification,
  type FilterSpecification,
  type GeoJSONSourceRef,
  type MapRef,
  type PressEvent,
  type SymbolLayerSpecification,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { memo, useMemo, useRef } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '@/components/ui';

import { mapStyleUrl } from '../map/support';
import { eventsGeoJSON } from './discover';
import type { MapBox, TravelEvent } from './types';

const CLUSTER_LAYER = 'event-clusters';
const EVENT_LAYER = 'event-points';
const TAP_SLOP = 16;

const clusterFilter: FilterSpecification = ['has', 'point_count'];
const eventFilter: FilterSpecification = ['!', ['has', 'point_count']];
const countLayout: SymbolLayerSpecification['layout'] = {
  'text-field': ['get', 'point_count_abbreviated'],
  'text-font': ['Noto Sans Bold'],
  'text-size': 12,
  'text-allow-overlap': true,
};

type EventsMapProps = {
  events: TravelEvent[];
  onSelect: (eventId: string | null) => void;
  /** The visible box after each pan or zoom; the screen loads the events inside it. */
  onBoxChange: (box: MapBox) => void;
};

/** Events in view, clustered. Native only: load via React.lazy (see map/support). */
export function EventsMap({ events, onSelect, onBoxChange }: EventsMapProps) {
  const { scheme } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const sourceRef = useRef<GeoJSONSourceRef>(null);
  const points = useMemo(() => eventsGeoJSON(events), [events]);

  const handlePress = async ({ nativeEvent: { point } }: NativeSyntheticEvent<PressEvent>) => {
    const [x, y] = point;
    const features =
      (await mapRef.current?.queryRenderedFeatures(
        [
          [x - TAP_SLOP, y - TAP_SLOP],
          [x + TAP_SLOP, y + TAP_SLOP],
        ],
        { layers: [CLUSTER_LAYER, EVENT_LAYER] },
      )) ?? [];
    const feature = features[0];
    const properties = feature?.properties ?? {};

    if (feature?.geometry.type === 'Point' && typeof properties.cluster_id === 'number') {
      // Tapping a cluster zooms in until it splits.
      const zoom = await sourceRef.current?.getClusterExpansionZoom(properties.cluster_id);
      const [lng = 0, lat = 0] = feature.geometry.coordinates;
      cameraRef.current?.easeTo({ center: [lng, lat], zoom: zoom ?? 8, duration: 500 });
      onSelect(null);
      return;
    }
    onSelect(typeof properties.id === 'string' ? properties.id : null);
  };

  const handleRegion = ({ nativeEvent }: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    const [west, south, east, north] = nativeEvent.bounds;
    onBoxChange({ west, south, east, north });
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
      <Camera ref={cameraRef} initialViewState={{ zoom: 1.5 }} maxZoom={16} />
      <EventPoints points={points} sourceRef={sourceRef} />
    </Map>
  );
}

const EventPoints = memo(function EventPoints({
  points,
  sourceRef,
}: {
  points: ReturnType<typeof eventsGeoJSON>;
  sourceRef: React.RefObject<GeoJSONSourceRef | null>;
}) {
  const { colors } = useTheme();
  const clusterPaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': colors.accent,
      'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    }),
    [colors.accent],
  );
  const eventPaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      // Events I'm going to stand out in the accent; the rest are outlined.
      'circle-color': ['case', ['get', 'going'], colors.accent, colors.surface],
      'circle-radius': 9,
      'circle-stroke-color': colors.accent,
      'circle-stroke-width': 3,
    }),
    [colors.accent, colors.surface],
  );
  const countPaint = useMemo(
    (): SymbolLayerSpecification['paint'] => ({ 'text-color': colors.onAccent }),
    [colors.onAccent],
  );

  return (
    <GeoJSONSource
      id="events"
      ref={sourceRef}
      data={points}
      cluster
      clusterRadius={44}
      clusterMaxZoom={13}
    >
      <Layer id={CLUSTER_LAYER} type="circle" filter={clusterFilter} paint={clusterPaint} />
      <Layer
        id="event-cluster-count"
        type="symbol"
        filter={clusterFilter}
        layout={countLayout}
        paint={countPaint}
      />
      <Layer id={EVENT_LAYER} type="circle" filter={eventFilter} paint={eventPaint} />
    </GeoJSONSource>
  );
});
