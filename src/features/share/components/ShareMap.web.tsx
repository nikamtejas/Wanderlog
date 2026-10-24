import 'maplibre-gl/dist/maplibre-gl.css';

import maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef } from 'react';

import { useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { buildTripMapData } from '../../map/geojson';
import { mapStyleUrl } from '../../map/support';
import type { Step } from '../../steps/types';

const PADDING = 48;

type ShareMapProps = { steps: readonly Step[]; tripStart: string };

/**
 * The route on the web share page, with MapLibre GL JS: the same OpenFreeMap tiles, day
 * colors and numbered steps as the app's native map. Two-finger / ctrl-scroll to zoom, so
 * the page still scrolls normally.
 */
export function ShareMap({ steps, tripStart }: ShareMapProps) {
  const { scheme, colors } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const data = useMemo(() => buildTripMapData(steps, tripStart), [steps, tripStart]);

  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: mapStyleUrl(scheme),
      cooperativeGestures: true,
      attributionControl: { compact: true },
      ...(data.bounds
        ? { bounds: data.bounds, fitBoundsOptions: { padding: PADDING, maxZoom: 12 } }
        : { center: [0, 20], zoom: 1 }),
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('trip-route', { type: 'geojson', data: data.route });
      map.addSource('trip-steps', { type: 'geojson', data: data.points });
      const lineLayout = { 'line-cap': 'round', 'line-join': 'round' } as const;
      map.addLayer({
        id: 'trip-route-casing',
        type: 'line',
        source: 'trip-route',
        layout: lineLayout,
        paint: { 'line-color': colors.canvas, 'line-width': 7, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: 'trip-route-line',
        type: 'line',
        source: 'trip-route',
        layout: lineLayout,
        paint: { 'line-color': ['get', 'color'], 'line-width': 4 },
      });
      map.addLayer({
        id: 'trip-step-circle',
        type: 'circle',
        source: 'trip-steps',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': 12,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'trip-step-number',
        type: 'symbol',
        source: 'trip-steps',
        layout: {
          'text-field': ['to-string', ['get', 'number']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#FFFFFF' },
      });
    });

    return () => map.remove();
  }, [data, scheme, colors.canvas]);

  return (
    <div
      ref={container}
      role="img"
      aria-label={strings.share.mapLabel}
      style={{ position: 'absolute', inset: 0 }}
    />
  );
}
