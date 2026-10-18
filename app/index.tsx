import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/AuthProvider';
import { useOnboarding } from '@/features/onboarding/OnboardingProvider';

/** Entry point: app for signed-in users, onboarding the first time, sign-in after that. */
export default function Index() {
  const { session } = useAuth();
  const { prefs } = useOnboarding();

  if (session) return <Redirect href="/map" />;
  return <Redirect href={prefs.completed ? '/sign-in' : '/welcome'} />;
}
