import {
  cleanCommentBody,
  COMMENT_MAX_LENGTH,
  threadComments,
  timeAgo,
  toFeedItem,
  toggledLike,
  type FeedRow,
} from '../logic';
import type { Comment } from '../types';

const row: FeedRow = {
  id: 's1',
  trip_id: 't1',
  trip_title: 'Portugal',
  author_id: 'u1',
  author_username: 'ana',
  author_display_name: 'Ana',
  author_avatar_url: null,
  author_is_private: false,
  title: 'Lisbon',
  story: 'Tram 28',
  place_name: 'Lisbon',
  country_code: 'PT',
  arrived_at: '2026-05-01T10:00:00Z',
  created_at: '2026-05-01T11:00:00Z',
  photos: [{ id: 'm1', object_key: 'k1', width: 1200, height: 800 }],
  like_count: 3,
  comment_count: 1,
  liked: true,
  bookmarked: false,
};

describe('toFeedItem', () => {
  it('maps a feed_page row', () => {
    const item = toFeedItem(row);
    expect(item.author).toEqual({
      id: 'u1',
      username: 'ana',
      displayName: 'Ana',
      avatarUrl: null,
      isPrivate: false,
    });
    expect(item.photos).toEqual([{ id: 'm1', objectKey: 'k1', width: 1200, height: 800 }]);
    expect(item).toMatchObject({ likeCount: 3, commentCount: 1, liked: true, bookmarked: false });
  });

  it('skips malformed photos and keeps missing sizes as null', () => {
    const item = toFeedItem({
      ...row,
      photos: [null, 'x', [], { id: 'm2' }, { id: 'm3', object_key: 'k3', width: 'wide' }],
    });
    expect(item.photos).toEqual([{ id: 'm3', objectKey: 'k3', width: null, height: null }]);
    expect(toFeedItem({ ...row, photos: {} }).photos).toEqual([]);
  });
});

describe('toggledLike', () => {
  it('likes and unlikes, never below zero', () => {
    expect(toggledLike({ liked: false, likeCount: 2 })).toEqual({ liked: true, likeCount: 3 });
    expect(toggledLike({ liked: true, likeCount: 3 })).toEqual({ liked: false, likeCount: 2 });
    expect(toggledLike({ liked: true, likeCount: 0 })).toEqual({ liked: false, likeCount: 0 });
  });
});

const person = { id: 'u', username: null, displayName: 'U', avatarUrl: null, isPrivate: false };
const comment = (id: string, parentId: string | null): Comment => ({
  id,
  stepId: 's1',
  parentId,
  author: person,
  body: id,
  createdAt: '2026-05-01T10:00:00Z',
  editedAt: null,
});

describe('threadComments', () => {
  it('puts replies under their first comment, in order', () => {
    const threads = threadComments([
      comment('a', null),
      comment('b', null),
      comment('a1', 'a'),
      comment('b1', 'b'),
      comment('a2', 'a'),
    ]);
    expect(threads.map((t) => [t.id, t.replies.map((r) => r.id)])).toEqual([
      ['a', ['a1', 'a2']],
      ['b', ['b1']],
    ]);
  });

  it('drops replies whose first comment is gone', () => {
    expect(threadComments([comment('x1', 'x'), comment('c', null)]).map((t) => t.id)).toEqual([
      'c',
    ]);
  });
});

describe('cleanCommentBody', () => {
  it('trims and rejects empty or too long text', () => {
    expect(cleanCommentBody('  hi  ')).toBe('hi');
    expect(cleanCommentBody('   ')).toBeNull();
    expect(cleanCommentBody('a'.repeat(COMMENT_MAX_LENGTH + 1))).toBeNull();
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-10-23T12:00:00Z');
  it('counts minutes, hours and days, then shows the date', () => {
    expect(timeAgo('2026-10-23T11:59:30Z', now)).toBe('now');
    expect(timeAgo('2026-10-23T11:55:00Z', now)).toBe('5m');
    expect(timeAgo('2026-10-23T09:00:00Z', now)).toBe('3h');
    expect(timeAgo('2026-10-21T12:00:00Z', now)).toBe('2d');
    expect(timeAgo('2026-05-01T12:00:00Z', now)).toBe('May 1');
    expect(timeAgo('2025-05-01T12:00:00Z', now)).toBe('May 1, 2025');
  });
});
