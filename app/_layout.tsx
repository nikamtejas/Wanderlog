import '../global.css';

import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { fontAssets, ThemeProvider, ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { OfflineStatus } from '@/features/offline/components/OfflineStatus';
import { OfflineQueryProvider, setupOfflineMutations } from '@/features/offline/OfflineProvider';
import { OnboardingProvider } from '@/features/onboarding/OnboardingProvider';
import { usePurchasesSession } from '@/features/premium/api';
import { RootNavigator } from '@/features/shell/RootNavigator';
// Define the background location tasks; the OS may start the app just to run them.
import '@/features/live/share';
import '@/features/tracking/tracking';
import { queryClient } from '@/lib/queryClient';

// Before the saved cache is restored, so queued writes from last session can resume.
setupOfflineMutations(queryClient);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);

  // On a font error we still render with system fonts rather than a blank screen.
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <OfflineQueryProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <OnboardingProvider>
                <RootNavigator />
              </OnboardingProvider>
              <OfflineStatus />
              <PurchasesSession />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </OfflineQueryProvider>
      <StatusBar style="auto" />
    </GestureHandlerRootView>
  );
}

/** Keeps the RevenueCat user in step with the Supabase session. Renders nothing. */
function PurchasesSession() {
  usePurchasesSession();
  return null;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
