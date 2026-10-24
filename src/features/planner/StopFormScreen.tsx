import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Input, Skeleton, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useHomeCurrency } from '../expenses/api';
import { NearbyButton } from '../nearby/components/NearbyButton';
import { PlacePicker } from '../steps/components/PlacePicker';
import type { Place } from '../steps/types';
import { useTrip } from '../trips/api';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { DateField } from '../trips/components/DateField';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { parseISODate, toISODate } from '../trips/dates';
import { hasErrors } from '../trips/validation';
import {
  useAddPlannedStop,
  useDeletePlannedStop,
  usePlannedStops,
  useUpdatePlannedStop,
} from './api';
import { CurrencySheet } from './components/CurrencySheet';
import { nextPosition } from './plan';
import type { PlannedStop } from './types';
import { parseCost, parseNights, validateStop, type StopErrors } from './validation';

const s = strings.planner;

export function StopFormScreen({ tripId, stopId }: { tripId: string; stopId?: string }) {
  const stops = usePlannedStops(tripId);
  const stop = stopId ? stops.data?.find((item) => item.id === stopId) : undefined;
  const ready = !stopId || !!stop || stops.isError;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {ready ? (
        <StopForm
          key={stop?.id ?? 'new'}
          tripId={tripId}
          stop={stop}
          position={nextPosition(stops.data ?? [])}
        />
      ) : (
        <View className="gap-4 px-6 pt-16" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={52} />
          <Skeleton height={120} />
        </View>
      )}
    </SafeAreaView>
  );
}

function placeFromStop(stop: PlannedStop): Place | null {
  if (!stop.location) return null;
  const name = stop.placeName ?? stop.title ?? '';
  return { id: stop.id, name, address: name, ...stop.location, countryCode: stop.countryCode };
}

function StopForm({
  tripId,
  stop,
  position,
}: {
  tripId: string;
  stop?: PlannedStop;
  position: number;
}) {
  const toast = useToast();
  const trip = useTrip(tripId);
  const home = useHomeCurrency();
  const add = useAddPlannedStop(tripId);
  const update = useUpdatePlannedStop(tripId);
  const remove = useDeletePlannedStop(tripId);

  const [place, setPlace] = useState<Place | null>(stop ? placeFromStop(stop) : null);
  const [title, setTitle] = useState(stop?.title ?? '');
  const [date, setDate] = useState<Date | null>(() =>
    stop?.plannedDate ? parseISODate(stop.plannedDate) : null,
  );
  const [nights, setNights] = useState(stop?.nights ? String(stop.nights) : '');
  const [cost, setCost] = useState(
    stop?.estimatedCost !== null && stop ? String(stop.estimatedCost) : '',
  );
  const [currency, setCurrency] = useState<string | null>(stop?.estimatedCurrency ?? null);
  const [note, setNote] = useState(stop?.note ?? '');
  const [errors, setErrors] = useState<StopErrors>({});
  const [sheet, setSheet] = useState<'currency' | 'delete' | null>(null);

  const shownCurrency = currency ?? home.data ?? 'EUR';
  const tripStart = trip.data ? parseISODate(trip.data.start_date) : new Date();
  const onError = () => toast.show({ message: s.errors.failed, type: 'error' });

  const save = () => {
    const nextErrors = validateStop({ place, title, nights, cost });
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;
    const estimatedCost = parseCost(cost);
    const input = {
      title: title.trim() || null,
      // An edited stop keeps its (possibly blurred, copied) place name unless the place changed.
      placeName: place?.name ?? stop?.placeName ?? null,
      location: place ? { lat: place.lat, lng: place.lng } : null,
      countryCode: place?.countryCode ?? null,
      plannedDate: date ? toISODate(date) : null,
      nights: parseNights(nights),
      estimatedCost,
      estimatedCurrency: estimatedCost === null ? null : shownCurrency,
      note: note.trim() || null,
    };
    const done = () => {
      toast.show({ message: s.saved, type: 'success' });
      router.back();
    };
    if (stop) update.mutate({ id: stop.id, input }, { onSuccess: done, onError });
    else add.mutate({ input, position }, { onSuccess: done, onError });
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" leadingLabel={s.close} title={stop ? s.editStop : s.newStop} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-6 pb-10 pt-4"
      >
        <PlacePicker value={place} onChange={setPlace} error={errors.place} />
        {place ? <NearbyButton place={place} /> : null}
        <Input
          label={s.stopTitle}
          placeholder={s.stopTitlePlaceholder}
          value={title}
          onChangeText={setTitle}
          maxLength={120}
        />
        {date ? (
          <View className="gap-2">
            <DateField label={s.date} mode="date" value={date} onChange={setDate} />
            <Button label={s.clearDate} variant="ghost" onPress={() => setDate(null)} />
          </View>
        ) : (
          <Button
            label={s.hasDate}
            icon="calendar-outline"
            variant="secondary"
            onPress={() => setDate(tripStart)}
          />
        )}
        <Input
          label={s.nightsLabel}
          placeholder={s.nightsPlaceholder}
          value={nights}
          onChangeText={setNights}
          keyboardType="number-pad"
          maxLength={3}
          error={errors.nights}
        />
        <View className="flex-row items-end gap-2">
          <View className="flex-1">
            <Input
              label={s.cost}
              placeholder={s.costPlaceholder}
              value={cost}
              onChangeText={setCost}
              keyboardType="decimal-pad"
              error={errors.cost}
            />
          </View>
          <Button
            label={shownCurrency}
            variant="secondary"
            accessibilityHint={s.currencyTitle}
            onPress={() => setSheet('currency')}
          />
        </View>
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
        <Button
          label={s.save}
          size="lg"
          fullWidth
          loading={add.isPending || update.isPending}
          onPress={save}
        />
        {stop ? (
          <Button
            label={s.deleteStop}
            icon="trash-outline"
            variant="ghost"
            fullWidth
            onPress={() => setSheet('delete')}
          />
        ) : null}
      </ScrollView>
      <CurrencySheet
        visible={sheet === 'currency'}
        value={shownCurrency}
        onChange={setCurrency}
        onClose={() => setSheet(null)}
      />
      <ConfirmSheet
        visible={sheet === 'delete'}
        title={s.deleteTitle}
        body={s.deleteBody}
        confirmLabel={s.deleteConfirm}
        cancelLabel={s.keep}
        loading={remove.isPending}
        onConfirm={() => {
          if (!stop) return;
          remove.mutate(stop.id, {
            onSuccess: () => {
              toast.show({ message: s.deleted });
              setSheet(null);
              router.back();
            },
            onError,
          });
        }}
        onClose={() => setSheet(null)}
      />
    </KeyboardAvoidingView>
  );
}
