import { useLocalSearchParams } from 'expo-router';

import { StepFormScreen } from '@/features/steps/StepFormScreen';

export default function EditStepRoute() {
  const { stepId, tripId } = useLocalSearchParams<{ stepId: string; tripId?: string }>();
  return <StepFormScreen stepId={stepId} tripId={tripId} />;
}
