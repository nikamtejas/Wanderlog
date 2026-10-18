import { useMemo, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { buildDiaryDays } from '../diary/days';
import { isCountryCode } from '../onboarding/countries';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrip } from '../trips/api';
import { dayNumber, formatDay, toISODate } from '../trips/dates';
import { useConvertPending, useExpenseSummaryData, useHomeCurrency } from './api';
import { categoryInfo } from './categories';
import { BarList, type BarItem } from './components/BarList';
import { formatMoney } from './money';
import { summarize, UNKNOWN_COUNTRY } from './totals';

const t = strings.expenses;

const countryName = (code: string) =>
  code === UNKNOWN_COUNTRY
    ? t.unknownCountry
    : isCountryCode(code)
      ? strings.countries[code]
      : code;

export function ExpenseSummaryScreen({ tripId }: { tripId: string }) {
  const trip = useTrip(tripId);
  const data = useExpenseSummaryData(tripId);
  const home = useHomeCurrency();
  const convertPending = useConvertPending();
  const toast = useToast();

  const summary = useMemo(() => {
    if (!trip.data || !data.data || !home.data) return null;
    const tripDays = buildDiaryDays(
      trip.data.start_date,
      trip.data.end_date,
      toISODate(new Date()),
    ).length;
    return summarize(data.data.expenses, data.data.steps, home.data, tripDays);
  }, [trip.data, data.data, home.data]);

  const tripStart = trip.data?.start_date ?? '';
  const loading = trip.isLoading || data.isLoading || home.isLoading;
  const failed = trip.isError || data.isError || home.isError;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader leading="back" leadingLabel={t.back} title={t.summary} />
      {loading ? (
        <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={120} radius={24} />
          <Skeleton height={180} radius={16} />
        </View>
      ) : failed || !summary || !trip.data ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={t.loadError}
          actionLabel={t.retry}
          onAction={() => {
            void trip.refetch();
            void data.refetch();
            void home.refetch();
          }}
        />
      ) : data.data?.expenses.length === 0 ? (
        <EmptyState icon="pie-chart-outline" title={t.emptyTitle} message={t.emptyBody} />
      ) : (
        <ScrollView contentContainerClassName="gap-6 px-6 pb-12 pt-2">
          <View className="gap-1 rounded-xl bg-accent px-5 py-6">
            <Text variant="label" tone="onAccent" className="opacity-80">
              {t.total}
            </Text>
            <Text variant="display" tone="onAccent">
              {formatMoney(summary.total, summary.homeCurrency)}
            </Text>
            <Text variant="label" tone="onAccent" className="mt-2 opacity-90">
              {t.averagePerDay}: {formatMoney(summary.averagePerDay, summary.homeCurrency)}
            </Text>
          </View>

          {summary.unconvertedCount > 0 ? (
            <Card>
              <View className="gap-3">
                <Text tone="muted">{t.unconverted(summary.unconvertedCount)}</Text>
                <Button
                  label={t.convertNow}
                  icon="swap-horizontal"
                  variant="secondary"
                  loading={convertPending.isPending}
                  onPress={async () => {
                    const fixed = await convertPending
                      .mutateAsync({ tripId, expenses: data.data?.expenses ?? [] })
                      .catch(() => 0);
                    if (fixed === 0) toast.show({ message: t.convertFailed, type: 'error' });
                  }}
                />
              </View>
            </Card>
          ) : null}

          <Section title={t.perCategory}>
            <BarList
              total={summary.total}
              currency={summary.homeCurrency}
              items={summary.perCategory.map(({ key, total }): BarItem => {
                const info = categoryInfo(key);
                return { key, label: info.label, icon: info.icon, total };
              })}
            />
          </Section>

          <Section title={t.perDay}>
            <BarList
              total={summary.total}
              currency={summary.homeCurrency}
              items={summary.perDay.map(({ key, total }) => ({
                key,
                total,
                label: `${t.dayLabel(dayNumber(tripStart, key))} · ${formatDay(key)}`,
              }))}
            />
          </Section>

          <Section title={t.perCountry}>
            <BarList
              total={summary.total}
              currency={summary.homeCurrency}
              items={summary.perCountry.map(({ key, total }) => ({
                key,
                total,
                label: countryName(key),
              }))}
            />
          </Section>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <View className="gap-4">
        <Text variant="heading">{title}</Text>
        {children}
      </View>
    </Card>
  );
}
