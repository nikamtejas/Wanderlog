import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button, fonts, Icon, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SuggestButton } from '../../ai/components/SuggestButton';
import { useDeleteMedia } from '../../media/api';
import { useIsUnsynced } from '../../offline/useUnsynced';
import { nowISO } from '../../offline/sync';
import { ConfirmSheet } from '../../trips/components/ConfirmSheet';
import { diaryEntryId, useSaveDiaryEntry } from '../api';
import {
  diaryText,
  insertPhoto,
  parseDiary,
  removePhoto,
  serializeDiary,
  setBlockText,
  type DiaryBlock,
} from '../blocks';
import { pickDiaryPhoto, useAddDiaryPhoto, useDiaryPhotos } from '../photos';
import { useAutosave, type AutosaveStatus } from '../useAutosave';
import { DiaryPhoto } from './DiaryPhoto';

const t = strings.diary;
const MAX_LENGTH = 50000;

const statusText: Record<AutosaveStatus, string | null> = {
  idle: null,
  saving: t.saving,
  saved: t.saved,
  error: t.saveFailed,
};

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

type DiaryEditorProps = {
  tripId: string;
  date: string;
  dayNumber: number;
  initialText: string;
  /** Server version of the entry when the page opened, for offline conflict checks. */
  baseUpdatedAt: string | null;
};

/**
 * The day's diary as one page: paragraphs with photos between them, in the journal serif.
 * "Add photo" puts a photo where the cursor is. Saves itself while you write.
 */
export function DiaryEditor({
  tripId,
  date,
  dayNumber,
  initialText,
  baseUpdatedAt,
}: DiaryEditorProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const [blocks, setBlocks] = useState<DiaryBlock[]>(() => parseDiary(initialText));
  const text = useMemo(() => serializeDiary(blocks), [blocks]);
  // Where a new photo goes: the last text block I typed in, at the cursor.
  const cursor = useRef({ blockIndex: blocks.length - 1, offset: Number.MAX_SAFE_INTEGER });

  const { mutate } = useSaveDiaryEntry();
  const id = diaryEntryId(tripId, date);
  // Queue the write and return: it is saved on the phone now and reaches the server
  // when online. Waiting here would stall autosave for as long as the phone is offline.
  const save = useCallback(
    async (body: string) => mutate({ id, tripId, date, body, editedAt: nowISO(), baseUpdatedAt }),
    [mutate, id, tripId, date, baseUpdatedAt],
  );
  const { status } = useAutosave(text, save);
  const unsynced = useIsUnsynced(id);
  const message = status === 'saved' && unsynced ? t.savedOnPhone : statusText[status];

  const photoIds = useMemo(
    () => blocks.flatMap((block) => (block.type === 'photo' ? [block.mediaId] : [])),
    [blocks],
  );
  const photos = useDiaryPhotos(photoIds);
  const addPhoto = useAddDiaryPhoto(tripId, date);
  const deleteMedia = useDeleteMedia();
  const [removing, setRemoving] = useState<string | null>(null);

  const words = useMemo(() => countWords(diaryText(text)), [text]);
  const isEmpty = blocks.length === 1 && blocks[0]?.type === 'text' && !blocks[0].text;

  const pickAndAdd = async () => {
    const asset = await pickDiaryPhoto();
    if (!asset) return;
    addPhoto.mutate(asset, {
      onSuccess: (mediaId) => {
        setBlocks((current) => {
          const next = insertPhoto(current, cursor.current, mediaId);
          // Keep writing after the photo.
          cursor.current = { blockIndex: next.length - 1, offset: Number.MAX_SAFE_INTEGER };
          return next;
        });
      },
      onError: () => toast.show({ message: t.photoFailed, type: 'error', duration: 6000 }),
    });
  };

  const confirmRemove = () => {
    if (!removing) return;
    const mediaId = removing;
    deleteMedia.mutate(mediaId, {
      onSuccess: () => {
        setBlocks((current) => removePhoto(current, mediaId));
        setRemoving(null);
      },
      onError: () => toast.show({ message: t.removePhotoFailed, type: 'error' }),
    });
  };

  return (
    <View className="gap-3">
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
          notes={diaryText(text)}
          maxLength={MAX_LENGTH}
          applyLabel={strings.ai.useDiary}
          // Keep what's already written; the draft goes at the end. Autosave saves it.
          onApply={(draft) =>
            setBlocks((current) => {
              const last = current.length - 1;
              const end = current[last];
              const before = end?.type === 'text' ? end.text.trim() : '';
              return setBlockText(current, last, before ? `${before}\n\n${draft}` : draft);
            })
          }
        />
      </View>

      {/* The page: a calm sheet of paper, photos sit inside the flow of the text. */}
      <View className="min-h-[360px] gap-4 rounded-2xl border border-line bg-surface px-5 py-5">
        {blocks.map((block, index) =>
          block.type === 'photo' ? (
            <DiaryPhoto
              key={block.key}
              item={photos.data?.[block.mediaId]}
              loading={photos.isPending}
              onOpen={() =>
                router.push({ pathname: '/media/[mediaId]', params: { mediaId: block.mediaId } })
              }
              onRemove={() => setRemoving(block.mediaId)}
            />
          ) : (
            <TextInput
              key={block.key}
              value={block.text}
              onChangeText={(value) => setBlocks((current) => setBlockText(current, index, value))}
              onFocus={() => {
                cursor.current = { blockIndex: index, offset: block.text.length };
              }}
              onSelectionChange={(event) => {
                cursor.current = { blockIndex: index, offset: event.nativeEvent.selection.end };
              }}
              multiline
              textAlignVertical="top"
              placeholder={
                isEmpty
                  ? t.entryPlaceholder
                  : index === blocks.length - 1
                    ? t.continuePlaceholder
                    : undefined
              }
              placeholderTextColor={colors.inkMuted}
              selectionColor={colors.accent}
              accessibilityLabel={t.entryLabel(dayNumber)}
              maxLength={MAX_LENGTH}
              maxFontSizeMultiplier={1.8}
              scrollEnabled={false}
              className="text-ink"
              // The first block fills the empty page so there's always room to tap and write.
              // Diary text uses the serif for a handwritten-journal feel; no lineHeight on iOS inputs.
              style={{
                minHeight: isEmpty ? 300 : index === blocks.length - 1 ? 96 : 28,
                fontFamily: fonts.serifRegular,
                fontSize: 18,
              }}
            />
          ),
        )}
      </View>

      <View className="flex-row items-center justify-between gap-3">
        <Button
          label={addPhoto.isPending ? t.addingPhoto : t.addPhoto}
          icon="image-outline"
          variant="secondary"
          loading={addPhoto.isPending}
          accessibilityHint={t.addPhotoHint}
          onPress={() => void pickAndAdd()}
        />
        <Text variant="caption" tone="muted">
          {t.words(words)}
        </Text>
      </View>

      <View className="flex-row items-center gap-1.5">
        <Icon name="lock-closed-outline" size={14} color={colors.inkMuted} />
        <Text variant="caption" tone="muted">
          {t.privateNote}
        </Text>
      </View>

      <ConfirmSheet
        visible={removing !== null}
        title={t.removePhotoTitle}
        body={t.removePhotoBody}
        confirmLabel={t.removePhotoConfirm}
        cancelLabel={t.keepPhoto}
        loading={deleteMedia.isPending}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </View>
  );
}
