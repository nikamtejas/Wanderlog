import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { StepFormScreen } from '@/features/steps/StepFormScreen';
import { toStepPrefill, type StepPrefillParams } from '@/features/steps/prefill';

export default function NewStepRoute() {
  const { tripId, lat, lng, arrivedAt, placeName, countryCode } = useLocalSearchParams<
    StepPrefillParams & { tripId?: string }
  >();
  const prefill = useMemo(
    () => toStepPrefill({ lat, lng, arrivedAt, placeName, countryCode }),
    [lat, lng, arrivedAt, placeName, countryCode],
  );
  return <StepFormScreen tripId={tripId} prefill={prefill} />;
}
