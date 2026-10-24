import { fromSharedMedia } from '../../media/api';
import { fromSharedStep, isMyStep, withVersions, type SharedStepRow } from '../shared';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const LISBON = '0101000020E6100000C3F5285C8F4222C0EC2FBB270F5B4340';

const row: SharedStepRow = {
  id: 's1',
  trip_id: 't1',
  trip_day_id: 'd1',
  author_id: 'alice',
  title: 'Alfama',
  story: 'Tram 28',
  location: LISBON,
  place_name: 'Lisbon',
  country_code: 'PT',
  arrived_at: '2026-05-01T10:00:00Z',
  departed_at: null,
  location_precision: 'exact',
  visibility: 'public',
  publish_after: null,
  created_at: '2026-05-01T10:00:00Z',
};

describe('fromSharedStep', () => {
  it('maps a shared row, with its author', () => {
    const step = fromSharedStep(row);
    expect(step).toMatchObject({ id: 's1', tripId: 't1', authorId: 'alice', title: 'Alfama' });
    expect(step?.lat).toBeCloseTo(38.71, 1);
    expect(step?.lng).toBeCloseTo(-9.13, 1);
    expect(step?.updatedAt).toBeUndefined();
  });

  it('skips rows it cannot place (hidden place, or incomplete)', () => {
    expect(fromSharedStep({ ...row, location: null })).toBeNull();
    expect(fromSharedStep({ ...row, id: null })).toBeNull();
  });
});

describe('withVersions', () => {
  it('adds the version to my own steps only', () => {
    const steps = [fromSharedStep(row)!, fromSharedStep({ ...row, id: 's2' })!];
    const merged = withVersions(steps, [{ id: 's2', updated_at: '2026-05-02T00:00:00Z' }]);
    expect(merged.map((step) => step.updatedAt)).toEqual([undefined, '2026-05-02T00:00:00Z']);
  });
});

describe('isMyStep', () => {
  it('opens the form for my steps and the read view for others', () => {
    expect(isMyStep({ authorId: 'me' }, 'me')).toBe(true);
    expect(isMyStep({ authorId: 'alice' }, 'me')).toBe(false);
    // Not synced yet: only I can have made it.
    expect(isMyStep({}, 'me')).toBe(true);
  });
});

describe('fromSharedMedia', () => {
  const media = {
    id: 'm1',
    trip_id: 't1',
    step_id: 's1',
    owner_id: 'alice',
    kind: 'photo' as const,
    bucket: 'public' as const,
    object_key: 'k',
    mime_type: 'image/jpeg',
    width: 1600,
    height: 1200,
    duration_s: null,
    taken_at: null,
    caption: null,
    external_url: null,
    visibility: null,
    trip_day_id: null,
    created_at: '2026-05-01T10:00:00Z',
  };

  it('keeps the owner so only they get delete', () => {
    expect(fromSharedMedia(media)).toMatchObject({ id: 'm1', ownerId: 'alice', stepId: 's1' });
  });

  it('skips incomplete rows', () => {
    expect(fromSharedMedia({ ...media, owner_id: null })).toBeNull();
  });
});
