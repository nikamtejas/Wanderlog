import type { IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { ExpenseCategory } from './types';

const c = strings.expenses.categories;

const other = {
  value: 'other',
  label: c.other,
  icon: 'ellipsis-horizontal-circle-outline',
} as const;

/** Form and chart order; "accommodation" is shown as "Stay". */
export const categories: readonly { value: ExpenseCategory; label: string; icon: IconName }[] = [
  { value: 'transport', label: c.transport, icon: 'train-outline' },
  { value: 'accommodation', label: c.accommodation, icon: 'bed-outline' },
  { value: 'food', label: c.food, icon: 'restaurant-outline' },
  { value: 'activities', label: c.activities, icon: 'ticket-outline' },
  { value: 'visa', label: c.visa, icon: 'document-text-outline' },
  { value: 'shopping', label: c.shopping, icon: 'bag-handle-outline' },
  other,
];

export function categoryInfo(value: ExpenseCategory) {
  return categories.find((category) => category.value === value) ?? other;
}
