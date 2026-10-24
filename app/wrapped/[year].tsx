import { useLocalSearchParams } from 'expo-router';

import { WrappedScreen } from '@/features/memories/WrappedScreen';

export default function WrappedRoute() {
  const { year } = useLocalSearchParams<{ year: string }>();
  const parsed = Number(year);
  return <WrappedScreen year={Number.isInteger(parsed) ? parsed : new Date().getFullYear()} />;
}
