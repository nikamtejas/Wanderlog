import {
  balancesWith,
  netBalances,
  splitByPercent,
  splitEqually,
  splitError,
  toHomeCurrency,
  type Debt,
} from '../splits';

const sum = (shares: { share: number }[]) =>
  Math.round(shares.reduce((total, s) => total + s.share * 100, 0)) / 100;

describe('splitEqually', () => {
  it('gives leftover cents to the first people so the total matches', () => {
    const shares = splitEqually(100, ['a', 'b', 'c'], 'EUR');
    expect(shares).toEqual([
      { userId: 'a', share: 33.34 },
      { userId: 'b', share: 33.33 },
      { userId: 'c', share: 33.33 },
    ]);
    expect(sum(shares)).toBe(100);
  });

  it('keeps whole units for zero-decimal currencies', () => {
    expect(splitEqually(1000, ['a', 'b', 'c'], 'JPY').map((s) => s.share)).toEqual([334, 333, 333]);
  });

  it('returns nothing for nobody', () => {
    expect(splitEqually(10, [], 'EUR')).toEqual([]);
  });
});

describe('splitByPercent', () => {
  it('rounds by largest remainder and always adds up', () => {
    const shares = splitByPercent(
      99.99,
      [
        { userId: 'a', percent: 50 },
        { userId: 'b', percent: 30 },
        { userId: 'c', percent: 20 },
      ],
      'EUR',
    );
    expect(shares).toEqual([
      { userId: 'a', share: 49.99 },
      { userId: 'b', share: 30 },
      { userId: 'c', share: 20 },
    ]);
    expect(sum(shares ?? [])).toBe(99.99);
  });

  it('handles thirds', () => {
    const third = 100 / 3;
    const shares = splitByPercent(
      10,
      ['a', 'b', 'c'].map((userId) => ({ userId, percent: third })),
      'EUR',
    );
    expect(sum(shares ?? [])).toBe(10);
  });

  it('refuses percentages that do not add up to 100 or are not positive', () => {
    expect(splitByPercent(10, [{ userId: 'a', percent: 90 }], 'EUR')).toBeNull();
    expect(
      splitByPercent(
        10,
        [
          { userId: 'a', percent: 110 },
          { userId: 'b', percent: -10 },
        ],
        'EUR',
      ),
    ).toBeNull();
    expect(splitByPercent(10, [], 'EUR')).toBeNull();
  });
});

describe('splitError', () => {
  it('accepts custom shares that add up', () => {
    expect(
      splitError(
        30,
        [
          { userId: 'a', share: 10.5 },
          { userId: 'b', share: 19.5 },
        ],
        'EUR',
      ),
    ).toBeNull();
  });

  it('explains what is wrong, like the database would', () => {
    expect(splitError(30, [], 'EUR')).toBe('empty');
    expect(splitError(30, [{ userId: 'a', share: 0 }], 'EUR')).toBe('not_positive');
    expect(splitError(30, [{ userId: 'a', share: 29.999 }], 'EUR')).toBe('too_precise');
    expect(splitError(300, [{ userId: 'a', share: 299.5 }], 'JPY')).toBe('too_precise');
    expect(
      splitError(
        30,
        [
          { userId: 'a', share: 15 },
          { userId: 'a', share: 15 },
        ],
        'EUR',
      ),
    ).toBe('duplicate');
    expect(splitError(30, [{ userId: 'a', share: 29 }], 'EUR')).toBe('mismatch');
  });
});

// Ana paid dinner (Ben and Cy owe her), Ben paid a taxi (Ana owes him), Cy paid in JPY.
const debts: Debt[] = [
  { debtorId: 'ben', creditorId: 'ana', currency: 'EUR', amount: 30 },
  { debtorId: 'cy', creditorId: 'ana', currency: 'EUR', amount: 30 },
  { debtorId: 'ana', creditorId: 'ben', currency: 'EUR', amount: 20 },
  { debtorId: 'ana', creditorId: 'cy', currency: 'JPY', amount: 1000 },
];

describe('netBalances', () => {
  it('nets each person per currency, and everything adds up to zero', () => {
    const balances = netBalances(debts);
    expect(balances).toEqual([
      { userId: 'ana', currency: 'JPY', amount: -1000 },
      { userId: 'cy', currency: 'JPY', amount: 1000 },
      { userId: 'ana', currency: 'EUR', amount: 40 },
      { userId: 'cy', currency: 'EUR', amount: -30 },
      { userId: 'ben', currency: 'EUR', amount: -10 },
    ]);
    for (const currency of ['EUR', 'JPY']) {
      const total = balances
        .filter((b) => b.currency === currency)
        .reduce((s, b) => s + b.amount, 0);
      expect(total).toBe(0);
    }
  });

  it('is empty when everything is settled', () => {
    expect(netBalances([])).toEqual([]);
  });
});

describe('balancesWith', () => {
  it('cancels debts both ways between two people, like settle up', () => {
    expect(balancesWith(debts, 'ana')).toEqual([
      { userId: 'cy', currency: 'JPY', amount: -1000 },
      { userId: 'cy', currency: 'EUR', amount: 30 },
      { userId: 'ben', currency: 'EUR', amount: 10 },
    ]);
    expect(balancesWith(debts, 'ben')).toEqual([{ userId: 'ana', currency: 'EUR', amount: -10 }]);
  });

  it('drops people you are even with', () => {
    const even: Debt[] = [
      { debtorId: 'ben', creditorId: 'ana', currency: 'EUR', amount: 20 },
      { debtorId: 'ana', creditorId: 'ben', currency: 'EUR', amount: 20 },
    ];
    expect(balancesWith(even, 'ana')).toEqual([]);
  });
});

describe('toHomeCurrency', () => {
  it('converts each currency and adds them up per person', () => {
    const result = toHomeCurrency(balancesWith(debts, 'ana'), 'EUR', { JPY: 0.0062 });
    expect(result).toEqual({
      byUser: [
        { userId: 'cy', amount: 23.8 },
        { userId: 'ben', amount: 10 },
      ],
      missing: [],
    });
  });

  it('leaves out currencies without a rate and lists them', () => {
    const result = toHomeCurrency(balancesWith(debts, 'ana'), 'INR', { EUR: 90 });
    expect(result.byUser).toEqual([
      { userId: 'cy', amount: 2700 },
      { userId: 'ben', amount: 900 },
    ]);
    expect(result.missing).toEqual(['JPY']);
  });
});
