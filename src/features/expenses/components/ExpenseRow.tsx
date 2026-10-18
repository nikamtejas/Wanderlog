import { View } from 'react-native';

import { Card, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { formatTime } from '../../trips/dates';
import { categoryInfo } from '../categories';
import { formatMoney } from '../money';
import type { Expense } from '../types';

const t = strings.expenses;

export function ExpenseRow({ expense, onPress }: { expense: Expense; onPress: () => void }) {
  const { colors } = useTheme();
  const category = categoryInfo(expense.category);
  const amount = formatMoney(expense.amount, expense.currency);
  const converted =
    expense.amountHome === null
      ? t.notConverted
      : expense.currency === expense.homeCurrency
        ? null
        : t.inHome(formatMoney(expense.amountHome, expense.homeCurrency));
  const time = formatTime(new Date(expense.spentAt));

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={[category.label, amount, converted, expense.note, time]
        .filter(Boolean)
        .join('. ')}
    >
      <View className="flex-row items-center gap-4">
        <View className="h-11 w-11 items-center justify-center rounded-full bg-accent-soft">
          <Icon name={category.icon} color={colors.accent} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="bodyStrong" numberOfLines={1}>
            {expense.note ?? category.label}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {expense.note ? `${category.label} · ${time}` : time}
          </Text>
        </View>
        <View className="items-end gap-0.5">
          <Text variant="bodyStrong">{amount}</Text>
          {converted ? (
            <Text variant="caption" tone={expense.amountHome === null ? 'danger' : 'muted'}>
              {converted}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
