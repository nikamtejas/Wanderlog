import { strings } from '@/lib/strings';

import {
  defaultCurrencyFor,
  isSupportedCurrency,
  localCurrencies,
  regionFromLocale,
  searchCountries,
  SUPPORTED_CURRENCIES,
} from '../countries';

describe('country data', () => {
  it('has a local currency for every country name and vice versa', () => {
    expect(Object.keys(localCurrencies).sort()).toEqual(Object.keys(strings.countries).sort());
  });

  it('uses ISO 4217 style codes', () => {
    for (const code of [...Object.values(localCurrencies), ...SUPPORTED_CURRENCIES]) {
      expect(code).toMatch(/^[A-Z]{3}$/);
    }
  });
});

describe('defaultCurrencyFor', () => {
  it("uses the country's own currency when it can be converted", () => {
    expect(defaultCurrencyFor('IN')).toBe('INR');
    expect(defaultCurrencyFor('DE')).toBe('EUR');
    expect(defaultCurrencyFor('GB')).toBe('GBP');
  });

  it('falls back to USD when Frankfurter cannot convert the local currency', () => {
    expect(isSupportedCurrency(localCurrencies.VN)).toBe(false);
    expect(defaultCurrencyFor('VN')).toBe('USD');
    expect(defaultCurrencyFor('AE')).toBe('USD');
  });
});

describe('regionFromLocale', () => {
  it('reads the region from common locale formats', () => {
    expect(regionFromLocale('en-IN')).toBe('IN');
    expect(regionFromLocale('de_DE')).toBe('DE');
    expect(regionFromLocale('zh-Hans-CN')).toBe('CN');
  });

  it('returns null without a known region', () => {
    expect(regionFromLocale('fr')).toBeNull();
    expect(regionFromLocale('en-XX')).toBeNull();
    expect(regionFromLocale(undefined)).toBeNull();
  });
});

describe('searchCountries', () => {
  it('returns every country sorted by name for an empty query', () => {
    const all = searchCountries('');
    expect(all).toHaveLength(Object.keys(strings.countries).length);
    expect(all.map((c) => c.name)).toEqual(
      [...all.map((c) => c.name)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('matches case- and accent-insensitively, and by code', () => {
    expect(searchCountries('TURK').map((c) => c.code)).toContain('TR');
    expect(searchCountries('turkiye').map((c) => c.code)).toEqual(['TR']);
    expect(searchCountries('in').map((c) => c.code)).toContain('IN');
    expect(searchCountries('zzz')).toEqual([]);
  });
});
