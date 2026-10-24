import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  EmptyState,
  Input,
  Skeleton,
  Text,
  TextArea,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { AddMedia } from '../media/components/AddMedia';
import { NearbyButton } from '../nearby/components/NearbyButton';
import { useAuth } from '../auth/AuthProvider';
import { MediaStrip } from '../media/components/MediaStrip';
import { useTrip, useTrips } from '../trips/api';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { DateField } from '../trips/components/DateField';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { VisibilityPicker } from '../trips/components/VisibilityPicker';
import { parseISODate, toISODate, withDate, withTime } from '../trips/dates';
import type { Trip, TripVisibility } from '../trips/types';
import { hasErrors } from '../trips/validation';
import { newId, nowISO } from '../offline/sync';
import { storeStepInput, useCreateStep, useDeleteStep, useStep, useUpdateStep } from './api';
import { PlacePicker } from './components/PlacePicker';
import { isMyStep } from './shared';
import { StepView } from './StepView';
import type { StepPrefill } from './prefill';
import type { Place, Step } from './types';
import { validateStep, type StepErrors } from './validation';

const s = strings.steps;

type StepFormScreenProps = {
  /** Preselected trip; when missing, the user picks one of their trips. */
  tripId?: string;
  /** Edit this step instead of creating one. */
  stepId?: string;
  /** Prefill for a new step, e.g. a place where tracking noticed a stop. */
  prefill?: StepPrefill;
};

export function StepFormScreen({ tripId, stepId, prefill }: StepFormScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {stepId ? (
        <EditStep stepId={stepId} tripId={tripId} />
      ) : (
        <NewStep tripId={tripId} prefill={prefill} />
      )}
    </SafeAreaView>
  );
}

function Loading() {
  return (
    <View className="gap-4 px-6 pt-16" accessible accessibilityLabel={strings.ui.loading}>
      <Skeleton height={52} />
      <Skeleton height={120} />
    </View>
  );
}

function NewStep({ tripId: initialTripId, prefill }: { tripId?: string; prefill?: StepPrefill }) {
  const trips = useTrips();
  const myTrips = useMemo(() => trips.data?.pages.flat() ?? [], [trips.data]);
  const [chosenId, setChosenId] = useState(initialTripId);
  const tripId = chosenId ?? myTrips[0]?.id;
  const trip = useTrip(tripId ?? '');

  if (!tripId && trips.isPending) return <Loading />;
  if (!tripId) {
    return (
      <>
        <ScreenHeader leading="close" leadingLabel={s.close} title={s.newStep} />
        <EmptyState
          icon="map-outline"
          title={s.noTripTitle}
          message={s.noTripBody}
          actionLabel={strings.trips.startTrip}
          onAction={() => router.replace('/trips/new')}
        />
      </>
    );
  }
  if (!trip.data) return <Loading />;

  return (
    <StepForm
      key={trip.data.id}
      trip={trip.data}
      prefill={prefill}
      // Offer the trip choice only when the user didn't come from a trip.
      tripChoices={initialTripId ? undefined : myTrips}
      onChooseTrip={setChosenId}
    />
  );
}

function EditStep({ stepId, tripId }: { stepId: string; tripId?: string }) {
  const myId = useAuth().session?.user.id;
  const step = useStep(stepId, tripId);
  const trip = useTrip(step.data?.tripId ?? tripId ?? '');

  if (step.isPending || (step.data && !trip.data)) return <Loading />;
  if (!step.data || !trip.data) {
    return (
      <>
        <ScreenHeader leading="close" leadingLabel={s.close} />
        {step.isError ? (
          <EmptyState
            icon="help-circle-outline"
            title={strings.common.somethingWentWrong}
            actionLabel={strings.trips.retry}
            onAction={() => void step.refetch()}
          />
        ) : (
          // Private, delayed, inside a hidden zone, or deleted: not shared with me.
          <EmptyState
            icon="lock-closed-outline"
            title={s.view.notFoundTitle}
            message={s.view.notFoundBody}
          />
        )}
      </>
    );
  }
  // Someone else's step (a trip I follow, or another member's on a group trip) is read only.
  if (!isMyStep(step.data, myId)) return <StepView step={step.data} trip={trip.data} />;
  return <StepForm key={step.data.id} trip={trip.data} step={step.data} />;
}

/** Default arrival: now, clamped into the trip's dates so the step lands on a valid day. */
function defaultArrival(trip: Trip): Date {
  const now = new Date();
  const today = toISODate(now);
  if (today < trip.start_date) return withDate(now, parseISODate(trip.start_date));
  if (trip.end_date && today > trip.end_date) return withDate(now, parseISODate(trip.end_date));
  return now;
}

function placeFromStep(step: Step): Place {
  return {
    id: step.id,
    name: step.placeName ?? strings.steps.currentLocation,
    address: step.placeName ?? '',
    lat: step.lat,
    lng: step.lng,
    countryCode: step.countryCode,
  };
}

type StepFormProps = {
  trip: Trip;
  step?: Step;
  prefill?: StepPrefill;
  tripChoices?: Trip[];
  onChooseTrip?: (tripId: string) => void;
};

function StepForm({ trip, step, prefill, tripChoices, onChooseTrip }: StepFormProps) {
  const toast = useToast();
  const createStep = useCreateStep();
  const updateStep = useUpdateStep();
  const deleteStep = useDeleteStep();

  const [place, setPlace] = useState<Place | null>(
    step ? placeFromStep(step) : (prefill?.place ?? null),
  );
  const [arrivedAt, setArrivedAt] = useState(() =>
    step ? new Date(step.arrivedAt) : (prefill?.arrivedAt ?? defaultArrival(trip)),
  );
  const [title, setTitle] = useState(step?.title ?? '');
  const [story, setStory] = useState(step?.story ?? '');
  const [visibility, setVisibility] = useState<TripVisibility | null>(step?.visibility ?? null);
  const [errors, setErrors] = useState<StepErrors>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const tripDates = { startDate: trip.start_date, endDate: trip.end_date };

  const save = () => {
    const draft = { tripId: trip.id, place, arrivedAt, title, story, visibility };
    const nextErrors = validateStep(draft, tripDates);
    setErrors(nextErrors);
    if (hasErrors(nextErrors) || !place) return;
    const input = storeStepInput({ ...draft, place });

    // The timeline updates right away (optimistic); the request runs now or, when offline,
    // once the connection is back. Failures roll back with a toast from OfflineStatus.
    if (step) {
      updateStep.mutate({
        id: step.id,
        input,
        editedAt: nowISO(),
        baseUpdatedAt: step.updatedAt ?? null,
      });
      toast.show({ message: s.saved, type: 'success' });
    } else {
      createStep.mutate({ id: newId(), input, editedAt: nowISO() });
      toast.show({ message: s.added, type: 'success' });
    }
    router.back();
  };

  const remove = () => {
    if (!step) return;
    setConfirmingDelete(false);
    deleteStep.mutate({ id: step.id, tripId: trip.id });
    toast.show({ message: s.deleted });
    router.back();
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" leadingLabel={s.close} title={step ? s.editStep : s.newStep} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        {tripChoices && tripChoices.length > 1 ? (
          <View className="gap-2">
            <Text variant="label">{s.chooseTrip}</Text>
            <View className="flex-row flex-wrap gap-2">
              {tripChoices.slice(0, 6).map((choice) => (
                <Chip
                  key={choice.id}
                  label={choice.title}
                  selected={choice.id === trip.id}
                  onPress={() => onChooseTrip?.(choice.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <PlacePicker value={place} onChange={setPlace} error={errors.place} />
        {place ? <NearbyButton place={place} /> : null}

        <Input
          label={s.title}
          placeholder={place?.name}
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          maxLength={120}
        />
        <View className="flex-row flex-wrap gap-4">
          <View className="min-w-40 flex-1">
            <DateField
              label={s.arrivalDate}
              mode="date"
              value={arrivedAt}
              minimumDate={parseISODate(trip.start_date)}
              maximumDate={trip.end_date ? parseISODate(trip.end_date) : undefined}
              onChange={(date) => setArrivedAt((current) => withDate(current, date))}
              error={errors.arrivedAt}
            />
          </View>
          <View className="min-w-32">
            <DateField
              label={s.arrivalTime}
              mode="time"
              value={arrivedAt}
              onChange={(time) => setArrivedAt((current) => withTime(current, time))}
            />
          </View>
        </View>
        <TextArea
          label={s.story}
          placeholder={s.storyPlaceholder}
          value={story}
          onChangeText={setStory}
          error={errors.story}
          minHeight={200}
          serif
        />
        <VisibilityPicker
          label={s.visibility}
          value={visibility}
          onChange={setVisibility}
          allowSameAsTrip
        />
        {/* Media needs the step's id, so it shows once the step exists. */}
        {step ? (
          <View className="gap-3">
            <Text variant="label">{strings.media.sectionTitle}</Text>
            <MediaStrip tripId={trip.id} stepId={step.id} />
            <AddMedia trip={trip} steps={[step]} stepId={step.id} />
          </View>
        ) : null}
        <Button label={s.save} size="lg" fullWidth onPress={save} />
        {step ? (
          <Button
            label={s.delete}
            icon="trash-outline"
            variant="ghost"
            fullWidth
            onPress={() => setConfirmingDelete(true)}
          />
        ) : null}
      </ScrollView>
      <ConfirmSheet
        visible={confirmingDelete}
        title={s.deleteTitle}
        body={s.deleteBody}
        confirmLabel={s.deleteConfirm}
        cancelLabel={s.cancel}
        onConfirm={remove}
        onClose={() => setConfirmingDelete(false)}
      />
    </KeyboardAvoidingView>
  );
}
