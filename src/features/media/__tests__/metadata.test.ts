import {
  chooseBucket,
  objectFolder,
  parseMediaRequest,
  parseUploadRequest,
} from '../../../../supabase/functions/_shared/media';
import type { Step } from '../../steps/types';
import { parseExifDate, readPhotoMeta, toDegrees } from '../exif';
import { resizeFor } from '../sizes';
import { distanceKm, suggestStep } from '../suggest';
import { parseYouTubeId, youTubeUrl } from '../youtube';

describe('readPhotoMeta', () => {
  it('reads iOS nested EXIF', () => {
    const meta = readPhotoMeta({
      '{Exif}': { DateTimeOriginal: '2026:05:02 14:30:05', OffsetTimeOriginal: '+01:00' },
      '{GPS}': { Latitude: 38.7114, LatitudeRef: 'N', Longitude: 9.13, LongitudeRef: 'W' },
    });
    expect(meta.takenAt?.toISOString()).toBe('2026-05-02T13:30:05.000Z');
    expect(meta.location).toEqual({ lat: 38.7114, lng: -9.13 });
  });

  it('reads Android flat EXIF with rational degrees', () => {
    const meta = readPhotoMeta({
      DateTimeOriginal: '2026:05:02 14:30:05',
      GPSLatitude: '33/1,52/1,1200/100',
      GPSLatitudeRef: 'S',
      GPSLongitude: 151.2,
      GPSLongitudeRef: 'E',
    });
    expect(meta.takenAt).toEqual(new Date(2026, 4, 2, 14, 30, 5));
    expect(meta.location?.lat).toBeCloseTo(-(33 + 52 / 60 + 12 / 3600), 6);
    expect(meta.location?.lng).toBe(151.2);
  });

  it('ignores missing, zeroed and impossible values', () => {
    expect(readPhotoMeta(null)).toEqual({ takenAt: null, location: null });
    expect(
      readPhotoMeta({ DateTimeOriginal: '0000:00:00 00:00:00', GPSLatitude: 0, GPSLongitude: 0 }),
    ).toEqual({ takenAt: null, location: null });
    expect(readPhotoMeta({ GPSLatitude: 123, GPSLongitude: 10 }).location).toBeNull();
    expect(parseExifDate('yesterday')).toBeNull();
    expect(toDegrees('1/0')).toBeNull();
    expect(toDegrees([52, 30, 0])).toBe(52.5);
  });
});

const step = (id: string, arrivedAt: Date, lat: number, lng: number): Step => ({
  id,
  tripId: 't',
  tripDayId: null,
  title: null,
  story: null,
  placeName: id,
  countryCode: null,
  arrivedAt: arrivedAt.toISOString(),
  visibility: null,
  lat,
  lng,
});

describe('suggestStep', () => {
  const alfama = step('alfama', new Date(2026, 4, 2, 9), 38.7114, -9.13);
  const belem = step('belem', new Date(2026, 4, 2, 14), 38.6916, -9.2157);
  const porto = step('porto', new Date(2026, 4, 4, 11), 41.1496, -8.611);
  const steps = [porto, belem, alfama];

  it('picks the nearest step on the same day', () => {
    const meta = { takenAt: new Date(2026, 4, 2, 10), location: { lat: 38.693, lng: -9.21 } };
    expect(suggestStep(meta, steps)?.id).toBe('belem');
  });

  it('without GPS, picks the step that day the photo was taken after', () => {
    expect(suggestStep({ takenAt: new Date(2026, 4, 2, 15), location: null }, steps)?.id).toBe(
      'belem',
    );
    expect(suggestStep({ takenAt: new Date(2026, 4, 2, 11), location: null }, steps)?.id).toBe(
      'alfama',
    );
    expect(suggestStep({ takenAt: new Date(2026, 4, 2, 7), location: null }, steps)?.id).toBe(
      'alfama',
    );
  });

  it('on a day without steps, only matches the very same place', () => {
    const inPorto = { takenAt: new Date(2026, 4, 3, 12), location: { lat: 41.15, lng: -8.612 } };
    expect(suggestStep(inPorto, steps)?.id).toBe('porto');
    const elsewhere = { takenAt: new Date(2026, 4, 3, 12), location: { lat: 40.2, lng: -8.4 } };
    expect(suggestStep(elsewhere, steps)).toBeNull();
  });

  it('returns null without any metadata', () => {
    expect(suggestStep({ takenAt: null, location: null }, steps)).toBeNull();
  });

  it('measures distance on the globe', () => {
    // Lisbon → Porto
    const km = distanceKm({ lat: 38.7114, lng: -9.13 }, { lat: 41.1496, lng: -8.611 });
    expect(km).toBeCloseTo(274.7, 1);
  });
});

describe('parseYouTubeId', () => {
  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
  ])('reads %s', (url) => {
    expect(parseYouTubeId(url)).toBe('dQw4w9WgXcQ');
  });

  it.each([
    'https://vimeo.com/123',
    'https://youtube.com.evil.io/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/short',
    'not a url',
  ])('rejects %s', (url) => {
    expect(parseYouTubeId(url)).toBeNull();
  });

  it('stores one canonical form the database accepts', () => {
    expect(youTubeUrl('dQw4w9WgXcQ')).toMatch(/^https:\/\/www\.youtube\.com\//);
  });
});

describe('resizeFor', () => {
  it('fits the longest edge and never upscales', () => {
    expect(resizeFor(4032, 3024, 1200)).toEqual({ width: 1200 });
    expect(resizeFor(3024, 4032, 1200)).toEqual({ height: 1200 });
    expect(resizeFor(800, 600, 1200)).toBeNull();
  });
});

describe('r2 function rules', () => {
  const tripId = '4e6e91eb-5d88-4cd4-b8fa-3113a94d5f89';

  it('sends only photos the database allows to the public bucket, never videos', () => {
    expect(chooseBucket('photo', true)).toBe('public');
    expect(chooseBucket('photo', false)).toBe('private');
    expect(chooseBucket('video', true)).toBe('private');
  });

  it('keeps files in the owner and trip folder', () => {
    expect(objectFolder('u', 't', 'm')).toBe('u/t/m');
  });

  it('validates upload and media requests', () => {
    expect(parseUploadRequest({ tripId, kind: 'photo', contentType: 'image/jpeg' })).toEqual({
      tripId,
      stepId: null,
      kind: 'photo',
      contentType: 'image/jpeg',
      keepPrivate: false,
    });
    expect(
      parseUploadRequest({ tripId, kind: 'photo', contentType: 'image/jpeg', keepPrivate: true }),
    ).toEqual(expect.objectContaining({ keepPrivate: true }));
    expect(
      parseUploadRequest({ tripId, kind: 'photo', contentType: 'image/jpeg', keepPrivate: 'yes' }),
    ).toEqual(expect.any(String));
    expect(parseUploadRequest({ tripId, kind: 'photo', contentType: 'image/png' })).toEqual(
      expect.any(String),
    );
    expect(parseUploadRequest({ tripId: 'x', kind: 'video', contentType: 'video/mp4' })).toEqual(
      expect.any(String),
    );
    expect(parseMediaRequest({ action: 'view', mediaIds: [tripId, tripId] })).toEqual({
      action: 'view',
      mediaIds: [tripId],
    });
    expect(parseMediaRequest({ action: 'view', mediaIds: new Array(101).fill(tripId) })).toEqual(
      expect.any(String),
    );
    expect(
      parseUploadRequest({ tripId, stepId: 'x', kind: 'photo', contentType: 'image/jpeg' }),
    ).toEqual(expect.any(String));
    expect(parseMediaRequest({ action: 'sync' })).toEqual({ action: 'sync' });
    expect(parseMediaRequest({ action: 'drop' })).toEqual(expect.any(String));
  });
});
