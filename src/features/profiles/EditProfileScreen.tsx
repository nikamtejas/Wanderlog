import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, EmptyState, Input, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { personName } from '../social/people';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useProfile, useUpdateProfile } from './api';
import { pickAvatar, uploadAvatar } from './avatar';
import type { Profile } from './types';
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  USERNAME_MAX,
  validateProfile,
  type ProfileErrors,
} from './validation';

const e = strings.profile.edit;

export function EditProfileScreen() {
  const myId = useAuth().session?.user.id ?? '';
  const profile = useProfile(myId);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {profile.isPending ? (
        <View className="items-center gap-4 px-6 pt-16">
          <Skeleton height={80} width={80} radius={40} />
          <Skeleton height={52} />
          <Skeleton height={52} />
          <Skeleton height={96} />
        </View>
      ) : profile.data ? (
        // Keyed so the form re-initialises when the saved profile changes underneath.
        <ProfileForm key={profile.data.id} profile={profile.data} />
      ) : (
        <>
          <ScreenHeader leading="close" leadingLabel={e.close} />
          <EmptyState
            icon="cloud-offline-outline"
            title={strings.profile.loadError}
            actionLabel={strings.profile.retry}
            onAction={() => void profile.refetch()}
          />
        </>
      )}
    </SafeAreaView>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const update = useUpdateProfile();

  const [displayName, setDisplayName] = useState(profile.displayName ?? '');
  const [username, setUsername] = useState(profile.username ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<ProfileErrors>({});

  const changePhoto = async () => {
    const asset = await pickAvatar();
    if (!asset) return;
    setUploading(true);
    try {
      setAvatarUrl(await uploadAvatar(asset));
    } catch {
      toast.show({ message: e.photoFailed, type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const input = { displayName, username, bio, avatarUrl };
    const nextErrors = validateProfile(input);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      await update.mutateAsync(input);
      toast.show({ message: e.saved, type: 'success' });
      router.back();
    } catch (error) {
      // unique_violation: someone else has this username.
      if ((error as { code?: string }).code === '23505') {
        setErrors({ username: e.errors.usernameTaken });
      } else {
        toast.show({ message: e.failed, type: 'error' });
      }
    }
  };

  const name = personName({ displayName: displayName || profile.displayName, username });

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" leadingLabel={e.close} title={e.title} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        <View className="items-center gap-3">
          <View>
            <Avatar name={name} uri={avatarUrl} size="lg" />
            {uploading ? (
              <View
                className="absolute inset-0 items-center justify-center rounded-full"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
                accessible
                accessibilityLabel={e.uploadingPhoto}
              >
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
          </View>
          <View className="flex-row gap-2">
            <Button
              label={avatarUrl ? e.changePhoto : e.addPhoto}
              icon="camera-outline"
              variant="secondary"
              disabled={uploading}
              onPress={() => void changePhoto()}
            />
            {avatarUrl ? (
              <Button
                label={e.removePhoto}
                variant="ghost"
                disabled={uploading}
                onPress={() => setAvatarUrl(null)}
              />
            ) : null}
          </View>
        </View>

        <Input
          label={e.displayName}
          placeholder={e.displayNamePlaceholder}
          value={displayName}
          onChangeText={setDisplayName}
          error={errors.displayName}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          returnKeyType="next"
        />
        <Input
          label={e.username}
          hint={e.usernameHint}
          icon="at"
          value={username}
          onChangeText={setUsername}
          error={errors.username}
          maxLength={USERNAME_MAX + 1}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          returnKeyType="next"
        />
        <View className="gap-1">
          <Input
            label={e.bio}
            placeholder={e.bioPlaceholder}
            value={bio}
            onChangeText={setBio}
            error={errors.bio}
            multiline
            maxLength={BIO_MAX}
          />
          <Text variant="caption" tone="muted" className="self-end">
            {e.bioCount(bio.length, BIO_MAX)}
          </Text>
        </View>

        <Button
          label={update.isPending ? e.saving : e.save}
          size="lg"
          fullWidth
          loading={update.isPending}
          disabled={uploading}
          onPress={() => void save()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
