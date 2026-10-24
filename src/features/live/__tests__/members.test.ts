import type { TripMember } from '../../groups/types';
import { minutesAgo, shouldSend, toLiveMembers } from '../members';
import type { LiveLocation } from '../types';

jest.mock('@/components/ui', () => ({
  getInitials: (name: string) =>
    name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase(),
}));

const NOW = Date.parse('2026-05-02T12:00:00Z');

const member = (id: string, name: string, color: number): TripMember => ({
  person: { id, username: null, displayName: name, avatarUrl: null, isPrivate: false },
  role: 'member',
  status: 'joined',
  color,
  joinedAt: '2026-05-01T08:00:00Z',
  since: '2026-05-01T08:00:00Z',
});

const location = (userId: string, expiresInMin: number): LiveLocation => ({
  userId,
  lat: 38.7,
  lng: -9.1,
  accuracy: 10,
  recordedAt: new Date(NOW - 3 * 60_000).toISOString(),
  expiresAt: new Date(NOW + expiresInMin * 60_000).toISOString(),
});

describe('toLiveMembers', () => {
  const roster = [member('me', 'Tejas Nikam', 0), member('ana', 'Ana Lima', 2)];

  it('joins positions with names and member colors, me last so I am drawn on top', () => {
    const live = toLiveMembers([location('me', 30), location('ana', 30)], roster, 'me', NOW);
    expect(live.map((m) => [m.userId, m.initials, m.isMe])).toEqual([
      ['ana', 'AL', false],
      ['me', 'TN', true],
    ]);
    expect(live[0]?.color).toBe('#3E6FA8');
  });

  it('drops shares that expired while the map was open', () => {
    expect(toLiveMembers([location('ana', -1)], roster, 'me', NOW)).toEqual([]);
  });

  it('drops people who are no longer on the roster', () => {
    expect(toLiveMembers([location('gone', 30)], roster, 'me', NOW)).toEqual([]);
  });
});

describe('shouldSend', () => {
  it('sends the first fix, then at most every 20 seconds', () => {
    expect(shouldSend(null, NOW)).toBe(true);
    expect(shouldSend(NOW - 19_999, NOW)).toBe(false);
    expect(shouldSend(NOW - 20_000, NOW)).toBe(true);
  });
});

describe('minutesAgo', () => {
  it('counts whole minutes and never goes negative', () => {
    expect(minutesAgo(new Date(NOW - 3.5 * 60_000).toISOString(), NOW)).toBe(3);
    expect(minutesAgo(new Date(NOW + 60_000).toISOString(), NOW)).toBe(0);
  });
});
