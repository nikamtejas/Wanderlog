import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { signOut } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { authErrorMessage } from '../auth/errors';
import { useOnboarding } from '../onboarding/OnboardingProvider';
import { SocialCard } from '../social/components/SocialCard';

const t = strings.profile;

/** Minimal profile until the Profiles feature (V3) adds editing, stats and trips. */
export function ProfileScreen() {
  const { session } = useAuth();
  const { prefs } = useOnboarding();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);

  const user = session?.user;
  const metadataName: unknown = user?.user_metadata.display_name;
  const name =
    typeof metadataName === 'string' && metadataName ? metadataName : (user?.email ?? '');

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      // The router guard sends the user back to sign-in when the session ends.
      await signOut();
    } catch (error) {
      toast.show({ message: authErrorMessage(error as Error), type: 'error' });
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScrollView contentContainerClassName="gap-6 px-6 pb-10 pt-4">
        <Text variant="display">{strings.tabs.profile}</Text>
        <Card>
          <View className="flex-row items-center gap-4">
            <Avatar name={name} size="lg" />
            <View className="flex-1 gap-0.5">
              <Text variant="heading" numberOfLines={1}>
                {name}
              </Text>
              {user?.email ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {user.email}
                </Text>
              ) : null}
              {prefs.currency ? (
                <Text variant="caption" tone="muted">
                  {t.homeCurrency(prefs.currency)}
                </Text>
              ) : null}
            </View>
          </View>
        </Card>
        {user ? <SocialCard userId={user.id} /> : null}
        <Button
          label={signingOut ? t.signingOut : t.signOut}
          icon="log-out-outline"
          variant="secondary"
          fullWidth
          loading={signingOut}
          onPress={handleSignOut}
        />
        {__DEV__ ? (
          <Button
            label={strings.home.openUiGallery}
            variant="ghost"
            fullWidth
            onPress={() => router.push('/dev/ui')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
