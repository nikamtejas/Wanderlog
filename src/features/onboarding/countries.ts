import { strings } from '@/lib/strings';

export type CountryCode = keyof typeof strings.countries;

/**
 * Currencies the Frankfurter API can convert. A home currency must be one of
 * these, otherwise expenses could not be converted into it.
 */
export const SUPPORTED_CURRENCIES = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF',
  'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP',
  'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const; // prettier-ignore

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const FALLBACK_CURRENCY: CurrencyCode = 'USD';

/** Local currency per country (ISO 4217), supported for conversion or not. */
export const localCurrencies: Record<CountryCode, string> = {
  AE: 'AED', AR: 'ARS', AT: 'EUR', AU: 'AUD', BE: 'EUR', BR: 'BRL', CA: 'CAD',
  CH: 'CHF', CL: 'CLP', CN: 'CNY', CO: 'COP', CZ: 'CZK', DE: 'EUR', DK: 'DKK',
  EG: 'EGP', ES: 'EUR', FI: 'EUR', FR: 'EUR', GB: 'GBP', GR: 'EUR', HK: 'HKD',
  HR: 'EUR', HU: 'HUF', ID: 'IDR', IE: 'EUR', IL: 'ILS', IN: 'INR', IS: 'ISK',
  IT: 'EUR', JP: 'JPY', KE: 'KES', KR: 'KRW', LK: 'LKR', MA: 'MAD', MX: 'MXN',
  MY: 'MYR', NL: 'EUR', NO: 'NOK', NP: 'NPR', NZ: 'NZD', PE: 'PEN', PH: 'PHP',
  PL: 'PLN', PT: 'EUR', RO: 'RON', SE: 'SEK', SG: 'SGD', TH: 'THB', TR: 'TRY',
  US: 'USD', VN: 'VND', ZA: 'ZAR',
}; // prettier-ignore

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(code);
}

export function isCountryCode(code: string): code is CountryCode {
  return Object.hasOwn(strings.countries, code);
}

/** The country's own currency when we can convert it, otherwise USD. */
export function defaultCurrencyFor(country: CountryCode): CurrencyCode {
  const local = localCurrencies[country];
  return isSupportedCurrency(local) ? local : FALLBACK_CURRENCY;
}

/** "en-IN" → "IN", "de_DE" → "DE", "fr" → null. Used to preselect the home country. */
export function regionFromLocale(locale: string | undefined): CountryCode | null {
  const region = locale?.split(/[-_]/).find((part, index) => index > 0 && /^[A-Z]{2}$/.test(part));
  return region && isCountryCode(region) ? region : null;
}

export function deviceRegion(): CountryCode | null {
  try {
    return regionFromLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return null;
  }
}

export type Country = { code: CountryCode; name: string };

/** Countries sorted by name, filtered by a case- and accent-insensitive search. */
export function searchCountries(query: string): Country[] {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  const needle = normalize(query);
  return (Object.entries(strings.countries) as [CountryCode, string][])
    .map(([code, name]) => ({ code, name }))
    .filter(
      ({ code, name }) =>
        !needle || normalize(name).includes(needle) || code.toLowerCase() === needle,
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}
