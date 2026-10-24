import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, EmptyState, Input, Skeleton, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { newId, nowISO } from '../offline/sync';

import { useCreateTrip, useDeleteTrip, useTrip, useUpdateTrip } from './api';
import { ConfirmSheet } from './components/ConfirmSheet';
import { DateField } from './components/DateField';
import { ScreenHeader } from './components/ScreenHeader';
import { VisibilityPicker } from './components/VisibilityPicker';
import { parseISODate, toISODate } from './dates';
import type { Trip, TripInput, TripVisibility } from './types';
import { hasErrors, validateTrip, type TripErrors } from './validation';

const t = strings.trips;

/** Create a trip, or edit one when `tripId` is given. */
export function TripFormScreen({ tripId }: { tripId?: string }) {
  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {tripId ? <EditTrip tripId={tripId} /> : <TripForm />}
    </SafeAreaView>
  );
}

function EditTrip({ tripId }: { tripId: string }) {
  const { data: trip, isPending } = useTrip(tripId);

  if (isPending) {
    return (
      <View className="gap-4 px-6 pt-16">
        <Skeleton height={52} />
        <Skeleton height={96} />
      </View>
    );
  }
  if (!trip) {
    return (
      <>
        <ScreenHeader leading="close" leadingLabel={t.close} />
        <EmptyState icon="help-circle-outline" title={t.notFoundTitle} message={t.notFoundBody} />
      </>
    );
  }
  // Keyed so the form re-initialises if a different trip is opened.
  return <TripForm key={trip.id} trip={trip} />;
}

function TripForm({ trip }: { trip?: Trip }) {
  const toast = useToast();
  const createTrip = useCreateTrip();
  const updateTrip = useUpdateTrip();
  const deleteTrip = useDeleteTrip();

  const [title, setTitle] = useState(trip?.title ?? '');
  const [description, setDescription] = useState(trip?.description ?? '');
  const [startDate, setStartDate] = useState(trip?.start_date ?? toISODate(new Date()));
  const [endDate, setEndDate] = useState<string | null>(trip?.end_date ?? null);
  const [visibility, setVisibility] = useState<TripVisibility>(
    trip?.visibility === 'public' ? 'public' : 'private',
  );
  const [errors, setErrors] = useState<TripErrors>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const save = () => {
    const input: TripInput = { title, description, startDate, endDate, visibility };
    const nextErrors = validateTrip(input);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    // Saved on the phone right away (optimistic); the request runs now or, when
    // offline, once the connection is back. Failures show a toast from OfflineStatus.
    const editedAt = nowISO();
    if (trip) {
      updateTrip.mutate({ id: trip.id, input, editedAt, baseUpdatedAt: trip.updated_at });
      toast.show({ message: t.saved, type: 'success' });
      router.back();
    } else {
      const id = newId();
      createTrip.mutate({ id, input, editedAt });
      toast.show({ message: t.created, type: 'success' });
      router.replace({ pathname: '/trips/[tripId]', params: { tripId: id } });
    }
  };

  const remove = () => {
    if (!trip) return;
    deleteTrip.mutate({ id: trip.id });
    setConfirmingDelete(false);
    toast.show({ message: t.deleted });
    // Close this modal and the deleted trip's detail screen underneath it.
    router.dismissTo('/trips');
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" leadingLabel={t.close} title={trip ? t.editTrip : t.newTrip} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        <Input
          label={t.title}
          placeholder={t.titlePlaceholder}
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          maxLength={120}
          autoFocus={!trip}
          returnKeyType="next"
        />
        <Input
          label={t.description}
          placeholder={t.descriptionPlaceholder}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
        />
        <DateField
          label={t.startDate}
          mode="date"
          value={parseISODate(startDate)}
          onChange={(date) => setStartDate(toISODate(date))}
        />
        <View className="gap-3">
          <Chip
            label={t.stillTravelling}
            icon="airplane-outline"
            selected={endDate === null}
            onPress={() => setEndDate(endDate === null ? startDate : null)}
          />
          {endDate !== null ? (
            <DateField
              label={t.endDate}
              mode="date"
              value={parseISODate(endDate)}
              minimumDate={parseISODate(startDate)}
              onChange={(date) => setEndDate(toISODate(date))}
              error={errors.endDate}
            />
          ) : null}
        </View>
        <VisibilityPicker
          label={t.visibility}
          value={visibility}
          onChange={(next) => setVisibility(next ?? 'private')}
        />
        <Button label={trip ? t.save : t.create} size="lg" fullWidth onPress={save} />
        {trip ? (
          <Button
            label={t.delete}
            icon="trash-outline"
            variant="ghost"
            fullWidth
            onPress={() => setConfirmingDelete(true)}
          />
        ) : null}
      </ScrollView>
      <ConfirmSheet
        visible={confirmingDelete}
        title={t.deleteTitle}
        body={t.deleteBody}
        confirmLabel={t.deleteConfirm}
        cancelLabel={t.cancel}
        onConfirm={remove}
        onClose={() => setConfirmingDelete(false)}
      />
    </KeyboardAvoidingView>
  );
}
