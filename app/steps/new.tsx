import { useLocalSearchParams } from 'expo-router';

import { StepFormScreen } from '@/features/steps/StepFormScreen';

export default function NewStepRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  return <StepFormScreen tripId={tripId} />;
}
