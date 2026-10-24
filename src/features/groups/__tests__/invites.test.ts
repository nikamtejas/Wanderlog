import { memberColor, memberColors } from '../colors';
import { inviteLinkSummary, inviteShareUrl } from '../invites';
import { MEMBER_COLOR_COUNT, parseInviteToken } from '../roles';

const token = '0123456789abcdef0123456789abcdef';

describe('memberColor', () => {
  it('has one color per palette slot and wraps any index', () => {
    expect(memberColors).toHaveLength(MEMBER_COLOR_COUNT);
    expect(new Set(memberColors).size).toBe(MEMBER_COLOR_COUNT);
    expect(memberColor(0)).toBe(memberColors[0]);
    expect(memberColor(12)).toBe(memberColors[0]);
    expect(memberColor(-1)).toBe(memberColors[11]);
  });
});

describe('inviteShareUrl', () => {
  it('uses the hosted /join page when there is one, else the app link', () => {
    expect(inviteShareUrl(token, 'https://wanderlog.expo.app/')).toBe(
      `https://wanderlog.expo.app/join/${token}`,
    );
    expect(inviteShareUrl(token, '')).toBe(`wanderlog://join/${token}`);
  });

  it('round-trips through the token parser (QR and pasted links)', () => {
    expect(parseInviteToken(inviteShareUrl(token, 'https://x.app'))).toBe(token);
    expect(parseInviteToken(inviteShareUrl(token, undefined))).toBe(token);
  });
});

describe('inviteLinkSummary', () => {
  const now = new Date('2026-05-01T12:00:00Z');
  const link = { expiresAt: '2026-05-08T12:00:00Z', maxUses: 10, useCount: 3, revokedAt: null };

  it('shows expiry and how many joined', () => {
    expect(inviteLinkSummary(link, now)).toBe('Expires May 8, 2026 · 3 of 10 joined');
    expect(inviteLinkSummary({ ...link, maxUses: null, useCount: 1 }, now)).toBe(
      'Expires May 8, 2026 · 1 joined',
    );
  });

  it('names links that no longer work', () => {
    expect(inviteLinkSummary({ ...link, revokedAt: '2026-05-01T00:00:00Z' }, now)).toBe(
      'Turned off',
    );
    expect(inviteLinkSummary({ ...link, useCount: 10 }, now)).toBe('All spots used');
    expect(inviteLinkSummary(link, new Date('2026-06-01T00:00:00Z'))).toBe('Expired');
  });
});
