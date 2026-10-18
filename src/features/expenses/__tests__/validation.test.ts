import { strings } from '@/lib/strings';

import { MAX_AMOUNT, validateExpense } from '../validation';

const e = strings.expenses.errors;
const trip = { start_date: '2026-05-01', end_date: '2026-05-10' };
const valid = { amount: 12.5, note: '', spentAt: new Date(2026, 4, 3, 12) };

describe('validateExpense', () => {
  it('accepts a normal expense', () => {
    expect(validateExpense(valid, trip)).toEqual({});
  });

  it('needs a positive amount that fits the database', () => {
    expect(validateExpense({ ...valid, amount: null }, trip).amount).toBe(e.amountRequired);
    expect(validateExpense({ ...valid, amount: MAX_AMOUNT + 1 }, trip).amount).toBe(e.amountTooBig);
  });

  it('keeps the date inside the trip', () => {
    expect(validateExpense({ ...valid, spentAt: new Date(2026, 3, 30) }, trip).spentAt).toBe(
      e.beforeTrip('May 1, 2026'),
    );
    expect(validateExpense({ ...valid, spentAt: new Date(2026, 4, 11) }, trip).spentAt).toBe(
      e.afterTrip('May 10, 2026'),
    );
    expect(
      validateExpense({ ...valid, spentAt: new Date(2027, 0, 1) }, { ...trip, end_date: null }),
    ).toEqual({});
  });

  it('limits the note length', () => {
    expect(validateExpense({ ...valid, note: 'x'.repeat(501) }, trip).note).toBe(e.noteTooLong);
  });
});
