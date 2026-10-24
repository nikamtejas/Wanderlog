import type { IconName } from '@/components/ui';

import type { EventKind } from './types';

export const kindIcons: Record<EventKind, IconName> = {
  meetup: 'people-outline',
  hike: 'trail-sign-outline',
  festival: 'musical-notes-outline',
  tour: 'map-outline',
};

export const EVENT_KINDS = Object.keys(kindIcons) as EventKind[];
