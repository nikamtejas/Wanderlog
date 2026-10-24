import type { LatLng } from '../steps/geo';

/** Bucket list items are private, for followers or public, like trips. */
export type BucketVisibility = 'public' | 'followers' | 'private';

export type BucketItem = {
  id: string;
  ownerId: string;
  title: string;
  placeName: string | null;
  location: LatLng | null;
  countryCode: string | null;
  note: string | null;
  visibility: BucketVisibility;
  doneAt: string | null;
  /** The trip that ticked it off, when I picked one. */
  doneTripId: string | null;
  createdAt: string;
};

export type BucketItemInput = Pick<
  BucketItem,
  'title' | 'placeName' | 'location' | 'countryCode' | 'note' | 'visibility'
>;
