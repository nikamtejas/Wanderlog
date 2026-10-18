import type { Step } from '../../steps/types';
import { boundsOf, buildTripMapData, buildWorldMapData, dayColor, dayColors } from '../geojson';

const at = (d: number, h: number) => new Date(2026, 4, d, h).toISOString();

const step = (
  id: string,
  arrivedAt: string,
  lng: number,
  lat: number,
  countryCode = 'PT',
): Step => ({
  id,
  tripId: 'trip',
  tripDayId: null,
  title: null,
  story: null,
  placeName: id,
  countryCode,
  arrivedAt,
  visibility: null,
  lat,
  lng,
});

const lisbon = step('lisbon', at(1, 9), -9.13, 38.71);
const belem = step('belem', at(1, 14), -9.21, 38.69);
const coimbra = step('coimbra', at(2, 17), -8.41, 40.2);
const porto = step('porto', at(4, 11), -8.61, 41.14);

describe('dayColor', () => {
  it('gives each day its own color and cycles after the palette ends', () => {
    expect(dayColor(1)).toBe(dayColors[0]);
    expect(dayColor(2)).toBe(dayColors[1]);
    expect(dayColor(dayColors.length + 1)).toBe(dayColors[0]);
  });

  it('never returns undefined, even for odd inputs', () => {
    expect(dayColor(0)).toBe(dayColors[dayColors.length - 1]);
    expect(dayColor(-3)).toEqual(expect.any(String));
  });
});

describe('buildTripMapData', () => {
  // Out of order on purpose: the map must follow arrival time.
  const data = buildTripMapData([porto, coimbra, belem, lisbon], '2026-05-01');

  it('numbers steps across the trip in arrival order', () => {
    expect(data.points.features.map((f) => [f.properties.id, f.properties.number])).toEqual([
      ['lisbon', 1],
      ['belem', 2],
      ['coimbra', 3],
      ['porto', 4],
    ]);
  });

  it('draws one colored line per day, each starting where the previous day ended', () => {
    expect(
      data.route.features.map((f) => [
        f.properties.day,
        f.properties.color,
        f.geometry.coordinates,
      ]),
    ).toEqual([
      [
        1,
        dayColor(1),
        [
          [-9.13, 38.71],
          [-9.21, 38.69],
        ],
      ],
      [
        2,
        dayColor(2),
        [
          [-9.21, 38.69],
          [-8.41, 40.2],
        ],
      ],
      // Day 3 had no steps; Day 4 continues from Day 2's last step.
      [
        4,
        dayColor(4),
        [
          [-8.41, 40.2],
          [-8.61, 41.14],
        ],
      ],
    ]);
  });

  it('colors each point like its day', () => {
    expect(data.points.features.map((f) => f.properties.color)).toEqual([
      dayColor(1),
      dayColor(1),
      dayColor(2),
      dayColor(4),
    ]);
  });

  it('frames all steps', () => {
    expect(data.bounds).toEqual([-9.21, 38.69, -8.41, 41.14]);
  });

  it('draws no route for a single step and nothing for an empty trip', () => {
    expect(buildTripMapData([lisbon], '2026-05-01').route.features).toEqual([]);
    expect(buildTripMapData([], '2026-05-01')).toEqual({
      points: { type: 'FeatureCollection', features: [] },
      route: { type: 'FeatureCollection', features: [] },
      bounds: null,
    });
  });
});

describe('buildWorldMapData', () => {
  it('lists each visited country once, upper case and sorted', () => {
    const data = buildWorldMapData([
      porto,
      step('kyoto', at(1, 9), 135.77, 35.01, 'jp'),
      lisbon,
      step('sea', at(1, 9), -30, 0, null as unknown as string),
    ]);
    expect(data.visitedCountries).toEqual(['JP', 'PT']);
    expect(data.points.features).toHaveLength(4);
    expect(data.points.features[0]?.properties).toEqual({ id: 'porto', tripId: 'trip' });
  });
});

describe('boundsOf', () => {
  it('returns null for no points', () => {
    expect(boundsOf([])).toBeNull();
  });

  it('pads a single point so the camera does not zoom to street level', () => {
    const [west, south, east, north] = boundsOf([[10, 50]])!;
    expect(east - west).toBeCloseTo(0.05);
    expect(north - south).toBeCloseTo(0.05);
    expect((east + west) / 2).toBeCloseTo(10);
  });
});
