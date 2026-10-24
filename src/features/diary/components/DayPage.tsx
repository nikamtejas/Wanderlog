import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { EmptyState, Icon, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SuggestButton } from '../../ai/components/SuggestButton';
import { useSaveStepStory } from '../../ai/api';
import { StepRow } from '../../steps/components/StepRow';
import { formatDay } from '../../trips/dates';
import { DayVlogs } from '../../vlogs/components/DayVlogs';
import { useDaySteps, type DiaryEntries } from '../api';
import type { DiaryDay } from '../days';
import { DiaryEditor } from './DiaryEditor';
import { WeatherChip } from './WeatherChip';

const t = strings.diary;

type DayPageProps = {
  tripId: string;
  day: DiaryDay;
  entries: DiaryEntries | undefined;
  /** Page width: one page fills the pager. */
  width: number;
};

/** One diary page: date, weather, the day's places, photos and your text. */
export function DayPage({ tripId, day, entries, width }: DayPageProps) {
  const { colors } = useTheme();
  const steps = useDaySteps(tripId, day.date);
  const saveStory = useSaveStepStory();
  const firstStep = steps.data?.[0];

  return (
    <ScrollView
      style={{ width }}
      contentContainerClassName="gap-6 px-6 pb-16 pt-2"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <View className="gap-3">
        <Text variant="title">{formatDay(day.date)}</Text>
        <WeatherChip place={firstStep} date={day.date} />
      </View>

      <View className="gap-3">
        <Text variant="heading">{t.stepsTitle}</Text>
        {steps.isLoading ? (
          <Skeleton height={72} radius={16} />
        ) : steps.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={t.loadError}
            actionLabel={t.retry}
            onAction={() => steps.refetch()}
          />
        ) : steps.data?.length ? (
          steps.data.map((step, index) => (
            <View key={step.id} className="gap-2">
              <StepRow
                step={step}
                number={index + 1}
                onPress={() =>
                  router.push({ pathname: '/steps/[stepId]', params: { stepId: step.id, tripId } })
                }
              />
              <View className="flex-row justify-end">
                <SuggestButton
                  target={{ type: 'step', stepId: step.id }}
                  outputs={['caption', 'blog', 'vlog']}
                  notes={step.story ?? ''}
                  maxLength={20000}
                  applyLabel={strings.ai.useStory}
                  onApply={(story) => saveStory.mutateAsync({ stepId: step.id, tripId, story })}
                />
              </View>
            </View>
          ))
        ) : (
          <Text tone="muted">{t.noSteps}</Text>
        )}
      </View>

      <View className="gap-3">
        <Text variant="heading">{t.photosTitle}</Text>
        <View className="h-28 flex-row items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-surface-muted px-6">
          <Icon name="images-outline" size={22} color={colors.inkMuted} />
          <Text variant="caption" tone="muted" className="flex-1">
            {t.photosSoon}
          </Text>
        </View>
      </View>

      <DayVlogs tripId={tripId} date={day.date} />

      {entries ? (
        <DiaryEditor
          tripId={tripId}
          date={day.date}
          dayNumber={day.dayNumber}
          initialText={entries[day.date]?.body ?? ''}
          baseUpdatedAt={entries[day.date]?.updatedAt ?? null}
        />
      ) : (
        <Skeleton height={200} radius={16} />
      )}
    </ScrollView>
  );
}
