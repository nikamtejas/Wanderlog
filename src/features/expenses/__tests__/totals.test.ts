import { percentOf, summarize, UNKNOWN_COUNTRY, type StepPlace } from '../totals';
import type { Expense } from '../types';

let nextId = 0;
const expense = (overrides: Partial<Expense>): Expense => ({
  id: `e${(nextId += 1)}`,
  tripId: 't1',
  stepId: null,
  category: 'food',
  amount: 10,
  currency: 'EUR',
  amountHome: 10,
  homeCurrency: 'EUR',
  fxRate: 1,
  note: null,
  spentAt: '2026-05-01T12:00:00',
  ...overrides,
});

const steps: StepPlace[] = [
  { id: 's-lisbon', countryCode: 'PT', arrivedAt: '2026-05-01T09:00:00' },
  { id: 's-seville', countryCode: 'ES', arrivedAt: '2026-05-02T18:00:00' },
  { id: 's-faro', countryCode: 'PT', arrivedAt: '2026-05-02T09:00:00' },
];

describe('summarize', () => {
  const expenses = [
    expense({ amountHome: 0.1, category: 'food' }),
    expense({ amountHome: 0.2, category: 'food' }),
    expense({ amountHome: 30, category: 'accommodation', spentAt: '2026-05-02T20:00:00' }),
    expense({
      amountHome: 12.5,
      category: 'transport',
      stepId: 's-seville',
      spentAt: '2026-05-02T19:00:00',
    }),
    expense({ amountHome: 5, category: 'visa', spentAt: '2026-05-04T10:00:00' }),
    expense({ amountHome: null, fxRate: null, currency: 'USD', amount: 99 }),
  ];
  const summary = summarize(expenses, steps, 'EUR', 4);

  it('adds up converted amounts without floating-point drift', () => {
    expect(summary.total).toBe(47.8);
    expect(summary.perDay.find((d) => d.key === '2026-05-01')?.total).toBe(0.3);
  });

  it('leaves unconverted expenses out of every total and counts them', () => {
    expect(summary.unconvertedCount).toBe(1);
    expect(summary.perCategory.reduce((sum, c) => sum + c.count, 0)).toBe(5);
  });

  it('averages over the trip days so far', () => {
    expect(summary.averagePerDay).toBe(11.95);
    expect(summarize(expenses, steps, 'EUR', 0).averagePerDay).toBe(0);
  });

  it('groups per day, earliest first', () => {
    expect(summary.perDay.map((d) => [d.key, d.total, d.count])).toEqual([
      ['2026-05-01', 0.3, 2],
      ['2026-05-02', 42.5, 2],
      ['2026-05-04', 5, 1],
    ]);
  });

  it('groups per category, biggest first', () => {
    expect(summary.perCategory.map((c) => [c.key, c.total])).toEqual([
      ['accommodation', 30],
      ['transport', 12.5],
      ['visa', 5],
      ['food', 0.3],
    ]);
  });

  it("uses the step's country, else the day's first country, else unknown", () => {
    expect(summary.perCountry.map((c) => [c.key, c.total])).toEqual([
      ['PT', 30.3], // day 1 (Lisbon) + day 2 stay (first step that day: Faro)
      ['ES', 12.5], // linked to the Seville step
      [UNKNOWN_COUNTRY, 5], // day 4 has no steps
    ]);
  });

  it('leaves out expenses snapshotted in a different home currency', () => {
    const changed = summarize([expense({ homeCurrency: 'INR', amountHome: 900 })], steps, 'EUR', 1);
    expect(changed.total).toBe(0);
    expect(changed.unconvertedCount).toBe(1);
  });
});

describe('percentOf', () => {
  it('rounds to whole percent and handles a zero total', () => {
    expect(percentOf(30, 47.8)).toBe(63);
    expect(percentOf(5, 0)).toBe(0);
  });
});
