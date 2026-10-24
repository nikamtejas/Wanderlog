import { strings } from '@/lib/strings';

import { formatDate } from '../trips/dates';
import { inviteLinkState, inviteUrl } from './roles';
import type { InviteLink } from './types';

/**
 * The link to send in a chat. Chat apps don't make wanderlog:// links tappable, so when the
 * web app is hosted the link goes to its /join page; otherwise the app link.
 * The QR code always uses the app link: the phone camera opens Wanderlog directly.
 */
export function inviteShareUrl(token: string, siteUrl: string | undefined): string {
  return siteUrl ? `${siteUrl.replace(/\/+$/, '')}/join/${token}` : inviteUrl(token);
}

/** "Expires May 8 · 3 of 10 joined" for an invite link. */
export function inviteLinkSummary(
  link: Pick<InviteLink, 'expiresAt' | 'maxUses' | 'useCount' | 'revokedAt'>,
  now: Date = new Date(),
): string {
  const g = strings.groups;
  const state = inviteLinkState(link, now);
  if (state !== 'active') return g.linkState[state];
  const expires = g.expires(formatDate(link.expiresAt.slice(0, 10)));
  const uses =
    link.maxUses === null ? g.usesOpen(link.useCount) : g.uses(link.useCount, link.maxUses);
  return `${expires} · ${uses}`;
}
