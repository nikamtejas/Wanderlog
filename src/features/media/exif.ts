import type { LatLng } from '../steps/geo';

/** What we read from a photo's EXIF, on the phone only. It is never uploaded. */
export type PhotoMeta = { takenAt: Date | null; location: LatLng | null };

type Exif = Record<string, unknown>;

/**
 * expo-image-picker's `exif` differs by platform: iOS nests dictionaries ("{Exif}", "{GPS}")
 * with short keys (Latitude), Android is flat with full tag names (GPSLatitude).
 */
export function readPhotoMeta(exif: Exif | null | undefined): PhotoMeta {
  if (!exif) return { takenAt: null, location: null };
  const exifDict = asDict(exif['{Exif}']) ?? exif;
  const gps = asDict(exif['{GPS}']);

  const takenAt = parseExifDate(
    exifDict.DateTimeOriginal ?? exif.DateTimeOriginal ?? exif.DateTime,
    exifDict.OffsetTimeOriginal ?? exif.OffsetTimeOriginal,
  );

  const lat = gps
    ? signed(toDegrees(gps.Latitude), gps.LatitudeRef, 'S')
    : signed(toDegrees(exif.GPSLatitude), exif.GPSLatitudeRef, 'S');
  const lng = gps
    ? signed(toDegrees(gps.Longitude), gps.LongitudeRef, 'W')
    : signed(toDegrees(exif.GPSLongitude), exif.GPSLongitudeRef, 'W');
  const valid =
    lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng);

  return { takenAt, location: valid ? { lat, lng } : null };
}

function asDict(value: unknown): Exif | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Exif)
    : null;
}

/** "2026:05:01 14:30:05" (+ optional "+02:00"). Without an offset it is the phone's local time. */
export function parseExifDate(value: unknown, offset?: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match.map(Number) as [number, ...number[]];
  if (!y || y < 1900) return null; // cameras write "0000:00:00 00:00:00" when unset

  if (typeof offset === 'string' && /^[+-]\d{2}:\d{2}$/.test(offset)) {
    const iso = `${value.slice(0, 10).replace(/:/g, '-')}T${value.slice(11, 19)}${offset}`;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(y, mo! - 1, d, h, mi, s);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Decimal degrees from a number, a [d, m, s] array, or a rational string like "52/1,31/1,1200/100". */
export function toDegrees(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const parts = Array.isArray(value)
    ? value.map(Number)
    : typeof value === 'string'
      ? value.split(',').map(rational)
      : null;
  if (!parts || parts.length === 0 || parts.some((part) => !Number.isFinite(part))) return null;
  const [deg = 0, min = 0, sec = 0] = parts;
  return deg + min / 60 + sec / 3600;
}

function rational(text: string): number {
  const [num, den] = text.trim().split('/').map(Number);
  if (den === undefined) return num ?? NaN;
  return den === 0 ? NaN : (num ?? NaN) / den;
}

function signed(degrees: number | null, ref: unknown, negative: 'S' | 'W'): number | null {
  if (degrees === null) return null;
  return typeof ref === 'string' && ref.toUpperCase().startsWith(negative)
    ? -Math.abs(degrees)
    : degrees;
}
