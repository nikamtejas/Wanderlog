import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { Button, Chip, fonts, Icon, Sheet, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import {
  AiError,
  draftToText,
  useAiDraft,
  type AiOutput,
  type AiTarget,
  type AiTone,
} from '../api';

const t = strings.ai;
const TONES: AiTone[] = ['casual', 'poetic', 'informative', 'funny'];

type SuggestSheetProps = {
  visible: boolean;
  onClose: () => void;
  target: AiTarget;
  /** Offered output types, first is the default. */
  outputs: AiOutput[];
  /** What the user has written so far; helps the AI and isn't saved by it. */
  notes?: string;
  /** Longest text the destination field accepts. */
  maxLength: number;
  applyLabel: string;
  /** Saves the edited draft; the sheet closes when it resolves. */
  onApply: (text: string) => Promise<void> | void;
};

/** "✨ Suggest": pick what and how, get a draft, edit it, then use it. */
export function SuggestSheet({
  visible,
  onClose,
  target,
  outputs,
  notes = '',
  maxLength,
  applyLabel,
  onApply,
}: SuggestSheetProps) {
  const { colors } = useTheme();
  const [output, setOutput] = useState<AiOutput>(outputs[0] ?? 'caption');
  const [tone, setTone] = useState<AiTone>('casual');
  const [text, setText] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const draft = useAiDraft();
  const tooLong = (text?.length ?? 0) > maxLength;

  const generate = () =>
    draft.mutate(
      { target, output, tone, notes },
      { onSuccess: (result) => setText(draftToText(result.draft)) },
    );

  const close = () => {
    setText(null);
    draft.reset();
    onClose();
  };

  const apply = async () => {
    if (!text?.trim() || tooLong) return;
    setApplying(true);
    try {
      await onApply(text.trim());
      close();
    } finally {
      setApplying(false);
    }
  };

  const error =
    draft.error instanceof AiError ? draft.error.message : draft.error ? t.errors.failed : null;

  return (
    <Sheet visible={visible} onClose={close} title={t.sheetTitle}>
      <ScrollView
        style={{ maxHeight: 560 }}
        contentContainerClassName="gap-5 pb-2"
        keyboardShouldPersistTaps="handled"
      >
        {text === null ? (
          <>
            <View className="gap-2">
              <Text variant="label">{t.whatToWrite}</Text>
              <View className="flex-row flex-wrap gap-2">
                {outputs.map((option) => (
                  <Chip
                    key={option}
                    label={t.outputs[option]}
                    selected={option === output}
                    onPress={() => setOutput(option)}
                  />
                ))}
              </View>
            </View>
            <View className="gap-2">
              <Text variant="label">{t.tone}</Text>
              <View className="flex-row flex-wrap gap-2">
                {TONES.map((option) => (
                  <Chip
                    key={option}
                    label={t.tones[option]}
                    selected={option === tone}
                    onPress={() => setTone(option)}
                  />
                ))}
              </View>
            </View>
            <View className="flex-row gap-2">
              <Icon name="shield-checkmark-outline" size={16} color={colors.inkMuted} />
              <Text variant="caption" tone="muted" className="flex-1">
                {t.privacy}
              </Text>
            </View>
          </>
        ) : (
          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <Text variant="label">{t.draft}</Text>
              <Text variant="caption" tone={tooLong ? 'danger' : 'muted'}>
                {`${text.length} / ${maxLength}`}
              </Text>
            </View>
            <View className="rounded-lg border border-line bg-surface px-4 py-3">
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                textAlignVertical="top"
                accessibilityLabel={t.draft}
                selectionColor={colors.accent}
                maxFontSizeMultiplier={1.8}
                scrollEnabled={false}
                className="min-h-[160px] text-ink"
                style={{ fontFamily: fonts.serifRegular, fontSize: 16 }}
              />
            </View>
            <Text variant="caption" tone="muted">
              {t.editHint}
            </Text>
          </View>
        )}

        {error ? (
          <Text tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <View className="gap-2">
          {text !== null ? (
            <Button
              label={applyLabel}
              icon="checkmark"
              size="lg"
              fullWidth
              loading={applying}
              disabled={!text.trim() || tooLong}
              onPress={apply}
            />
          ) : null}
          <Button
            label={draft.isPending ? t.generating : text === null ? t.generate : t.regenerate}
            icon="sparkles-outline"
            variant={text === null ? 'primary' : 'secondary'}
            size={text === null ? 'lg' : 'md'}
            fullWidth
            loading={draft.isPending}
            onPress={generate}
          />
          {draft.data ? (
            <Text variant="caption" tone="muted" className="text-center">
              {t.remaining(draft.data.remaining, draft.data.limit)}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </Sheet>
  );
}
