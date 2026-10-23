import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CircleLayerSpecification,
  type FillLayerSpecification,
  type FilterSpecification,
} from '@maplibre/maplibre-react-native';
import type { FeatureCollection } from 'geojson';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { useTheme } from '@/components/ui';

import countriesJson from '../../../../assets/geo/countries-110m.json';
import { buildWorldMapData } from '../../map/geojson';
import { mapStyleUrl } from '../../map/support';
import type { FootprintStep } from '../types';

const countries = countriesJson as FeatureCollection;

const CAMERA_PADDING = { top: 32, right: 32, bottom: 32, left: 32 };
/** The countries fade in once the map has loaded: the world "fills in". */
const FILL_MS = 1200;

/**
 * A still world map of where someone has been: visited countries filled, a dot per place.
 * Gestures are off so the profile scrolls over it. Native only: load via React.lazy.
 */
export function FootprintMap({
  steps,
  visited,
}: {
  steps: readonly FootprintStep[];
  visited: string[];
}) {
  const { scheme, colors } = useTheme();
  const [loaded, setLoaded] = useState(false);
  const located = useMemo(
    () =>
      steps.flatMap((step) =>
        step.lat !== null && step.lng !== null ? [{ ...step, lat: step.lat, lng: step.lng }] : [],
      ),
    [steps],
  );
  const data = useMemo(() => buildWorldMapData(located), [located]);

  const filter = useMemo(
    (): FilterSpecification => ['in', ['get', 'iso'], ['literal', visited]],
    [visited],
  );
  const fillPaint = useMemo(
    (): FillLayerSpecification['paint'] => ({
      'fill-color': colors.accent,
      'fill-opacity': loaded ? 0.35 : 0,
      'fill-opacity-transition': { duration: FILL_MS, delay: 200 },
    }),
    [colors.accent, loaded],
  );
  const dotPaint = useMemo(
    (): CircleLayerSpecification['paint'] => ({
      'circle-color': colors.accent,
      'circle-radius': 3,
      'circle-stroke-color': colors.surface,
      'circle-stroke-width': 1,
      'circle-opacity': loaded ? 1 : 0,
      'circle-opacity-transition': { duration: FILL_MS, delay: FILL_MS },
      'circle-stroke-opacity': loaded ? 1 : 0,
      'circle-stroke-opacity-transition': { duration: FILL_MS, delay: FILL_MS },
    }),
    [colors.accent, colors.surface, loaded],
  );

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyleUrl(scheme)}
      onDidFinishLoadingMap={() => setLoaded(true)}
      dragPan={false}
      touchZoom={false}
      doubleTapZoom={false}
      touchRotate={false}
      touchPitch={false}
      compass={false}
      logoPosition={{ bottom: 4, left: 4 }}
      attributionPosition={{ bottom: 4, right: 4 }}
    >
      <Camera
        initialViewState={
          data.bounds
            ? { bounds: data.bounds, padding: CAMERA_PADDING, zoom: 0.5 }
            : { zoom: 0.3, center: [10, 25] }
        }
        maxZoom={4}
      />
      <GeoJSONSource id="footprint-countries" data={countries}>
        <Layer id="footprint-visited" type="fill" filter={filter} paint={fillPaint} />
      </GeoJSONSource>
      <GeoJSONSource id="footprint-places" data={data.points}>
        <Layer id="footprint-place" type="circle" paint={dotPaint} />
      </GeoJSONSource>
    </Map>
  );
}
