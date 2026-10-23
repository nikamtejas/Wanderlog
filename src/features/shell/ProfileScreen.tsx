import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { signOut } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import { authErrorMessage } from '../auth/errors';
import { useOnboarding } from '../onboarding/OnboardingProvider';
import { ProfileScreen as PublicProfile } from '../profiles/ProfileScreen';
import { SocialCard } from '../social/components/SocialCard';

const t = strings.profile;

/** The Profile tab: my profile as others see it, with my account settings underneath. */
export function ProfileScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  if (!userId) return null;
  return <PublicProfile userId={userId} footer={<AccountSection userId={userId} />} />;
}

function AccountSection({ userId }: { userId: string }) {
  const { session } = useAuth();
  const { prefs } = useOnboarding();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const email = session?.user.email;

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
    <View className="gap-4 pt-6">
      <Text variant="heading">{t.account}</Text>
      {email || prefs.currency ? (
        <Card>
          <View className="gap-0.5">
            {email ? (
              <Text variant="bodyStrong" numberOfLines={1}>
                {email}
              </Text>
            ) : null}
            {prefs.currency ? (
              <Text variant="caption" tone="muted">
                {t.homeCurrency(prefs.currency)}
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}
      <SocialCard userId={userId} showCounts={false} />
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
    </View>
  );
}
