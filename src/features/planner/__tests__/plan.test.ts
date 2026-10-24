import {
  budgetStatus,
  costsByCurrency,
  estimateIn,
  moveStop,
  nextPosition,
  sortStops,
  totalNights,
} from '../plan';

const stop = (id: string, plannedDate: string | null, position: number) => ({
  id,
  plannedDate,
  position,
  createdAt: '2026-01-01T00:00:00Z',
});

describe('sortStops', () => {
  it('orders by date, undated last, then by position', () => {
    const sorted = sortStops([
      stop('undated', null, 1),
      stop('b', '2027-07-02', 1),
      stop('a2', '2027-07-01', 2),
      stop('a1', '2027-07-01', 1),
    ]);
    expect(sorted.map((s) => s.id)).toEqual(['a1', 'a2', 'b', 'undated']);
  });
});

describe('nextPosition and moveStop', () => {
  it('puts new stops at the end', () => {
    expect(nextPosition([])).toBe(1);
    expect(nextPosition([{ position: 3 }, { position: 7 }])).toBe(8);
  });

  it('swaps a stop with its neighbour on the same day', () => {
    const sorted = [stop('a', '2027-07-01', 1), stop('b', '2027-07-01', 2)];
    expect(moveStop(sorted, 0, 1)).toEqual([
      { id: 'a', position: 2 },
      { id: 'b', position: 1 },
    ]);
  });

  it('separates stops that share a position', () => {
    const sorted = [stop('a', '2027-07-01', 1), stop('b', '2027-07-01', 1)];
    const changes = moveStop(sorted, 1, -1);
    const positions = Object.fromEntries(changes.map((c) => [c.id, c.position]));
    expect(positions.b).toBeLessThan(positions.a!);
  });

  it('does nothing at the ends or across days', () => {
    const sorted = [stop('a', '2027-07-01', 1), stop('b', '2027-07-02', 1)];
    expect(moveStop(sorted, 0, -1)).toEqual([]);
    expect(moveStop(sorted, 0, 1)).toEqual([]);
  });
});

describe('costs and budget', () => {
  const stops = [
    { estimatedCost: 120.5, estimatedCurrency: 'EUR', nights: 2 },
    { estimatedCost: 80, estimatedCurrency: 'EUR', nights: null },
    { estimatedCost: 10000, estimatedCurrency: 'JPY', nights: 3 },
    { estimatedCost: 50, estimatedCurrency: 'USD', nights: 1 },
    { estimatedCost: null, estimatedCurrency: null, nights: 1 },
  ];

  it('adds up nights and costs per currency', () => {
    expect(totalNights(stops)).toBe(7);
    expect(costsByCurrency(stops)).toEqual({ EUR: 200.5, JPY: 10000, USD: 50 });
  });

  it('converts into one currency and says which rates are missing', () => {
    const estimate = estimateIn(costsByCurrency(stops), 'EUR', { JPY: 0.0062 });
    expect(estimate).toEqual({ total: 262.5, currency: 'EUR', missing: ['USD'] });
  });

  it('compares the estimate with the budget', () => {
    expect(
      budgetStatus({ total: 900, currency: 'EUR', missing: [] }, { amount: 1000, currency: 'EUR' }),
    ).toEqual({
      left: 100,
      over: false,
      share: 0.9,
    });
    expect(
      budgetStatus({ total: 1200, currency: 'EUR', missing: [] }, { amount: 1000, currency: 'EUR' })
        .over,
    ).toBe(true);
  });
});
