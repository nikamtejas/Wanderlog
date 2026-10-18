import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  EmptyState,
  fonts,
  Input,
  PressableScale,
  Sheet,
  Skeleton,
  Text,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useDaySteps } from '../diary/api';
import { SUPPORTED_CURRENCIES } from '../onboarding/countries';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { DateField } from '../trips/components/DateField';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrip, useTrips } from '../trips/api';
import { parseISODate, toISODate, withDate, withTime } from '../trips/dates';
import { dbErrorMessage } from '../trips/errors';
import type { Trip } from '../trips/types';
import {
  useDeleteExpense,
  useExpense,
  useHomeCurrency,
  useSaveExpense,
  useTripExpenses,
} from './api';
import { categories } from './categories';
import { PlaceSheetContent } from './components/PlaceSheet';
import { getRate } from './fx';
import { convert, formatMoney, parseAmount } from './money';
import type { Expense, ExpenseCategory } from './types';
import { hasErrors, validateExpense, type ExpenseErrors } from './validation';

const t = strings.expenses;

/** The trips mapping of check errors talks about trip dates; expenses get a neutral message. */
const errorMessage = (error: Error & { code?: string }) =>
  error.code === '23514' ? strings.common.somethingWentWrong : dbErrorMessage(error);

type ExpenseFormScreenProps = { tripId?: string; expenseId?: string; stepId?: string };

/** New expense (optionally for a trip or step) or edit an existing one. */
export function ExpenseFormScreen({
  tripId: tripParam,
  expenseId,
  stepId,
}: ExpenseFormScreenProps) {
  const existing = useExpense(expenseId);
  const trips = useTrips();
  // Without a trip (from the + menu) the expense goes to the most recent trip.
  const tripId =
    tripParam ?? existing.data?.tripId ?? (expenseId ? undefined : trips.data?.pages[0]?.[0]?.id);
  const trip = useTrip(tripId ?? '');

  const loading =
    (expenseId && existing.isLoading) || (!tripId && trips.isLoading) || (tripId && trip.isLoading);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {loading ? (
        <>
          <ScreenHeader leading="close" leadingLabel={t.close} />
          <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={64} radius={16} />
            <Skeleton height={120} radius={16} />
          </View>
        </>
      ) : !tripId ? (
        <>
          <ScreenHeader leading="close" leadingLabel={t.close} title={t.newTitle} />
          <EmptyState
            icon="wallet-outline"
            title={t.noTripTitle}
            message={t.noTripBody}
            actionLabel={t.startTrip}
            onAction={() => router.replace('/trips/new')}
          />
        </>
      ) : !trip.data || (expenseId && !existing.data) ? (
        <>
          <ScreenHeader leading="close" leadingLabel={t.close} />
          <EmptyState
            icon="alert-circle-outline"
            title={trip.isError || existing.isError ? t.loadError : t.tripNotFound}
          />
        </>
      ) : (
        <ExpenseForm
          trip={trip.data}
          expense={existing.data ?? undefined}
          initialStepId={stepId}
          // From the + menu there is no list behind the form, so show the trip's expenses.
          openListAfterSave={!tripParam && !expenseId}
        />
      )}
    </SafeAreaView>
  );
}

/** A sensible default time: now during the trip, otherwise midday on its first day. */
function defaultSpentAt(trip: Trip): Date {
  const now = new Date();
  const today = toISODate(now);
  const during = today >= trip.start_date && (!trip.end_date || today <= trip.end_date);
  return during ? now : withTime(parseISODate(trip.start_date), new Date(2000, 0, 1, 12));
}

type ExpenseFormProps = {
  trip: Trip;
  expense?: Expense;
  initialStepId?: string;
  openListAfterSave: boolean;
};

function ExpenseForm({ trip, expense, initialStepId, openListAfterSave }: ExpenseFormProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const homeCurrency = useHomeCurrency();
  const recent = useTripExpenses(trip.id);
  const save = useSaveExpense();
  const remove = useDeleteExpense();

  const [amountText, setAmountText] = useState(expense ? String(expense.amount) : '');
  // null = not chosen yet: the trip's last-used currency, else the home currency.
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(expense?.currency ?? null);
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'food');
  const [spentAt, setSpentAt] = useState(() =>
    expense ? new Date(expense.spentAt) : defaultSpentAt(trip),
  );
  const [stepId, setStepId] = useState<string | null>(expense?.stepId ?? initialStepId ?? null);
  const [note, setNote] = useState(expense?.note ?? '');
  const [errors, setErrors] = useState<ExpenseErrors>({});
  const [sheet, setSheet] = useState<'currency' | 'place' | 'delete' | null>(null);

  const currency =
    chosenCurrency ?? recent.data?.pages[0]?.[0]?.currency ?? homeCurrency.data ?? 'EUR';
  const amount = parseAmount(amountText);
  const date = toISODate(spentAt);
  const daySteps = useDaySteps(trip.id, date);
  const linkedStep = daySteps.data?.find((step) => step.id === stepId);

  // Live preview of the converted amount (same cached rate the save will use).
  const home = homeCurrency.data;
  const rate = useQuery({
    queryKey: ['fx', currency, home, date],
    queryFn: () => getRate(currency, home ?? currency, date, toISODate(new Date())),
    enabled: !!home && home !== currency,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const preview =
    amount && home && home !== currency && rate.data
      ? t.inHome(formatMoney(convert(amount, rate.data), home))
      : null;

  const changeDate = (next: Date) => {
    // A linked place belongs to one day; moving the expense to another day unlinks it.
    if (toISODate(next) !== date) setStepId(null);
    setSpentAt(next);
  };

  const submit = async () => {
    const nextErrors = validateExpense({ amount, note, spentAt }, trip);
    setErrors(nextErrors);
    if (hasErrors(nextErrors) || amount === null) return;
    try {
      const { converted } = await save.mutateAsync({
        id: expense?.id,
        input: { tripId: trip.id, stepId, category, amount, currency, note, spentAt },
      });
      toast.show(
        converted
          ? { message: t.saved, type: 'success' }
          : { message: t.savedOffline, duration: 5000 },
      );
      if (openListAfterSave) {
        router.replace({ pathname: '/trips/[tripId]/expenses', params: { tripId: trip.id } });
      } else {
        router.back();
      }
    } catch (error) {
      toast.show({ message: errorMessage(error as Error), type: 'error' });
    }
  };

  const confirmDelete = async () => {
    if (!expense) return;
    try {
      await remove.mutateAsync({ id: expense.id, tripId: trip.id });
      setSheet(null);
      toast.show({ message: t.deleted });
      router.back();
    } catch (error) {
      toast.show({ message: errorMessage(error as Error), type: 'error' });
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        leading="close"
        leadingLabel={t.close}
        title={expense ? t.editTitle : t.newTitle}
      />
      <ScrollView
        contentContainerClassName="gap-6 px-6 pb-10 pt-2"
        keyboardShouldPersistTaps="handled"
      >
        {/* Amount: the hero of the form. */}
        <View className="gap-2">
          <Text variant="label">{t.amount}</Text>
          <View
            className={`flex-row items-center gap-3 rounded-lg border-[1.5px] bg-surface px-4 py-2 ${
              errors.amount ? 'border-danger' : 'border-line'
            }`}
          >
            <PressableScale
              onPress={() => setSheet('currency')}
              accessibilityLabel={t.changeCurrency(currency)}
              className="min-h-11 justify-center rounded-full bg-accent-soft px-4"
            >
              <Text variant="bodyStrong" tone="accent">
                {currency}
              </Text>
            </PressableScale>
            <TextInput
              value={amountText}
              onChangeText={setAmountText}
              placeholder={t.amountPlaceholder}
              placeholderTextColor={colors.inkMuted}
              selectionColor={colors.accent}
              keyboardType="decimal-pad"
              accessibilityLabel={t.amount}
              autoFocus={!expense}
              maxFontSizeMultiplier={1.4}
              className="min-h-14 flex-1 text-ink"
              style={{ fontFamily: fonts.serif, fontSize: 32 }}
            />
          </View>
          {errors.amount ? (
            <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {errors.amount}
            </Text>
          ) : preview ? (
            <Text variant="caption" tone="muted">
              {preview}
            </Text>
          ) : null}
        </View>

        <View className="gap-2">
          <Text variant="label">{t.category}</Text>
          <View className="flex-row flex-wrap gap-2">
            {categories.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                icon={option.icon}
                selected={option.value === category}
                onPress={() => setCategory(option.value)}
              />
            ))}
          </View>
        </View>

        <View className="gap-4">
          <DateField
            label={t.date}
            mode="date"
            value={spentAt}
            onChange={(value) => changeDate(withDate(spentAt, value))}
            minimumDate={parseISODate(trip.start_date)}
            maximumDate={trip.end_date ? parseISODate(trip.end_date) : undefined}
            error={errors.spentAt}
          />
          <DateField
            label={t.time}
            mode="time"
            value={spentAt}
            onChange={(value) => setSpentAt(withTime(spentAt, value))}
          />
        </View>

        <View className="gap-2">
          <Text variant="label">{t.place}</Text>
          <Chip
            label={linkedStep ? (linkedStep.title ?? linkedStep.placeName ?? t.place) : t.noPlace}
            icon={linkedStep ? 'location' : 'add-circle-outline'}
            selected={!!linkedStep}
            onPress={() => setSheet('place')}
          />
        </View>

        <Input
          label={t.note}
          placeholder={t.notePlaceholder}
          value={note}
          onChangeText={setNote}
          error={errors.note}
          maxLength={500}
          returnKeyType="done"
        />

        <View className="gap-2">
          <Button
            label={save.isPending ? t.saving : t.save}
            size="lg"
            fullWidth
            loading={save.isPending}
            onPress={submit}
          />
          {expense ? (
            <Button
              label={t.delete}
              icon="trash-outline"
              variant="ghost"
              fullWidth
              onPress={() => setSheet('delete')}
            />
          ) : null}
        </View>
      </ScrollView>

      <Sheet
        visible={sheet === 'currency'}
        onClose={() => setSheet(null)}
        title={t.currencySheetTitle}
      >
        <View className="flex-row flex-wrap gap-2 pb-2">
          {SUPPORTED_CURRENCIES.map((code) => (
            <Chip
              key={code}
              label={code}
              selected={code === currency}
              onPress={() => {
                setChosenCurrency(code);
                setSheet(null);
              }}
            />
          ))}
        </View>
      </Sheet>
      <Sheet visible={sheet === 'place'} onClose={() => setSheet(null)} title={t.placeSheetTitle}>
        <PlaceSheetContent
          tripId={trip.id}
          date={date}
          selectedId={stepId}
          onSelect={(step) => {
            setStepId(step?.id ?? null);
            setSheet(null);
          }}
        />
      </Sheet>
      <ConfirmSheet
        visible={sheet === 'delete'}
        title={t.deleteTitle}
        body={t.deleteBody}
        confirmLabel={t.deleteConfirm}
        cancelLabel={t.cancel}
        loading={remove.isPending}
        onConfirm={confirmDelete}
        onClose={() => setSheet(null)}
      />
    </KeyboardAvoidingView>
  );
}
