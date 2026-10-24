import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CircleLayerSpecification,
  type MapRef,
  type PressEvent,
} from '@maplibre/maplibre-react-native';
import { useMemo, useRef } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { useTheme } from '@/components/ui';

import { mapStyleUrl } from '../map/support';
import { bucketBounds, bucketGeoJSON } from './logic';
import type { BucketItem } from './types';

const POINT_LAYER = 'bucket-points';
const TAP_SLOP = 16;
const CAMERA_PADDING = { top: 80, right: 48, bottom: 200, left: 48 };

/**
 * A bucket list's places: to do outlined, done filled. Native only: load via React.lazy
 * (see map/support).
 */
export function BucketMap({
  items,
  onSelect,
}: {
  items: BucketItem[];
  onSelect: (itemId: string | null) => void;
}) {
  const { scheme, colors } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const points = useMemo(() => bucketGeoJSON(items), [items]);
  const bounds = useMemo(() => bucketBounds(items), [items]);
  const paint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': ['case', ['get', 'done'], colors.accent, colors.surface],
      'circle-radius': 9,
      'circle-stroke-color': colors.accent,
      'circle-stroke-width': 3,
    }),
    [colors.accent, colors.surface],
  );

  const handlePress = async ({ nativeEvent: { point } }: NativeSyntheticEvent<PressEvent>) => {
    const [x, y] = point;
    const features =
      (await mapRef.current?.queryRenderedFeatures(
        [
          [x - TAP_SLOP, y - TAP_SLOP],
          [x + TAP_SLOP, y + TAP_SLOP],
        ],
        { layers: [POINT_LAYER] },
      )) ?? [];
    const id = features[0]?.properties?.id;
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
      <Camera
        initialViewState={bounds ? { bounds, padding: CAMERA_PADDING } : { zoom: 1 }}
        maxZoom={14}
      />
      <GeoJSONSource id="bucket" data={points}>
        <Layer id={POINT_LAYER} type="circle" paint={paint} />
      </GeoJSONSource>
    </Map>
  );
}
