import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import {
  Button,
  Chip,
  EmptyState,
  Icon,
  Input,
  PressableScale,
  Sheet,
  Text,
  useTheme,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import {
  defaultCurrencyFor,
  deviceRegion,
  FALLBACK_CURRENCY,
  isSupportedCurrency,
  localCurrencies,
  searchCountries,
  SUPPORTED_CURRENCIES,
  type CountryCode,
  type CurrencyCode,
} from './countries';
import { OnboardingLayout } from './OnboardingLayout';
import { useOnboarding } from './OnboardingProvider';

const t = strings.onboarding;

export function HomeCountryScreen() {
  const { prefs, update } = useOnboarding();
  const [country, setCountry] = useState<CountryCode | null>(() => prefs.country ?? deviceRegion());
  const [currency, setCurrency] = useState<CurrencyCode | null>(
    () => prefs.currency ?? (country ? defaultCurrencyFor(country) : null),
  );
  // Pinned once on open so the list doesn't jump while the user taps around.
  const [pinned] = useState(country);
  const [query, setQuery] = useState('');
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const countries = useMemo(() => {
    const results = searchCountries(query);
    const top = !query ? results.find((item) => item.code === pinned) : undefined;
    return top ? [top, ...results.filter((item) => item !== top)] : results;
  }, [query, pinned]);
  const showFallbackHint =
    !!country && !isSupportedCurrency(localCurrencies[country]) && currency === FALLBACK_CURRENCY;

  const selectCountry = (code: CountryCode) => {
    setCountry(code);
    setCurrency(defaultCurrencyFor(code));
  };

  return (
    <OnboardingLayout
      step={1}
      showBack
      title={t.homeTitle}
      body={t.homeBody}
      footer={
        <>
          {country && currency ? (
            <View className="mb-2 gap-1">
              <View className="flex-row items-center justify-between">
                <Text variant="label">
                  {t.homeCurrency}: <Text variant="bodyStrong">{currency}</Text>
                </Text>
                <Button
                  label={t.changeCurrency}
                  variant="ghost"
                  onPress={() => setCurrencySheetOpen(true)}
                />
              </View>
              {showFallbackHint ? (
                <Text variant="caption" tone="muted">
                  {t.currencyFallbackHint}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Button
            label={strings.common.continue}
            size="lg"
            fullWidth
            disabled={!country || !currency}
            onPress={() => {
              update({ country, currency });
              router.push('/location');
            }}
          />
        </>
      }
    >
      <View className="px-6 pb-2">
        <Input
          label={t.searchCountry}
          placeholder={t.searchCountry}
          icon="search"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      <FlatList
        data={countries}
        keyExtractor={(item) => item.code}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-6 pb-4"
        ListEmptyComponent={<EmptyState icon="search" title={t.noCountryMatch} />}
        renderItem={({ item }) => (
          <CountryRow
            name={item.name}
            selected={item.code === country}
            onPress={() => selectCountry(item.code)}
          />
        )}
      />

      <Sheet
        visible={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        title={t.currencySheetTitle}
      >
        <View className="flex-row flex-wrap gap-2 pb-2">
          {SUPPORTED_CURRENCIES.map((code) => (
            <Chip
              key={code}
              label={code}
              selected={code === currency}
              onPress={() => {
                setCurrency(code);
                setCurrencySheetOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </OnboardingLayout>
  );
}

function CountryRow({
  name,
  selected,
  onPress,
}: {
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic={false}
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: selected }}
      className={`min-h-14 flex-row items-center justify-between rounded-md px-4 ${
        selected ? 'bg-accent-soft' : ''
      }`}
    >
      <Text variant={selected ? 'bodyStrong' : 'body'} tone={selected ? 'accent' : 'default'}>
        {name}
      </Text>
      {selected ? <Icon name="checkmark-circle" color={colors.accent} /> : null}
    </PressableScale>
  );
}
