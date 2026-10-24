import { router } from 'expo-router';

import { Button } from '@/components/ui';
import { strings } from '@/lib/strings';

/** "Nearby": hotels, food, ATMs, pharmacies, hospitals and stations around a place. */
export function NearbyButton({ place }: { place: { lat: number; lng: number; name?: string } }) {
  return (
    <Button
      label={strings.nearby.open}
      icon="compass-outline"
      variant="secondary"
      accessibilityHint={strings.nearby.openHint}
      onPress={() =>
        router.push({
          pathname: '/nearby',
          params: { lat: String(place.lat), lng: String(place.lng), place: place.name ?? '' },
        })
      }
    />
  );
}
