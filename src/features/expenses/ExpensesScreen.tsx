import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, IconButton, Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ScreenHeader } from '../trips/components/ScreenHeader';
import { formatDay, toISODate } from '../trips/dates';
import { useExpenseSummaryData, useHomeCurrency, useTripExpenses } from './api';
import { ExpenseRow } from './components/ExpenseRow';
import { formatMoney } from './money';
import { summarize } from './totals';
import type { Expense } from './types';

const t = strings.expenses;

type Row =
  { type: 'day'; key: string; date: string } | { type: 'expense'; key: string; expense: Expense };

/** Newest first, with a header whenever the day changes. */
function toRows(expenses: readonly Expense[]): Row[] {
  const rows: Row[] = [];
  let lastDate: string | null = null;
  for (const expense of expenses) {
    const date = toISODate(new Date(expense.spentAt));
    if (date !== lastDate) {
      rows.push({ type: 'day', key: `day-${date}`, date });
      lastDate = date;
    }
    rows.push({ type: 'expense', key: expense.id, expense });
  }
  return rows;
}

export function ExpensesScreen({ tripId }: { tripId: string }) {
  const expenses = useTripExpenses(tripId);
  const rows = useMemo(() => toRows(expenses.data?.pages.flat() ?? []), [expenses.data]);
  const addExpense = () => router.push({ pathname: '/expenses/new', params: { tripId } });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader
        leading="back"
        leadingLabel={t.back}
        title={t.title}
        trailing={
          <IconButton
            icon="pie-chart-outline"
            variant="plain"
            accessibilityLabel={t.openSummary}
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]/expenses/summary', params: { tripId } })
            }
          />
        }
      />
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.type}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        ListHeaderComponent={<TotalHeader tripId={tripId} />}
        renderItem={({ item }) =>
          item.type === 'day' ? (
            <Text variant="label" tone="muted" className="pb-2 pt-5 uppercase tracking-widest">
              {formatDay(item.date)}
            </Text>
          ) : (
            <View className="pb-3">
              <ExpenseRow
                expense={item.expense}
                onPress={() =>
                  router.push({
                    pathname: '/expenses/[expenseId]',
                    params: { expenseId: item.expense.id },
                  })
                }
              />
            </View>
          )
        }
        onEndReached={() => {
          if (expenses.hasNextPage && !expenses.isFetchingNextPage) void expenses.fetchNextPage();
        }}
        ListEmptyComponent={
          expenses.isPending ? (
            <View className="gap-3 pt-4" accessible accessibilityLabel={strings.ui.loading}>
              <Skeleton height={72} radius={16} />
              <Skeleton height={72} radius={16} />
            </View>
          ) : expenses.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title={t.loadError}
              actionLabel={t.retry}
              onAction={() => void expenses.refetch()}
            />
          ) : (
            <EmptyState icon="wallet-outline" title={t.emptyTitle} message={t.emptyBody} />
          )
        }
        ListFooterComponent={
          expenses.isFetchingNextPage ? <Skeleton height={72} radius={16} /> : null
        }
      />
      <View className="px-6 pb-2 pt-2">
        <Button label={t.add} icon="add" size="lg" fullWidth onPress={addExpense} />
      </View>
    </SafeAreaView>
  );
}

/** Trip total in the home currency, from the same data as the summary. */
function TotalHeader({ tripId }: { tripId: string }) {
  const data = useExpenseSummaryData(tripId);
  const home = useHomeCurrency();
  if (!data.data || !home.data || data.data.expenses.length === 0) return null;
  const { total, unconvertedCount } = summarize(data.data.expenses, [], home.data, 0);

  return (
    <View className="mt-2 gap-1 rounded-xl bg-accent px-5 py-5">
      <Text variant="label" tone="onAccent" className="opacity-80">
        {t.total}
      </Text>
      <Text variant="display" tone="onAccent">
        {formatMoney(total, home.data)}
      </Text>
      {unconvertedCount > 0 ? (
        <Text variant="caption" tone="onAccent" className="opacity-80">
          {t.unconverted(unconvertedCount)}
        </Text>
      ) : null}
    </View>
  );
}
