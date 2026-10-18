import { initialPrefs, loadPrefs, parsePrefs, savePrefs, type OnboardingPrefs } from '../storage';

describe('parsePrefs', () => {
  it('returns defaults for missing or broken data', () => {
    expect(parsePrefs(null)).toEqual(initialPrefs);
    expect(parsePrefs('not json')).toEqual(initialPrefs);
    expect(parsePrefs('42')).toEqual(initialPrefs);
  });

  it('drops unknown countries and unsupported currencies', () => {
    expect(parsePrefs(JSON.stringify({ completed: true, country: 'XX', currency: 'VND' }))).toEqual(
      { ...initialPrefs, completed: true },
    );
  });
});

describe('savePrefs / loadPrefs', () => {
  it('round-trips through device storage', async () => {
    const prefs: OnboardingPrefs = {
      completed: true,
      country: 'PT',
      currency: 'EUR',
      pendingCurrencySync: true,
    };
    await savePrefs(prefs);
    await expect(loadPrefs()).resolves.toEqual(prefs);
  });
});
