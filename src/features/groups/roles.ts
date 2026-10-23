import type { GroupErrorReason, InviteLink, InviteLinkState, TripRole } from './types';

// These mirror the database rules (group_trips migration) so the UI only offers what will work.
// The database still decides.

export const MAX_MEMBERS = 50;
export const MEMBER_COLOR_COUNT = 12;
export const MAX_INVITE_DAYS = 30;

/** Can add steps, photos, expenses and diary entries. */
export function canContribute(role: TripRole | null | undefined): boolean {
  return role === 'owner' || role === 'co_organizer' || role === 'member';
}

/** Can invite, approve requests, remove members and change trip settings. */
export function canManage(role: TripRole | null | undefined): boolean {
  return role === 'owner' || role === 'co_organizer';
}

/** Roles I may invite someone with. Only the owner invites co-organizers. */
export function invitableRoles(myRole: TripRole | null | undefined): TripRole[] {
  if (myRole === 'owner') return ['co_organizer', 'member', 'viewer'];
  if (myRole === 'co_organizer') return ['member', 'viewer'];
  return [];
}

/** Roles I may switch another member to (empty: I can't change their role). */
export function assignableRoles(
  myRole: TripRole | null | undefined,
  theirRole: TripRole,
): TripRole[] {
  if (!canManage(myRole) || theirRole === 'owner') return [];
  if (myRole !== 'owner' && theirRole === 'co_organizer') return [];
  return invitableRoles(myRole).filter((role) => role !== theirRole);
}

export function canRemove(
  myRole: TripRole | null | undefined,
  theirRole: TripRole,
  isSelf: boolean,
): boolean {
  if (isSelf || !canManage(myRole) || theirRole === 'owner') return false;
  return myRole === 'owner' || theirRole !== 'co_organizer';
}

export function inviteLinkState(
  link: Pick<InviteLink, 'expiresAt' | 'maxUses' | 'useCount' | 'revokedAt'>,
  now: Date = new Date(),
): InviteLinkState {
  if (link.revokedAt) return 'revoked';
  if (new Date(link.expiresAt).getTime() <= now.getTime()) return 'expired';
  if (link.maxUses !== null && link.useCount >= link.maxUses) return 'used_up';
  return 'active';
}

const INVITE_PATH = 'join/';

/** The link to share or show as a QR code. Opens the app's join screen. */
export function inviteUrl(token: string): string {
  return `wanderlog://${INVITE_PATH}${token}`;
}

/** The token from a scanned QR code, a pasted link or a bare token; null if it isn't one. */
export function parseInviteToken(text: string): string | null {
  const trimmed = text.trim();
  const match = /(?:^|\/join\/)([0-9a-f]{32})(?:[/?#]|$)/i.exec(trimmed);
  return match?.[1] ? match[1].toLowerCase() : null;
}

const reasons: readonly GroupErrorReason[] = [
  'not_found',
  'expired',
  'revoked',
  'used_up',
  'trip_full',
  'already_member',
  'owner_cannot_leave',
  'not_allowed',
];

/** The database raises these reasons as the error message (see the group_trips migration). */
export function groupErrorReason(error: { code?: string; message?: string }): GroupErrorReason {
  const reason = reasons.find((r) => r === error.message);
  if (reason) return reason;
  if (error.code === '42501') return 'not_allowed';
  return 'unknown';
}
