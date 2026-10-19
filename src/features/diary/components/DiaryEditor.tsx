import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';

import { fonts, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SuggestButton } from '../../ai/components/SuggestButton';

import { useSaveDiaryEntry } from '../api';
import { useAutosave, type AutosaveStatus } from '../useAutosave';

const t = strings.diary;

const statusText: Record<AutosaveStatus, string | null> = {
  idle: null,
  saving: t.saving,
  saved: t.saved,
  error: t.saveFailed,
};

type DiaryEditorProps = {
  tripId: string;
  date: string;
  dayNumber: number;
  initialText: string;
};

/** Free-text diary for one day; saves itself while you write. */
export function DiaryEditor({ tripId, date, dayNumber, initialText }: DiaryEditorProps) {
  const { colors } = useTheme();
  const [text, setText] = useState(initialText);
  const { mutateAsync } = useSaveDiaryEntry(tripId);
  const save = useCallback((body: string) => mutateAsync({ date, body }), [mutateAsync, date]);
  const { status } = useAutosave(text, save);
  const message = statusText[status];

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="heading" className="flex-1">
          {t.entryTitle}
        </Text>
        {message ? (
          <Text
            variant="caption"
            tone={status === 'error' ? 'danger' : 'muted'}
            accessibilityLiveRegion="polite"
          >
            {message}
          </Text>
        ) : null}
        <SuggestButton
          target={{ type: 'day', tripId, date }}
          outputs={['diary', 'caption', 'blog']}
          notes={text}
          maxLength={50000}
          applyLabel={strings.ai.useDiary}
          // Keep what's already written; the draft goes below it. Autosave saves it.
          onApply={(draft) =>
            setText((current) => (current.trim() ? `${current.trim()}\n\n${draft}` : draft))
          }
        />
      </View>
      <View className="min-h-[180px] rounded-lg border border-line bg-surface px-4 py-3">
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          textAlignVertical="top"
          placeholder={t.entryPlaceholder}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.accent}
          accessibilityLabel={t.entryLabel(dayNumber)}
          maxLength={50000}
          maxFontSizeMultiplier={1.8}
          scrollEnabled={false}
          className="min-h-[156px] text-ink"
          // Diary text uses the serif for a handwritten-journal feel; no lineHeight on iOS inputs.
          style={{ fontFamily: fonts.serifRegular, fontSize: 17 }}
        />
      </View>
      <View className="flex-row items-center gap-1.5">
        <Icon name="lock-closed-outline" size={14} color={colors.inkMuted} />
        <Text variant="caption" tone="muted">
          {t.privateNote}
        </Text>
      </View>
    </View>
  );
}
