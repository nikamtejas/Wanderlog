import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  EmptyState,
  Input,
  Skeleton,
  Text,
  useTheme,
  useToast,
  type IconName,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { PlacePicker } from '../steps/components/PlacePicker';
import type { Place } from '../steps/types';
import { useTrips } from '../trips/api';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { DateField } from '../trips/components/DateField';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { withDate, withTime } from '../trips/dates';
import { hasErrors } from '../trips/validation';
import { useCancelEvent, useCreateEvent, useDeleteEvent, useEvent, useUpdateEvent } from './api';
import { DEFAULT_DURATION_MS, eventErrorReason } from './rules';
import type { EventDraft, EventKind, EventVisibility, TravelEvent } from './types';
import { parseCapacity, validateEvent, type EventErrors } from './validation';

const s = strings.events;

export const kindIcons: Record<EventKind, IconName> = {
  meetup: 'people-outline',
  hike: 'trail-sign-outline',
  festival: 'musical-notes-outline',
  tour: 'map-outline',
};
const KINDS = Object.keys(kindIcons) as EventKind[];
const VISIBILITIES: EventVisibility[] = ['public', 'followers'];

type EventFormScreenProps = {
  /** Edit this event instead of creating one. */
  eventId?: string;
  /** Preselected trip for a new event. */
  tripId?: string;
};

export function EventFormScreen({ eventId, tripId }: EventFormScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {eventId ? <EditEvent eventId={eventId} /> : <EventForm tripId={tripId} />}
    </SafeAreaView>
  );
}

function EditEvent({ eventId }: { eventId: string }) {
  const myId = useAuth().session?.user.id;
  const event = useEvent(eventId);

  if (event.isPending) {
    return (
      <View className="gap-4 px-6 pt-16" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={52} />
        <Skeleton height={120} />
      </View>
    );
  }
  // Only the host edits (RLS agrees); everyone else gets "not found".
  if (!event.data || event.data.host.id !== myId) {
    return (
      <>
        <ScreenHeader leading="close" leadingLabel={s.close} />
        <EmptyState
          icon="help-circle-outline"
          title={event.isError ? s.loadError : s.notFoundTitle}
          actionLabel={event.isError ? s.retry : undefined}
          onAction={event.isError ? () => void event.refetch() : undefined}
        />
      </>
    );
  }
  return <EventForm key={event.data.id} event={event.data} />;
}

/** Tomorrow at 10:00, a sensible first suggestion. */
function defaultStart(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  return date;
}

function placeFromEvent(event: TravelEvent): Place {
  const name = event.placeName ?? event.city ?? s.meetingPoint;
  return {
    id: event.id,
    name,
    address: event.city ?? '',
    ...event.location,
    countryCode: event.countryCode,
  };
}

function EventForm({ event, tripId: initialTripId }: { event?: TravelEvent; tripId?: string }) {
  const toast = useToast();
  const { colors } = useTheme();
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent(event?.id ?? '');
  const cancelEvent = useCancelEvent(event?.id ?? '');
  const deleteEvent = useDeleteEvent();
  const trips = useTrips();
  const myTrips = useMemo(() => trips.data?.pages.flat().slice(0, 6) ?? [], [trips.data]);

  const [kind, setKind] = useState<EventKind>(event?.kind ?? 'meetup');
  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [place, setPlace] = useState<Place | null>(event ? placeFromEvent(event) : null);
  const [meetingNote, setMeetingNote] = useState(event?.meetingNote ?? '');
  const [startsAt, setStartsAt] = useState(() =>
    event ? new Date(event.startsAt) : defaultStart(),
  );
  const [endsAt, setEndsAt] = useState<Date | null>(() =>
    event?.endsAt ? new Date(event.endsAt) : null,
  );
  const [capacity, setCapacity] = useState(event?.capacity ? String(event.capacity) : '');
  const [visibility, setVisibility] = useState<EventVisibility>(event?.visibility ?? 'public');
  const [requiresApproval, setRequiresApproval] = useState(event?.requiresApproval ?? false);
  const [hideExactLocation, setHideExactLocation] = useState(event?.hideExactLocation ?? false);
  const [tripId, setTripId] = useState<string | null>(
    event ? event.tripId : (initialTripId ?? null),
  );
  const [errors, setErrors] = useState<EventErrors>({});
  const [confirming, setConfirming] = useState<'cancel' | 'delete' | null>(null);

  const saving = createEvent.isPending || updateEvent.isPending;
  const showError = (error: { code?: string; message?: string }) =>
    toast.show({ message: s.errors[eventErrorReason(error)], type: 'error' });

  const save = () => {
    const nextErrors = validateEvent(
      { title, place, startsAt, endsAt, capacity },
      new Date(),
      event ? new Date(event.startsAt) : undefined,
    );
    setErrors(nextErrors);
    if (hasErrors(nextErrors) || !place) return;

    const draft: EventDraft = {
      kind,
      title,
      description,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt?.toISOString() ?? null,
      location: { lat: place.lat, lng: place.lng },
      placeName: place.name,
      meetingNote,
      capacity: parseCapacity(capacity),
      visibility,
      requiresApproval,
      hideExactLocation,
      tripId,
    };
    if (event) {
      updateEvent.mutate(draft, {
        onSuccess: () => {
          toast.show({ message: s.saved, type: 'success' });
          router.back();
        },
        onError: showError,
      });
    } else {
      createEvent.mutate(draft, {
        onSuccess: (id) => {
          toast.show({ message: s.created, type: 'success' });
          router.replace({ pathname: '/events/[eventId]', params: { eventId: id } });
        },
        onError: showError,
      });
    }
  };

  const confirm = () => {
    if (!event) return;
    if (confirming === 'cancel') {
      cancelEvent.mutate(undefined, {
        onSuccess: () => {
          toast.show({ message: s.cancelled });
          setConfirming(null);
          router.back();
        },
        onError: showError,
      });
    } else if (confirming === 'delete') {
      deleteEvent.mutate(event.id, {
        onSuccess: () => {
          toast.show({ message: s.deleted });
          setConfirming(null);
          router.dismissAll();
        },
        onError: showError,
      });
    }
  };

  const toggle = (label: string, hint: string, value: boolean, onChange: (v: boolean) => void) => (
    <View className="flex-row items-center gap-4">
      <View className="flex-1 gap-0.5">
        <Text variant="bodyStrong">{label}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent }}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        leading="close"
        leadingLabel={s.close}
        title={event ? s.editEvent : s.newEvent}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        <View className="gap-2">
          <Text variant="label">{s.kind}</Text>
          <View className="flex-row flex-wrap gap-2">
            {KINDS.map((k) => (
              <Chip
                key={k}
                label={s.kinds[k]}
                icon={kindIcons[k]}
                selected={kind === k}
                onPress={() => setKind(k)}
              />
            ))}
          </View>
        </View>

        <Input
          label={s.title}
          placeholder={s.titlePlaceholder}
          value={title}
          onChangeText={setTitle}
          error={errors.title}
          maxLength={120}
        />

        <PlacePicker value={place} onChange={setPlace} error={errors.place} />
        <Input
          label={s.meetingNote}
          placeholder={s.meetingNotePlaceholder}
          value={meetingNote}
          onChangeText={setMeetingNote}
          maxLength={1000}
        />

        <View className="flex-row flex-wrap gap-4">
          <View className="min-w-40 flex-1">
            <DateField
              label={s.date}
              mode="date"
              value={startsAt}
              minimumDate={event ? undefined : new Date()}
              onChange={(date) => setStartsAt((current) => withDate(current, date))}
              error={errors.startsAt}
            />
          </View>
          <View className="min-w-32">
            <DateField
              label={s.starts}
              mode="time"
              value={startsAt}
              onChange={(time) => setStartsAt((current) => withTime(current, time))}
            />
          </View>
        </View>
        {endsAt ? (
          <View className="gap-2">
            <View className="flex-row flex-wrap gap-4">
              <View className="min-w-40 flex-1">
                <DateField
                  label={s.endDate}
                  mode="date"
                  value={endsAt}
                  minimumDate={startsAt}
                  onChange={(date) => setEndsAt((current) => withDate(current ?? startsAt, date))}
                  error={errors.endsAt}
                />
              </View>
              <View className="min-w-32">
                <DateField
                  label={s.ends}
                  mode="time"
                  value={endsAt}
                  onChange={(time) => setEndsAt((current) => withTime(current ?? startsAt, time))}
                />
              </View>
            </View>
            <Button label={s.removeEnd} variant="ghost" onPress={() => setEndsAt(null)} />
          </View>
        ) : (
          <Button
            label={s.addEnd}
            icon="add"
            variant="secondary"
            onPress={() => setEndsAt(new Date(startsAt.getTime() + DEFAULT_DURATION_MS))}
          />
        )}

        <Input
          label={s.description}
          placeholder={s.descriptionPlaceholder}
          value={description}
          onChangeText={setDescription}
          maxLength={4000}
          multiline
          numberOfLines={5}
          textAlignVertical="top"
        />

        <Input
          label={s.capacity}
          placeholder={s.capacityPlaceholder}
          hint={s.capacityHint}
          value={capacity}
          onChangeText={setCapacity}
          error={errors.capacity}
          keyboardType="number-pad"
          maxLength={4}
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

        {toggle(s.requiresApproval, s.requiresApprovalHint, requiresApproval, setRequiresApproval)}
        {toggle(
          s.hideExactLocation,
          s.hideExactLocationHint,
          hideExactLocation,
          setHideExactLocation,
        )}

        {myTrips.length > 0 ? (
          <View className="gap-2">
            <Text variant="label">{s.linkTrip}</Text>
            <View className="flex-row flex-wrap gap-2">
              <Chip label={s.noTrip} selected={tripId === null} onPress={() => setTripId(null)} />
              {myTrips.map((trip) => (
                <Chip
                  key={trip.id}
                  label={trip.title}
                  icon="map-outline"
                  selected={tripId === trip.id}
                  onPress={() => setTripId(trip.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <Button
          label={event ? s.save : s.create}
          size="lg"
          fullWidth
          loading={saving}
          onPress={save}
        />
        {event && !event.cancelledAt ? (
          <Button
            label={s.cancelEvent}
            icon="close-circle-outline"
            variant="ghost"
            fullWidth
            onPress={() => setConfirming('cancel')}
          />
        ) : null}
        {event ? (
          <Button
            label={s.deleteEvent}
            icon="trash-outline"
            variant="ghost"
            fullWidth
            onPress={() => setConfirming('delete')}
          />
        ) : null}
      </ScrollView>
      <ConfirmSheet
        visible={confirming !== null}
        title={confirming === 'delete' ? s.deleteTitle : s.cancelTitle}
        body={confirming === 'delete' ? s.deleteBody : s.cancelBody}
        confirmLabel={confirming === 'delete' ? s.deleteConfirm : s.cancelEvent}
        cancelLabel={s.keepEvent}
        loading={cancelEvent.isPending || deleteEvent.isPending}
        onConfirm={confirm}
        onClose={() => setConfirming(null)}
      />
    </KeyboardAvoidingView>
  );
}
