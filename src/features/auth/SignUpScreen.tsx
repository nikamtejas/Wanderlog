import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { Button, Input, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { OnboardingLayout } from '../onboarding/OnboardingLayout';
import { useOnboarding } from '../onboarding/OnboardingProvider';
import { signUpWithEmail } from './api';
import { authErrorMessage } from './errors';
import { SocialButtons } from './SocialButtons';
import { hasErrors, validateSignUp, type FieldErrors, type SignUpValues } from './validation';

const t = strings.auth;

export function SignUpScreen() {
  const { prefs, update } = useOnboarding();
  const toast = useToast();
  const [values, setValues] = useState<SignUpValues>({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<SignUpValues>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const nextErrors = validateSignUp(values);
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    setSubmitting(true);
    // Set before sign-up so the currency is saved even if the session starts immediately.
    if (prefs.currency) update({ pendingCurrencySync: true });
    try {
      const signedIn = await signUpWithEmail(values);
      if (!signedIn) {
        // Email confirmation is on (hosted projects): sign in after confirming.
        toast.show({ message: t.checkEmail, duration: 6000 });
        router.replace('/sign-in');
      }
    } catch (error) {
      update({ pendingCurrencySync: false });
      setFormError(authErrorMessage(error as Error));
      setSubmitting(false);
    }
  };

  return (
    <OnboardingLayout
      showBack
      title={t.signUpTitle}
      body={t.signUpBody}
      footer={
        <Button
          label={t.haveAccount}
          variant="ghost"
          fullWidth
          onPress={() => router.replace('/sign-in')}
        />
      }
    >
      <ScrollView contentContainerClassName="gap-4 px-6 pb-6" keyboardShouldPersistTaps="handled">
        <Input
          label={t.name}
          placeholder={t.namePlaceholder}
          value={values.name}
          onChangeText={(name) => setValues((v) => ({ ...v, name }))}
          error={errors.name}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
        />
        <Input
          label={t.email}
          placeholder={t.emailPlaceholder}
          value={values.email}
          onChangeText={(email) => setValues((v) => ({ ...v, email }))}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
        />
        <Input
          label={t.password}
          placeholder={t.passwordPlaceholder}
          value={values.password}
          onChangeText={(password) => setValues((v) => ({ ...v, password }))}
          error={errors.password}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {formError ? (
          <Text tone="danger" accessibilityLiveRegion="assertive">
            {formError}
          </Text>
        ) : null}
        <Button
          label={submitting ? t.signingUp : t.signUp}
          size="lg"
          fullWidth
          loading={submitting}
          onPress={submit}
        />
        <SocialButtons />
      </ScrollView>
    </OnboardingLayout>
  );
}
