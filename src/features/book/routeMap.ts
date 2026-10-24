import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';

// The book's route map as an SVG: country outlines (the app's 1:110m countries file), the
// visited ones tinted, the route as a line and each stop as a dot. Drawn here, so building
// a book needs no map tiles and nothing about the trip leaves the phone.

export type MapColors = {
  land: string;
  visited: string;
  border: string;
  route: string;
  dot: string;
};

type LatLng = { lat: number; lng: number };
type Box = { west: number; south: number; east: number; north: number };

/** Smallest span shown, in degrees: a one-city trip still shows its surroundings. */
const MIN_SPAN = 0.6;
const PADDING = 0.18;

/**
 * The box to draw: the route plus padding, widened to the image's shape. Longitudes are
 * scaled by cos(latitude) so places look as they do on a map (roughly equal-area near them).
 */
export function routeBox(points: readonly LatLng[], width: number, height: number): Box {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let south = Math.min(...lats);
  let north = Math.max(...lats);
  let west = Math.min(...lngs);
  let east = Math.max(...lngs);

  const midLat = (south + north) / 2;
  const k = Math.max(Math.cos((midLat * Math.PI) / 180), 0.2);
  let latSpan = Math.max(north - south, MIN_SPAN) * (1 + 2 * PADDING);
  let lngSpan = Math.max(east - west, MIN_SPAN / k) * (1 + 2 * PADDING);

  // Match the image's aspect ratio (in projected units).
  const aspect = width / height;
  if ((lngSpan * k) / latSpan < aspect) lngSpan = (latSpan * aspect) / k;
  else latSpan = (lngSpan * k) / aspect;

  const midLng = (west + east) / 2;
  south = midLat - latSpan / 2;
  north = midLat + latSpan / 2;
  west = midLng - lngSpan / 2;
  east = midLng + lngSpan / 2;
  return { west, south, east, north };
}

export function project(point: LatLng, box: Box, width: number, height: number) {
  return {
    x: ((point.lng - box.west) / (box.east - box.west)) * width,
    y: ((box.north - point.lat) / (box.north - box.south)) * height,
  };
}

const round = (n: number) => Math.round(n * 10) / 10;

function ringPath(ring: Position[], box: Box, width: number, height: number): string {
  return (
    ring
      .map(([lng = 0, lat = 0], i) => {
        const { x, y } = project({ lat, lng }, box, width, height);
        return `${i === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`;
      })
      .join('') + 'Z'
  );
}

function ringTouches(ring: Position[], box: Box): boolean {
  let w = Infinity;
  let e = -Infinity;
  let s = Infinity;
  let n = -Infinity;
  for (const [lng = 0, lat = 0] of ring) {
    w = Math.min(w, lng);
    e = Math.max(e, lng);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  return w <= box.east && e >= box.west && s <= box.north && n >= box.south;
}

const escapeAttr = (text: string) => text.replace(/[^A-Za-z0-9#().,% -]/g, '');

/** The SVG, or null without any place to show. `visited`: ISO country codes to tint. */
export function routeMapSvg(
  points: readonly LatLng[],
  countries: FeatureCollection,
  visited: readonly string[],
  colors: MapColors,
  width = 1000,
  height = 700,
): string | null {
  if (points.length === 0) return null;
  const box = routeBox(points, width, height);
  const visitedSet = new Set(visited.map((code) => code.toUpperCase()));

  const land: string[] = [];
  for (const feature of countries.features as Feature<Polygon | MultiPolygon, { iso?: string }>[]) {
    const geometry = feature.geometry;
    if (!geometry) continue;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const d = polygons
      .flatMap((rings) => rings)
      .filter((ring) => ringTouches(ring, box))
      .map((ring) => ringPath(ring, box, width, height))
      .join('');
    if (!d) continue;
    const fill = visitedSet.has(feature.properties?.iso ?? '') ? colors.visited : colors.land;
    land.push(`<path d="${d}" fill="${escapeAttr(fill)}"/>`);
  }

  const projected = points.map((p) => project(p, box, width, height));
  const line = projected
    .map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`)
    .join('');
  // Many stops: small dots, so the line still reads.
  const radius = points.length > 40 ? 4 : 7;
  const dots = projected
    .map(({ x, y }) => `<circle cx="${round(x)}" cy="${round(y)}" r="${radius}"/>`)
    .join('');
  const ends = [projected[0]!, projected[projected.length - 1]!]
    .map(({ x, y }) => `<circle cx="${round(x)}" cy="${round(y)}" r="${radius + 4}"/>`)
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice">`,
    `<rect width="${width}" height="${height}" fill="${escapeAttr(colors.border)}" opacity="0.18"/>`,
    `<g stroke="${escapeAttr(colors.border)}" stroke-width="0.8" stroke-linejoin="round">${land.join('')}</g>`,
    points.length > 1
      ? `<path d="${line}" fill="none" stroke="${escapeAttr(colors.route)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
      : '',
    `<g fill="${escapeAttr(colors.dot)}" stroke="${escapeAttr(colors.route)}" stroke-width="3">${dots}</g>`,
    `<g fill="${escapeAttr(colors.route)}" stroke="#FFFFFF" stroke-width="3">${ends}</g>`,
    '</svg>',
  ].join('');
}
