import { View } from 'react-native';

import { Icon, Text, useTheme, type IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

import { formatMoney } from '../money';
import { percentOf } from '../totals';

export type BarItem = { key: string; label: string; total: number; icon?: IconName };

type BarListProps = {
  items: readonly BarItem[];
  total: number;
  currency: string;
};

/**
 * A simple horizontal bar chart: label, amount and share of the total.
 * Bars are scaled to the largest item so small trips still read well.
 */
export function BarList({ items, total, currency }: BarListProps) {
  const { colors } = useTheme();
  const largest = Math.max(...items.map((item) => item.total), 0);

  return (
    <View className="gap-4">
      {items.map((item) => {
        const percent = percentOf(item.total, total);
        const width = largest > 0 ? Math.max((item.total / largest) * 100, 2) : 0;
        const amount = formatMoney(item.total, currency);
        return (
          <View
            key={item.key}
            className="gap-1.5"
            accessible
            accessibilityLabel={`${item.label}: ${amount}, ${strings.expenses.percent(percent)}`}
          >
            <View className="flex-row items-center gap-2">
              {item.icon ? <Icon name={item.icon} size={18} color={colors.accent} /> : null}
              <Text variant="label" className="flex-1" numberOfLines={1}>
                {item.label}
              </Text>
              <Text variant="label">{amount}</Text>
              <Text variant="caption" tone="muted" className="w-10 text-right">
                {strings.expenses.percent(percent)}
              </Text>
            </View>
            <View className="h-2.5 overflow-hidden rounded-full bg-surface-muted">
              <View className="h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
