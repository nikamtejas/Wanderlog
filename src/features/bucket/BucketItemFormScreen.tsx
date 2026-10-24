import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, Input, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { PlacePicker } from '../steps/components/PlacePicker';
import type { Place } from '../steps/types';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useAddBucketItem, useBucketItem, useDeleteBucketItem, useUpdateBucketItem } from './api';
import type { BucketItem, BucketVisibility } from './types';

const s = strings.bucket;
const VISIBILITIES: BucketVisibility[] = ['private', 'followers', 'public'];

export function BucketItemFormScreen({ itemId }: { itemId?: string }) {
  const query = useBucketItem(itemId);
  const item = query.data ?? undefined;
  const ready = !itemId || !query.isPending;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {ready ? (
        <ItemForm key={item?.id ?? 'new'} item={item} />
      ) : (
        <View className="gap-4 px-6 pt-16" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={52} />
          <Skeleton height={120} />
        </View>
      )}
    </SafeAreaView>
  );
}

function placeFromItem(item: BucketItem): Place | null {
  if (!item.location) return null;
  const name = item.placeName ?? item.title;
  return { id: item.id, name, address: name, ...item.location, countryCode: item.countryCode };
}

function ItemForm({ item }: { item?: BucketItem }) {
  const toast = useToast();
  const add = useAddBucketItem();
  const update = useUpdateBucketItem();
  const remove = useDeleteBucketItem();
  const [title, setTitle] = useState(item?.title ?? '');
  const [place, setPlace] = useState<Place | null>(item ? placeFromItem(item) : null);
  const [note, setNote] = useState(item?.note ?? '');
  const [visibility, setVisibility] = useState<BucketVisibility>(item?.visibility ?? 'private');
  const [error, setError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  const onError = () => toast.show({ message: s.failed, type: 'error' });

  const save = () => {
    if (!title.trim()) {
      setError(s.titleRequired);
      return;
    }
    const input = {
      title,
      placeName: place?.name ?? null,
      location: place ? { lat: place.lat, lng: place.lng } : null,
      countryCode: place?.countryCode ?? null,
      note,
      visibility,
    };
    const done = () => {
      toast.show({ message: s.saved, type: 'success' });
      router.back();
    };
    if (item) update.mutate({ id: item.id, input }, { onSuccess: done, onError });
    else add.mutate(input, { onSuccess: done, onError });
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" leadingLabel={s.close} title={item ? s.editItem : s.newItem} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        <Input
          label={s.itemTitle}
          placeholder={s.itemTitlePlaceholder}
          value={title}
          onChangeText={setTitle}
          error={error}
          maxLength={120}
        />
        <PlacePicker value={place} onChange={setPlace} />
        <Input
          label={s.note}
          placeholder={s.notePlaceholder}
          value={note}
          onChangeText={setNote}
          maxLength={2000}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
        <View className="gap-2">
          <Text variant="label">{s.whoCanSee}</Text>
          <View className="flex-row flex-wrap gap-2">
            {VISIBILITIES.map((v) => (
              <Chip
                key={v}
                label={s.visibility[v]}
                selected={visibility === v}
                onPress={() => setVisibility(v)}
              />
            ))}
          </View>
        </View>
        <Button
          label={s.save}
          size="lg"
          fullWidth
          loading={add.isPending || update.isPending}
          onPress={save}
        />
        {item ? (
          <Button
            label={s.deleteItem}
            icon="trash-outline"
            variant="ghost"
            fullWidth
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </ScrollView>
      <ConfirmSheet
        visible={confirming}
        title={s.deleteTitle}
        body={s.deleteBody}
        confirmLabel={s.deleteConfirm}
        cancelLabel={s.keep}
        loading={remove.isPending}
        onConfirm={() => {
          if (!item) return;
          remove.mutate(item.id, {
            onSuccess: () => {
              toast.show({ message: s.deleted });
              setConfirming(false);
              router.back();
            },
            onError,
          });
        }}
        onClose={() => setConfirming(false)}
      />
    </KeyboardAvoidingView>
  );
}
