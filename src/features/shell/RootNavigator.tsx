import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { EventReminders } from '../events/components/EventReminders';
import { MilestoneCelebration } from '../memories/components/MilestoneCelebration';
import { useOnboarding } from '../onboarding/OnboardingProvider';

/**
 * Logged-out users can only reach onboarding and auth; logged-in users only the app.
 * When the session changes, Expo Router leaves the now-protected screen and
 * `app/index.tsx` sends the user to the right place.
 */
export function RootNavigator() {
  const { colors } = useTheme();
  const { session, isLoading: authLoading } = useAuth();
  const { isLoading: onboardingLoading } = useOnboarding();
  const signedIn = session !== null;

  if (authLoading || onboardingLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas">
        <ActivityIndicator color={colors.accent} accessibilityLabel={strings.ui.loading} />
      </View>
    );
  }

  return (
    <>
      {/* Keeps event reminders in step and opens an event when a reminder is tapped. */}
      {signedIn ? <EventReminders /> : null}
      {/* A small celebration when I reach a milestone (first country, 10,000 km…). */}
      {signedIn ? <MilestoneCelebration /> : null}
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(onboarding)" />
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="create" options={{ presentation: 'modal' }} />
          <Stack.Screen name="trips/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="trips/[tripId]/index" />
          <Stack.Screen name="trips/[tripId]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="trips/[tripId]/map" />
          <Stack.Screen name="trips/[tripId]/members" />
          <Stack.Screen name="trips/[tripId]/diary" />
          <Stack.Screen name="trips/[tripId]/timeline" />
          <Stack.Screen name="trips/[tripId]/story" />
          <Stack.Screen name="trips/[tripId]/book" />
          <Stack.Screen name="trips/[tripId]/plan/index" />
          <Stack.Screen name="trips/[tripId]/plan/stop" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="trips/[tripId]/replay"
            options={{ presentation: 'fullScreenModal', animation: 'fade' }}
          />
          <Stack.Screen name="trips/[tripId]/expenses/index" />
          <Stack.Screen name="trips/[tripId]/expenses/summary" />
          <Stack.Screen name="expenses/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="expenses/[expenseId]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="diary" options={{ presentation: 'modal' }} />
          <Stack.Screen name="steps/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="steps/[stepId]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="events/index" />
          <Stack.Screen name="events/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="events/[eventId]/index" />
          <Stack.Screen name="events/[eventId]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="events/[eventId]/guests" />
          <Stack.Screen name="events/[eventId]/chat" />
          <Stack.Screen name="nearby" />
          <Stack.Screen name="wrapped/[year]" />
          <Stack.Screen name="bucket/[userId]" />
          <Stack.Screen name="bucket/item" options={{ presentation: 'modal' }} />
          <Stack.Screen name="connections/[userId]" />
          <Stack.Screen name="connections/requests" />
          <Stack.Screen name="people/[userId]" />
          <Stack.Screen name="profile/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="media/[mediaId]"
            options={{ presentation: 'fullScreenModal', animation: 'fade' }}
          />
        </Stack.Protected>
        {/* Share links open for everyone, signed in or not. */}
        <Stack.Screen name="share/[token]" />
        {/* Invite links and QR codes: signed-out people see "Sign in to join". */}
        <Stack.Screen name="join/[token]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="dev/ui" />
      </Stack>
    </>
  );
}
