import { useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/ui';
import { NearbyScreen } from '@/features/nearby/NearbyScreen';
import { strings } from '@/lib/strings';

export default function NearbyRoute() {
  const { lat, lng, place } = useLocalSearchParams<{ lat: string; lng: string; place?: string }>();
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return <EmptyState icon="help-circle-outline" title={strings.nearby.loadError} />;
  }
  return <NearbyScreen lat={latitude} lng={longitude} placeName={place} />;
}
