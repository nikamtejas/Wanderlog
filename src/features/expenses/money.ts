/** Currencies whose everyday amounts have no decimals. */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'ISK', 'IDR', 'HUF']);

export function decimalsFor(currency: string): number {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

/**
 * Rounds to `decimals` places, halves away from zero. Works in whole units of the last
 * place so 1.005 becomes 1.01 (plain Math.round(x * 100) / 100 gives 1).
 */
export function roundMoney(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  const scaled = Math.abs(value) * factor;
  // toPrecision removes binary noise like 100.49999999999999 before rounding.
  const rounded = Math.round(Number(scaled.toPrecision(15)));
  return (Math.sign(value) * rounded) / factor;
}

/** Amount in the home currency, rounded to cents as the database stores it. */
export function convert(amount: number, rate: number): number {
  return roundMoney(amount * rate, 2);
}

/**
 * Reads what people type: "12.50", "12,50", "1 234,5", "1,234.56", "€ 8".
 * Returns null for anything that isn't a positive amount.
 */
export function parseAmount(input: string): number | null {
  const text = input.replace(/[^\d.,]/g, '');
  if (!/\d/.test(text)) return null;

  const decimalIndex = decimalSeparatorIndex(text);
  const whole = text.slice(0, decimalIndex < 0 ? undefined : decimalIndex).replace(/[.,]/g, '');
  const fraction = decimalIndex < 0 ? '' : text.slice(decimalIndex + 1);
  const value = Number(fraction ? `${whole || '0'}.${fraction}` : whole);
  if (!Number.isFinite(value) || value <= 0) return null;
  return roundMoney(value, 2);
}

/**
 * Index of the decimal separator, or -1 if there is none:
 * - both "," and "." present → whichever comes last ("1,234.56", "1.234,56")
 * - one kind used several times → thousands only ("1,234,567")
 * - used once with exactly three digits after → thousands ("1,234", "12.500")
 * - otherwise it's the decimal separator ("12,5", "8.99")
 */
function decimalSeparatorIndex(text: string): number {
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) return Math.max(lastComma, lastDot);
  const index = Math.max(lastComma, lastDot);
  if (index < 0) return -1;
  const separator = text[index] as string;
  const usedOnce = text.indexOf(separator) === index;
  const digitsAfter = text.length - index - 1;
  return usedOnce && digitsAfter !== 3 && digitsAfter > 0 ? index : -1;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** "€12.50", "¥1,200", "₹3,410.00" */
export function formatMoney(amount: number, currency: string): string {
  const key = currency;
  let formatter = formatters.get(key);
  if (!formatter) {
    const decimals = decimalsFor(currency);
    formatter = new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatters.set(key, formatter);
  }
  return formatter.format(amount);
}
