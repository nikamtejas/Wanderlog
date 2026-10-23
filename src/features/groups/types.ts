import type { Database } from '@/types/database';

import type { Person } from '../social/types';

export type TripRole = Database['public']['Enums']['trip_role'];
export type MemberStatus = Database['public']['Enums']['member_status'];
export type SplitMethod = Database['public']['Enums']['split_method'];

/** Someone on a group trip's roster, invited, or asking to join. */
export type TripMember = {
  person: Person;
  role: TripRole;
  status: MemberStatus;
  /** Index into the member palette, for the shared map (0–11). */
  color: number;
  joinedAt: string | null;
  since: string;
};

/** My own row on a trip: null when I'm not on it. */
export type Membership = Pick<TripMember, 'role' | 'status' | 'color'>;

/** An invitation to a trip, as the invited person sees it. */
export type TripInvitation = {
  tripId: string;
  tripTitle: string;
  role: TripRole;
  invitedBy: Person | null;
  since: string;
};

/** An invite link (the QR code shows the same link). */
export type InviteLink = {
  id: string;
  token: string;
  role: TripRole;
  createdAt: string;
  expiresAt: string;
  maxUses: number | null;
  useCount: number;
  revokedAt: string | null;
};

export type InviteLinkState = 'active' | 'expired' | 'revoked' | 'used_up';

export type InvitePreview = {
  tripId: string;
  title: string;
  startDate: string;
  endDate: string | null;
  ownerName: string | null;
  ownerUsername: string | null;
  ownerAvatarUrl: string | null;
  memberCount: number;
  role: TripRole;
  state: 'valid' | 'expired' | 'revoked' | 'used_up' | 'joined';
};

/** Why a group action failed, for the UI to pick a translated message. */
export type GroupErrorReason =
  | 'not_found'
  | 'expired'
  | 'revoked'
  | 'used_up'
  | 'trip_full'
  | 'already_member'
  | 'owner_cannot_leave'
  | 'not_allowed'
  | 'unknown';
