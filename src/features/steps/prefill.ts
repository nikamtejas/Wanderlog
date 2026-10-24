import type { Place } from './types';

/** Prefill for a new step, e.g. a place where tracking noticed a stop. */
export type StepPrefill = { place: Place; arrivedAt: Date };

/** Route params for /steps/new; all strings because they travel in the URL. */
export type StepPrefillParams = {
  lat?: string;
  lng?: string;
  arrivedAt?: string;
  placeName?: string;
  countryCode?: string;
};

export function toStepPrefill({
  lat,
  lng,
  arrivedAt,
  placeName,
  countryCode,
}: StepPrefillParams): StepPrefill | undefined {
  if (!lat || !lng || !arrivedAt) return undefined;
  const latitude = Number(lat);
  const longitude = Number(lng);
  const arrival = new Date(arrivedAt);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined;
  if (Number.isNaN(arrival.getTime())) return undefined;

  const coords = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return {
    place: {
      id: `stop-${latitude},${longitude}`,
      name: placeName || coords,
      address: coords,
      lat: latitude,
      lng: longitude,
      countryCode: countryCode || null,
    },
    arrivedAt: arrival,
  };
}
