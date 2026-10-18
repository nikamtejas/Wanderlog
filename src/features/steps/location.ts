import * as Location from 'expo-location';

import { strings } from '@/lib/strings';

import { nominatim } from './nominatim';
import type { Place } from './types';

export class LocationUnavailableError extends Error {
  constructor(readonly reason: 'denied' | 'failed') {
    super(`Current location unavailable: ${reason}`);
    this.name = 'LocationUnavailableError';
  }
}

/** The user's current position, named with a reverse lookup when possible. */
export async function getCurrentPlace(): Promise<Place> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new LocationUnavailableError('denied');

  let coords: Location.LocationObjectCoords;
  try {
    ({ coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }));
  } catch {
    throw new LocationUnavailableError('failed');
  }

  const fallback: Place = {
    id: `current-${coords.latitude},${coords.longitude}`,
    name: strings.steps.currentLocation,
    address: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
    lat: coords.latitude,
    lng: coords.longitude,
    countryCode: null,
  };

  try {
    const named = await nominatim.reverse(coords.latitude, coords.longitude);
    // Keep the exact GPS point; the lookup only supplies the name.
    return named ? { ...named, lat: coords.latitude, lng: coords.longitude } : fallback;
  } catch {
    return fallback;
  }
}
