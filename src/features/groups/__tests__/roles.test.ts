import {
  assignableRoles,
  canContribute,
  canManage,
  canRemove,
  groupErrorReason,
  inviteLinkState,
  invitableRoles,
  inviteUrl,
  parseInviteToken,
} from '../roles';

const token = '0123456789abcdef0123456789abcdef';

describe('role permissions', () => {
  it('lets everyone but viewers contribute', () => {
    expect(canContribute('owner')).toBe(true);
    expect(canContribute('co_organizer')).toBe(true);
    expect(canContribute('member')).toBe(true);
    expect(canContribute('viewer')).toBe(false);
    expect(canContribute(null)).toBe(false);
  });

  it('lets only the owner and co-organizers manage', () => {
    expect(canManage('owner')).toBe(true);
    expect(canManage('co_organizer')).toBe(true);
    expect(canManage('member')).toBe(false);
    expect(canManage(undefined)).toBe(false);
  });

  it('lets only the owner invite co-organizers', () => {
    expect(invitableRoles('owner')).toEqual(['co_organizer', 'member', 'viewer']);
    expect(invitableRoles('co_organizer')).toEqual(['member', 'viewer']);
    expect(invitableRoles('member')).toEqual([]);
  });

  it('never changes the owner, and only the owner changes co-organizers', () => {
    expect(assignableRoles('owner', 'member')).toEqual(['co_organizer', 'viewer']);
    expect(assignableRoles('owner', 'co_organizer')).toEqual(['member', 'viewer']);
    expect(assignableRoles('co_organizer', 'viewer')).toEqual(['member']);
    expect(assignableRoles('co_organizer', 'co_organizer')).toEqual([]);
    expect(assignableRoles('owner', 'owner')).toEqual([]);
    expect(assignableRoles('member', 'viewer')).toEqual([]);
  });

  it('removes members by the same rules, never yourself or the owner', () => {
    expect(canRemove('owner', 'co_organizer', false)).toBe(true);
    expect(canRemove('co_organizer', 'member', false)).toBe(true);
    expect(canRemove('co_organizer', 'co_organizer', false)).toBe(false);
    expect(canRemove('co_organizer', 'owner', false)).toBe(false);
    expect(canRemove('owner', 'member', true)).toBe(false);
    expect(canRemove('member', 'viewer', false)).toBe(false);
  });
});

describe('inviteLinkState', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  const link = {
    expiresAt: '2026-06-08T12:00:00Z',
    maxUses: null,
    useCount: 3,
    revokedAt: null,
  };

  it('is active until it expires, is used up or is revoked', () => {
    expect(inviteLinkState(link, now)).toBe('active');
    expect(inviteLinkState({ ...link, expiresAt: '2026-06-01T12:00:00Z' }, now)).toBe('expired');
    expect(inviteLinkState({ ...link, maxUses: 3 }, now)).toBe('used_up');
    expect(inviteLinkState({ ...link, maxUses: 4 }, now)).toBe('active');
  });

  it('reports revoked first', () => {
    expect(
      inviteLinkState({ ...link, expiresAt: '2026-01-01T00:00:00Z', revokedAt: '2026-05-01' }, now),
    ).toBe('revoked');
  });
});

describe('invite links and QR codes', () => {
  it('round-trips a token through the link', () => {
    expect(parseInviteToken(inviteUrl(token))).toBe(token);
  });

  it('accepts a bare token, a web link or extra query params', () => {
    expect(parseInviteToken(`  ${token.toUpperCase()} `)).toBe(token);
    expect(parseInviteToken(`https://wanderlog.app/join/${token}?ref=qr`)).toBe(token);
  });

  it('rejects anything else', () => {
    expect(parseInviteToken('https://example.com/trips/123')).toBeNull();
    expect(parseInviteToken(`${token}0`)).toBeNull();
    expect(parseInviteToken('')).toBeNull();
  });
});

describe('groupErrorReason', () => {
  it('reads the reason the database raised', () => {
    expect(groupErrorReason({ code: '22023', message: 'expired' })).toBe('expired');
    expect(groupErrorReason({ code: '23514', message: 'trip_full' })).toBe('trip_full');
  });

  it('falls back to not allowed or unknown', () => {
    expect(groupErrorReason({ code: '42501', message: 'permission denied for table' })).toBe(
      'not_allowed',
    );
    expect(groupErrorReason({ message: 'Network request failed' })).toBe('unknown');
  });
});
