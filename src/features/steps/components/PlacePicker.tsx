import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button, Card, Icon, Input, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { getCurrentPlace, LocationUnavailableError } from '../location';
import { nominatim, NominatimError, normalizeQuery } from '../nominatim';
import type { Place } from '../types';

const s = strings.steps;

type PlacePickerProps = {
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string;
};

/** Search OpenStreetMap or use the current location. Searches only on submit (Nominatim policy). */
export function PlacePicker({ value, onChange, error }: PlacePickerProps) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const results = useQuery({
    queryKey: ['places', 'search', submitted],
    queryFn: () => nominatim.search(submitted),
    enabled: submitted.length > 0,
    staleTime: Infinity,
    retry: false,
  });

  const search = () => {
    setLocationError(null);
    setSubmitted(normalizeQuery(text));
  };

  const useCurrentLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      onChange(await getCurrentPlace());
    } catch (err) {
      setLocationError(
        err instanceof LocationUnavailableError && err.reason === 'denied'
          ? s.locationDenied
          : s.locationFailed,
      );
    } finally {
      setLocating(false);
    }
  };

  if (value) {
    return (
      <View className="gap-1.5">
        <Text variant="label">{s.place}</Text>
        <Card>
          <View className="flex-row items-center gap-3">
            <Icon name="location" color={colors.accent} />
            <View className="flex-1">
              <Text variant="bodyStrong" numberOfLines={1}>
                {value.name}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {value.address}
              </Text>
            </View>
            <Button label={s.changePlace} variant="ghost" onPress={() => onChange(null)} />
          </View>
        </Card>
      </View>
    );
  }

  const searchError =
    results.error instanceof NominatimError && results.error.status === 429
      ? s.searchBusy
      : results.error
        ? s.searchFailed
        : null;

  return (
    <View className="gap-3">
      <Input
        label={s.searchPlace}
        placeholder={s.searchPlaceholder}
        icon="search"
        value={text}
        onChangeText={setText}
        onSubmitEditing={search}
        returnKeyType="search"
        autoCorrect={false}
        error={error && !text ? error : undefined}
      />
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={results.isFetching ? s.searching : s.search}
          icon="search"
          loading={results.isFetching}
          disabled={!normalizeQuery(text)}
          onPress={search}
        />
        <Button
          label={locating ? s.locating : s.useCurrentLocation}
          icon="navigate-outline"
          variant="secondary"
          loading={locating}
          onPress={useCurrentLocation}
        />
      </View>

      {locationError || searchError ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {locationError ?? searchError}
        </Text>
      ) : null}

      {results.isFetching ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={s.searching} />
      ) : results.data ? (
        results.data.length === 0 ? (
          <Text tone="muted">{s.noResults}</Text>
        ) : (
          <View className="gap-2">
            {results.data.map((place) => (
              <Card
                key={place.id}
                onPress={() => onChange(place)}
                accessibilityLabel={`${place.name}. ${place.address}`}
              >
                <Text variant="bodyStrong" numberOfLines={1}>
                  {place.name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={2}>
                  {place.address}
                </Text>
              </Card>
            ))}
            <Text variant="caption" tone="muted">
              {s.osmAttribution}
            </Text>
          </View>
        )
      ) : null}
    </View>
  );
}
