import type { Database } from '@/types/database';

import type { Person } from '../social/types';
import type { LatLng } from '../steps/geo';

export type EventKind = Database['public']['Enums']['event_kind'];
export type AttendeeStatus = Database['public']['Enums']['event_attendee_status'];
/** Events are public (discoverable) or for the host's followers. */
export type EventVisibility = 'public' | 'followers';
/** What I can answer; the database decides whether 'going' becomes waitlist or requested. */
export type RsvpChoice = Extract<AttendeeStatus, 'going' | 'maybe' | 'declined'>;

export type EventHost = Pick<Person, 'id' | 'username' | 'displayName' | 'avatarUrl'>;

/** A meetup, hike, festival or tour, as I may see it (shared_events). */
export type TravelEvent = {
  id: string;
  host: EventHost;
  /** Only when I can see the linked trip. */
  tripId: string | null;
  kind: EventKind;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  /** The exact meeting point, or its city when the host keeps it for confirmed attendees. */
  location: LatLng;
  /** Where discovery shows it (never more exact than `location`). */
  mapLocation: LatLng;
  placeName: string | null;
  meetingNote: string | null;
  exactLocation: boolean;
  city: string | null;
  countryCode: string | null;
  capacity: number | null;
  visibility: EventVisibility;
  requiresApproval: boolean;
  hideExactLocation: boolean;
  cancelledAt: string | null;
  createdAt: string;
  goingCount: number;
  maybeCount: number;
  waitlistCount: number;
  /** Join requests waiting: only the host gets a number. */
  requestedCount: number | null;
  myStatus: AttendeeStatus | null;
  /** The host removed me: I can't RSVP again. */
  removed: boolean;
};

/** Someone on the guest list, waitlist or request inbox. */
export type Attendee = {
  person: Person;
  status: AttendeeStatus;
  waitlistedAt: string | null;
  since: string;
};

/** What the host fills in to create or edit an event. */
export type EventDraft = {
  kind: EventKind;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  location: LatLng;
  placeName: string | null;
  meetingNote: string | null;
  capacity: number | null;
  visibility: EventVisibility;
  requiresApproval: boolean;
  hideExactLocation: boolean;
  tripId: string | null;
};

export type MapBox = { west: number; south: number; east: number; north: number };

/** Discovery filters. Without `from`, events that haven't ended yet. */
export type EventFilters = {
  box?: MapBox;
  from?: string;
  to?: string;
  kinds?: EventKind[];
  city?: string;
};

export type EventErrorReason =
  'not_found' | 'not_allowed' | 'removed' | 'event_closed' | 'capacity_below_going' | 'unknown';
