import {
  compactCount,
  EXPLORE_MAX_OFFSET,
  EXPLORE_PAGE_SIZE,
  exploreBadge,
  flagEmoji,
  nextExploreOffset,
  toExploreTrip,
  tripDays,
  type ExploreRow,
} from '../logic';

const row: ExploreRow = {
  id: 't1',
  title: 'Portugal',
  description: '  ',
  start_date: '2026-05-01',
  end_date: '2026-05-04',
  owner_id: 'u1',
  owner_username: 'alice',
  owner_display_name: 'Alice',
  owner_avatar_url: '',
  step_count: 5,
  countries: ['ES', 'PT'],
  like_count: 12,
  recent_like_count: 3,
  rank: 1,
  cover_id: 'm1',
  cover_object_key: 'k1',
  cover_width: 1600,
  cover_height: 1200,
};

describe('toExploreTrip', () => {
  it('maps the row and its cover', () => {
    const trip = toExploreTrip(row);
    expect(trip.owner).toEqual({
      id: 'u1',
      username: 'alice',
      displayName: 'Alice',
      avatarUrl: '',
      isPrivate: false,
    });
    expect(trip.description).toBeNull();
    expect(trip.cover).toEqual({ id: 'm1', objectKey: 'k1', width: 1600, height: 1200 });
  });

  it('has no cover without a photo', () => {
    expect(
      toExploreTrip({ ...row, cover_id: null as never, cover_object_key: null as never }).cover,
    ).toBeNull();
  });
});

describe('nextExploreOffset', () => {
  const full = Array.from({ length: EXPLORE_PAGE_SIZE });
  it('pages until a short page or the ranking limit', () => {
    expect(nextExploreOffset(full, 20)).toBe(20);
    expect(nextExploreOffset(full.slice(1), 39)).toBeUndefined();
    expect(nextExploreOffset(full, EXPLORE_MAX_OFFSET)).toBeUndefined();
  });
});

describe('exploreBadge', () => {
  it('marks the top three with real activity only', () => {
    expect(exploreBadge({ rank: 1, likeCount: 9, recentLikeCount: 0 }, 'top')).toEqual({
      kind: 'mostLiked',
      rank: 1,
    });
    expect(exploreBadge({ rank: 2, likeCount: 9, recentLikeCount: 0 }, 'trending')).toBeNull();
    expect(exploreBadge({ rank: 3, likeCount: 9, recentLikeCount: 2 }, 'trending')).toEqual({
      kind: 'trending',
      rank: 3,
    });
    expect(exploreBadge({ rank: 4, likeCount: 99, recentLikeCount: 9 }, 'top')).toBeNull();
    expect(exploreBadge({ rank: 1, likeCount: 0, recentLikeCount: 0 }, 'top')).toBeNull();
  });
});

describe('compactCount', () => {
  it('shortens big numbers', () => {
    expect(compactCount(0)).toBe('0');
    expect(compactCount(999)).toBe('999');
    expect(compactCount(1200)).toBe('1.2k');
    expect(compactCount(25_400)).toBe('25k');
    expect(compactCount(1_500_000)).toBe('1.5M');
  });
});

describe('flagEmoji and tripDays', () => {
  it('turns country codes into flags', () => {
    expect(flagEmoji('pt')).toBe('🇵🇹');
    expect(flagEmoji('XYZ')).toBe('');
  });

  it('counts both the first and the last day', () => {
    expect(tripDays({ startDate: '2026-05-01', endDate: '2026-05-04' })).toBe(4);
    expect(tripDays({ startDate: '2026-05-01', endDate: null })).toBe(1);
  });
});
