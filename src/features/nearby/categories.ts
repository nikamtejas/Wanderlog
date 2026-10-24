import type { IconName } from '@/components/ui';

export type NearbyCategory = 'stay' | 'food' | 'atm' | 'pharmacy' | 'hospital' | 'station';

type CategoryInfo = {
  icon: IconName;
  /** Overpass filters (each one a separate `nwr[...]` clause). */
  filters: string[];
  /** Search radius in metres: hospitals and stations are worth a longer trip. */
  radius: number;
};

export const NEARBY_CATEGORIES: Record<NearbyCategory, CategoryInfo> = {
  stay: {
    icon: 'bed-outline',
    filters: ['["tourism"~"^(hotel|hostel|guest_house|motel|apartment)$"]'],
    radius: 1500,
  },
  food: {
    icon: 'restaurant-outline',
    filters: ['["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]'],
    radius: 800,
  },
  atm: {
    icon: 'cash-outline',
    filters: ['["amenity"="atm"]', '["amenity"="bank"]["atm"="yes"]'],
    radius: 1500,
  },
  pharmacy: { icon: 'medkit-outline', filters: ['["amenity"="pharmacy"]'], radius: 2000 },
  hospital: { icon: 'medical-outline', filters: ['["amenity"="hospital"]'], radius: 10000 },
  station: {
    icon: 'train-outline',
    filters: [
      '["railway"~"^(station|halt)$"]',
      '["amenity"="bus_station"]',
      '["public_transport"="station"]',
    ],
    radius: 3000,
  },
};

export const CATEGORY_ORDER = Object.keys(NEARBY_CATEGORIES) as NearbyCategory[];
