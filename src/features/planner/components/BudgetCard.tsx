import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Sheet, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useHomeCurrency } from '../../expenses/api';
import { formatMoney } from '../../expenses/money';
import { usePlanRates, useSetTripBudget, useTripBudget } from '../api';
import { budgetStatus, costsByCurrency, estimateIn } from '../plan';
import type { PlannedStop } from '../types';
import { parseCost } from '../validation';
import { CurrencySheet } from './CurrencySheet';

const s = strings.planner;

/** The plan's estimated cost (in the budget's currency, else my home currency) and the budget. */
export function BudgetCard({
  tripId,
  stops,
  canManage,
}: {
  tripId: string;
  stops: PlannedStop[];
  canManage: boolean;
}) {
  const budget = useTripBudget(tripId);
  const home = useHomeCurrency();
  const currency = budget.data?.currency ?? home.data ?? 'EUR';
  const costs = costsByCurrency(stops);
  const rates = usePlanRates(Object.keys(costs), currency);
  const estimate = estimateIn(costs, currency, rates.data ?? {});
  const hasCosts = Object.keys(costs).length > 0;
  const status = budget.data ? budgetStatus(estimate, budget.data) : null;
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <View className="gap-3">
        <View className="flex-row items-start justify-between gap-4">
          <View className="flex-1 gap-0.5">
            <Text variant="label" tone="muted">
              {s.estimate}
            </Text>
            <Text variant="title">{formatMoney(estimate.total, currency)}</Text>
          </View>
          {budget.data ? (
            <View className="items-end gap-0.5">
              <Text variant="label" tone="muted">
                {s.budget}
              </Text>
              <Text variant="heading">{formatMoney(budget.data.amount, budget.data.currency)}</Text>
            </View>
          ) : null}
        </View>

        {status ? (
          <View className="gap-1.5">
            <View
              className="h-2 overflow-hidden rounded-full bg-surface-muted"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View
                className={`h-2 rounded-full ${status.over ? 'bg-danger' : 'bg-accent'}`}
                style={{ width: `${Math.min(status.share, 1) * 100}%` }}
              />
            </View>
            <Text variant="caption" tone={status.over ? 'danger' : 'muted'}>
              {status.over
                ? s.budgetOver(formatMoney(-status.left, currency))
                : s.budgetLeft(formatMoney(status.left, currency))}
            </Text>
          </View>
        ) : null}

        {!hasCosts ? (
          <Text variant="caption" tone="muted">
            {s.noEstimate}
          </Text>
        ) : estimate.missing.length > 0 && !rates.isPending ? (
          <Text variant="caption" tone="muted">
            {s.missingRates(estimate.missing.join(', '))}
          </Text>
        ) : null}

        {canManage ? (
          <Button
            label={budget.data ? s.editBudget : s.setBudget}
            icon="wallet-outline"
            variant="secondary"
            onPress={() => setEditing(true)}
          />
        ) : null}
      </View>
      {editing ? (
        <BudgetSheet
          tripId={tripId}
          initial={budget.data ?? { amount: 0, currency }}
          hasBudget={!!budget.data}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </Card>
  );
}

function BudgetSheet({
  tripId,
  initial,
  hasBudget,
  onClose,
}: {
  tripId: string;
  initial: { amount: number; currency: string };
  hasBudget: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const save = useSetTripBudget(tripId);
  const [text, setText] = useState(hasBudget ? String(initial.amount) : '');
  const [currency, setCurrency] = useState(initial.currency);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const submit = () => {
    const amount = parseCost(text);
    if (amount === null || Number.isNaN(amount)) {
      setError(s.budgetInvalid);
      return;
    }
    save.mutate(
      { amount, currency },
      {
        onSuccess: () => {
          toast.show({ message: s.budgetSaved, type: 'success' });
          onClose();
        },
        onError: () => toast.show({ message: s.errors.failed, type: 'error' }),
      },
    );
  };

  return (
    <>
      <Sheet visible={!choosing} onClose={onClose} title={s.budget}>
        <View className="gap-4">
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Input
                label={s.budgetAmount}
                value={text}
                onChangeText={setText}
                keyboardType="decimal-pad"
                error={error}
                autoFocus
              />
            </View>
            <Button
              label={currency}
              variant="secondary"
              accessibilityHint={s.currencyTitle}
              onPress={() => setChoosing(true)}
            />
          </View>
          <Button label={s.save} fullWidth loading={save.isPending} onPress={submit} />
          {hasBudget ? (
            <Button
              label={s.removeBudget}
              variant="ghost"
              fullWidth
              onPress={() => save.mutate(null, { onSuccess: onClose })}
            />
          ) : null}
        </View>
      </Sheet>
      <CurrencySheet
        visible={choosing}
        value={currency}
        onChange={setCurrency}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}
