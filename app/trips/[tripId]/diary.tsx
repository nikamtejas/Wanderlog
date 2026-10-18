import { useLocalSearchParams } from 'expo-router';

import { DiaryScreen } from '@/features/diary/DiaryScreen';

export default function TripDiaryRoute() {
  const { tripId, day } = useLocalSearchParams<{ tripId: string; day?: string }>();
  return <DiaryScreen tripId={tripId} initialDate={day} />;
}
