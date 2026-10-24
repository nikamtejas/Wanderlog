import { reviveExpenseInput, storeExpenseInput, toOptimisticExpense } from '../queued';
import type { ExpenseInput } from '../types';

const input: ExpenseInput = {
  tripId: 'trip',
  stepId: null,
  category: 'food',
  amount: 24.5,
  currency: 'EUR',
  note: '  Dinner at the harbour ',
  spentAt: new Date('2026-05-02T19:30:00.000Z'),
};

describe('queued expense input', () => {
  it('survives being saved as JSON and read back', () => {
    const stored = JSON.parse(JSON.stringify(storeExpenseInput(input))) as ReturnType<
      typeof storeExpenseInput
    >;
    expect(reviveExpenseInput(stored)).toEqual(input);
  });
});

describe('toOptimisticExpense', () => {
  const stored = storeExpenseInput(input);

  it('counts an expense in the home currency right away', () => {
    expect(toOptimisticExpense('id', stored, 'EUR')).toMatchObject({
      amountHome: 24.5,
      fxRate: 1,
      homeCurrency: 'EUR',
      note: 'Dinner at the harbour',
      spentAt: '2026-05-02T19:30:00.000Z',
    });
  });

  it('leaves a foreign-currency expense unconverted until the rate is fetched', () => {
    expect(toOptimisticExpense('id', stored, 'INR')).toMatchObject({
      amount: 24.5,
      currency: 'EUR',
      amountHome: null,
      fxRate: null,
      homeCurrency: 'INR',
    });
  });
});
