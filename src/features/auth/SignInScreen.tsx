import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { Button, Input, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { OnboardingLayout } from '../onboarding/OnboardingLayout';
import { signInWithEmail } from './api';
import { authErrorMessage } from './errors';
import { SocialButtons } from './SocialButtons';
import { hasErrors, validateSignIn, type FieldErrors, type SignInValues } from './validation';

const t = strings.auth;

export function SignInScreen() {
  const [values, setValues] = useState<SignInValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<SignInValues>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const nextErrors = validateSignIn(values);
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    setSubmitting(true);
    try {
      // On success the session changes and the router guard opens the app.
      await signInWithEmail(values);
    } catch (error) {
      setFormError(authErrorMessage(error as Error));
      setSubmitting(false);
    }
  };

  return (
    <OnboardingLayout
      showBack
      title={t.signInTitle}
      body={t.signInBody}
      footer={
        <Button
          label={t.noAccount}
          variant="ghost"
          fullWidth
          onPress={() => router.replace('/sign-up')}
        />
      }
    >
      <ScrollView contentContainerClassName="gap-4 px-6 pb-6" keyboardShouldPersistTaps="handled">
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
          value={values.password}
          onChangeText={(password) => setValues((v) => ({ ...v, password }))}
          error={errors.password}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {formError ? (
          <Text tone="danger" accessibilityLiveRegion="assertive">
            {formError}
          </Text>
        ) : null}
        <Button
          label={submitting ? t.signingIn : t.signIn}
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
