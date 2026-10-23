import { convert, decimalsFor, roundMoney } from '../expenses/money';

// Splitting and balances for group expenses. Shares are in the expense's currency and must add
// up to its amount exactly (set_expense_splits checks the same). Balances are per currency;
// toHomeCurrency converts them for display.

export type SplitShare = { userId: string; share: number };

/** One open debt from trip_balances: `debtorId` owes `creditorId` `amount` in `currency`. */
export type Debt = { debtorId: string; creditorId: string; currency: string; amount: number };

/** What one person owes or is owed in one currency. Positive = they get money. */
export type Balance = { userId: string; currency: string; amount: number };

export type SplitError = 'empty' | 'not_positive' | 'too_precise' | 'duplicate' | 'mismatch';

const toMinor = (amount: number, decimals: number) =>
  Math.round(roundMoney(amount, decimals) * 10 ** decimals);
const fromMinor = (minor: number, decimals: number) => roundMoney(minor / 10 ** decimals, decimals);

/** Equal shares; leftover cents go to the first people, so the total always matches. */
export function splitEqually(
  amount: number,
  userIds: readonly string[],
  currency: string,
): SplitShare[] {
  if (userIds.length === 0) return [];
  const decimals = decimalsFor(currency);
  const total = toMinor(amount, decimals);
  const base = Math.floor(total / userIds.length);
  const leftover = total - base * userIds.length;
  return userIds.map((userId, index) => ({
    userId,
    share: fromMinor(base + (index < leftover ? 1 : 0), decimals),
  }));
}

/**
 * Shares from percentages that add up to 100. Rounds by largest remainder, so the shares
 * add up to the amount. null if the percentages don't add up or one isn't positive.
 */
export function splitByPercent(
  amount: number,
  parts: readonly { userId: string; percent: number }[],
  currency: string,
): SplitShare[] | null {
  const percentTotal = parts.reduce((sum, part) => sum + part.percent, 0);
  if (
    parts.length === 0 ||
    parts.some((p) => p.percent <= 0) ||
    Math.abs(percentTotal - 100) > 1e-6
  ) {
    return null;
  }
  const decimals = decimalsFor(currency);
  const total = toMinor(amount, decimals);
  const exact = parts.map((part) => (total * part.percent) / 100);
  const minor = exact.map(Math.floor);
  let leftover = total - minor.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (leftover <= 0) break;
    minor[index] = (minor[index] ?? 0) + 1;
    leftover -= 1;
  }
  return parts.map((part, index) => ({
    userId: part.userId,
    share: fromMinor(minor[index] ?? 0, decimals),
  }));
}

/** Why custom shares can't be saved, or null when they can. */
export function splitError(
  amount: number,
  shares: readonly SplitShare[],
  currency: string,
): SplitError | null {
  if (shares.length === 0) return 'empty';
  if (shares.some((s) => !(s.share > 0))) return 'not_positive';
  const decimals = decimalsFor(currency);
  if (shares.some((s) => roundMoney(s.share, decimals) !== s.share)) return 'too_precise';
  if (new Set(shares.map((s) => s.userId)).size !== shares.length) return 'duplicate';
  const sum = shares.reduce((total, s) => total + toMinor(s.share, decimals), 0);
  return sum === toMinor(amount, decimals) ? null : 'mismatch';
}

function addTo(map: Map<string, Balance>, userId: string, currency: string, amount: number) {
  const key = `${userId}:${currency}`;
  const balance = map.get(key) ?? { userId, currency, amount: 0 };
  balance.amount = roundMoney(balance.amount + amount, 2);
  map.set(key, balance);
}

const nonZeroBiggestFirst = (balances: Iterable<Balance>) =>
  [...balances]
    .filter((b) => b.amount !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.amount) - Math.abs(a.amount) ||
        a.userId.localeCompare(b.userId) ||
        a.currency.localeCompare(b.currency),
    );

/** Each person's net position in the group, per currency. All of them add up to zero. */
export function netBalances(debts: readonly Debt[]): Balance[] {
  const map = new Map<string, Balance>();
  for (const debt of debts) {
    addTo(map, debt.creditorId, debt.currency, debt.amount);
    addTo(map, debt.debtorId, debt.currency, -debt.amount);
  }
  return nonZeroBiggestFirst(map.values());
}

/**
 * Where I stand with each person, per currency: positive = they owe me, negative = I owe them.
 * Debts both ways cancel out, the same way settle_up settles them together.
 */
export function balancesWith(debts: readonly Debt[], myId: string): Balance[] {
  const map = new Map<string, Balance>();
  for (const debt of debts) {
    if (debt.creditorId === myId) addTo(map, debt.debtorId, debt.currency, debt.amount);
    else if (debt.debtorId === myId) addTo(map, debt.creditorId, debt.currency, -debt.amount);
  }
  return nonZeroBiggestFirst(map.values());
}

/**
 * Balances in one currency, per person. `rates[currency]` is how many home units one unit is
 * worth (from getRate). Currencies without a rate are left out and listed in `missing`.
 */
export function toHomeCurrency(
  balances: readonly Balance[],
  homeCurrency: string,
  rates: Readonly<Record<string, number | undefined>>,
): { byUser: { userId: string; amount: number }[]; missing: string[] } {
  const totals = new Map<string, number>();
  const missing = new Set<string>();
  for (const balance of balances) {
    const rate = balance.currency === homeCurrency ? 1 : rates[balance.currency];
    if (!rate) {
      missing.add(balance.currency);
      continue;
    }
    const current = totals.get(balance.userId) ?? 0;
    totals.set(balance.userId, roundMoney(current + convert(balance.amount, rate), 2));
  }
  return {
    byUser: [...totals]
      .map(([userId, amount]) => ({ userId, amount }))
      .filter((entry) => entry.amount !== 0)
      .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.userId.localeCompare(b.userId)),
    missing: [...missing].sort(),
  };
}
