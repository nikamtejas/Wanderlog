import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type CircleLayerSpecification,
  type FillLayerSpecification,
  type FilterSpecification,
  type GeoJSONSourceRef,
  type LineLayerSpecification,
  type MapRef,
  type PressEvent,
  type SymbolLayerSpecification,
} from '@maplibre/maplibre-react-native';
import type { FeatureCollection, Point } from 'geojson';
import { memo, useMemo, useRef } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '@/components/ui';

import countriesJson from '../../../assets/geo/countries-110m.json';
import { buildWorldMapData, type WorldMapData } from './geojson';
import { mapStyleUrl } from './support';

const countries = countriesJson as FeatureCollection;

const CAMERA_PADDING = { top: 140, right: 48, bottom: 200, left: 48 };
const CLUSTER_LAYER = 'world-clusters';
const STEP_LAYER = 'world-step';
const TAP_SLOP = 16;

const clusterFilter: FilterSpecification = ['has', 'point_count'];
const stepFilter: FilterSpecification = ['!', ['has', 'point_count']];
const countLayout: SymbolLayerSpecification['layout'] = {
  'text-field': ['get', 'point_count_abbreviated'],
  'text-font': ['Noto Sans Bold'],
  'text-size': 12,
  'text-allow-overlap': true,
};

type WorldMapProps = {
  steps: Parameters<typeof buildWorldMapData>[0];
  onSelect: (stepId: string | null) => void;
};

/** All my steps, clustered, over the countries I've visited. Native only: load via React.lazy. */
export function WorldMap({ steps, onSelect }: WorldMapProps) {
  const { scheme } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const sourceRef = useRef<GeoJSONSourceRef>(null);
  const data = useMemo(() => buildWorldMapData(steps), [steps]);

  const handlePress = async ({ nativeEvent: { point } }: NativeSyntheticEvent<PressEvent>) => {
    const [x, y] = point;
    const features =
      (await mapRef.current?.queryRenderedFeatures(
        [
          [x - TAP_SLOP, y - TAP_SLOP],
          [x + TAP_SLOP, y + TAP_SLOP],
        ],
        { layers: [CLUSTER_LAYER, STEP_LAYER] },
      )) ?? [];
    const feature = features[0];
    const properties = feature?.properties ?? {};

    if (feature?.geometry.type === 'Point' && typeof properties.cluster_id === 'number') {
      // Tapping a cluster zooms in until it splits.
      const zoom = await sourceRef.current?.getClusterExpansionZoom(properties.cluster_id);
      const [lng = 0, lat = 0] = feature.geometry.coordinates;
      cameraRef.current?.easeTo({ center: [lng, lat], zoom: zoom ?? 6, duration: 500 });
      onSelect(null);
      return;
    }
    onSelect(typeof properties.id === 'string' ? properties.id : null);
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
      <Camera
        ref={cameraRef}
        initialViewState={
          data.bounds ? { bounds: data.bounds, padding: CAMERA_PADDING, zoom: 1 } : { zoom: 1 }
        }
        maxZoom={16}
      />
      <VisitedCountries visited={data.visitedCountries} />
      <StepClusters points={data.points} sourceRef={sourceRef} />
    </Map>
  );
}

/** Fills countries with at least one step. Re-renders only when the visited set changes. */
const VisitedCountries = memo(
  function VisitedCountries({ visited }: { visited: string[] }) {
    const { colors } = useTheme();
    const filter = useMemo(
      (): FilterSpecification => ['in', ['get', 'iso'], ['literal', visited]],
      [visited],
    );
    const fillPaint = useMemo(
      (): FillLayerSpecification['paint'] => ({
        'fill-color': colors.accent,
        'fill-opacity': 0.28,
      }),
      [colors.accent],
    );
    const outlinePaint = useMemo(
      (): LineLayerSpecification['paint'] => ({
        'line-color': colors.accent,
        'line-width': 1,
        'line-opacity': 0.7,
      }),
      [colors.accent],
    );

    return (
      <GeoJSONSource id="countries" data={countries}>
        <Layer id="countries-visited" type="fill" filter={filter} paint={fillPaint} />
        <Layer id="countries-visited-outline" type="line" filter={filter} paint={outlinePaint} />
      </GeoJSONSource>
    );
  },
  (prev, next) => prev.visited.join() === next.visited.join(),
);

const StepClusters = memo(function StepClusters({
  points,
  sourceRef,
}: {
  points: FeatureCollection<Point, WorldMapData['points']['features'][number]['properties']>;
  sourceRef: React.RefObject<GeoJSONSourceRef | null>;
}) {
  const { colors } = useTheme();
  const clusterPaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': colors.accent,
      // Bigger circles for bigger clusters.
      'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    }),
    [colors.accent],
  );
  const stepPaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': colors.accent,
      'circle-radius': 7,
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    }),
    [colors.accent],
  );
  const countPaint = useMemo(
    (): SymbolLayerSpecification['paint'] => ({ 'text-color': colors.onAccent }),
    [colors.onAccent],
  );

  return (
    <GeoJSONSource
      id="world-steps"
      ref={sourceRef}
      data={points}
      cluster
      clusterRadius={44}
      clusterMaxZoom={12}
    >
      <Layer id={CLUSTER_LAYER} type="circle" filter={clusterFilter} paint={clusterPaint} />
      <Layer
        id="world-cluster-count"
        type="symbol"
        filter={clusterFilter}
        layout={countLayout}
        paint={countPaint}
      />
      <Layer id={STEP_LAYER} type="circle" filter={stepFilter} paint={stepPaint} />
    </GeoJSONSource>
  );
});
