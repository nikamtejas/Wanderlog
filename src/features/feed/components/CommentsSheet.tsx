import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  Avatar,
  EmptyState,
  IconButton,
  Sheet,
  Skeleton,
  Text,
  typeScale,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../../auth/AuthProvider';
import { personName } from '../../social/people';
import { useAddComment, useComments, useDeleteComment } from '../api';
import { cleanCommentBody, COMMENT_MAX_LENGTH, threadComments, timeAgo } from '../logic';
import type { Comment, FeedItem, ReportTarget } from '../types';
import { ReportSheet } from './ReportSheet';

const f = strings.feed;

type Row = { comment: Comment; isReply: boolean };

/** What the sheet needs: the step, and its author (who may delete any comment on it). */
type CommentTarget = Pick<FeedItem, 'id'> & { author: Pick<FeedItem['author'], 'id'> };

type CommentsSheetProps = {
  /** The step whose comments are open; null closes the sheet. */
  step: CommentTarget | null;
  onClose: () => void;
};

/** Comments with one level of replies, live while open. */
export function CommentsSheet({ step, onClose }: CommentsSheetProps) {
  return (
    <Sheet visible={step !== null} onClose={onClose} title={f.commentsTitle}>
      {step ? <CommentsBody step={step} onClose={onClose} /> : null}
    </Sheet>
  );
}

function CommentsBody({ step, onClose }: { step: CommentTarget; onClose: () => void }) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const toast = useToast();
  const myId = useAuth().session?.user.id;
  const comments = useComments(step.id);
  const addComment = useAddComment(step.id);
  const deleteComment = useDeleteComment(step.id);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [reporting, setReporting] = useState<{ target: ReportTarget; name: string } | null>(null);

  const rows = useMemo<Row[]>(
    () =>
      threadComments(comments.data?.pages.flat() ?? []).flatMap((thread) => [
        { comment: thread, isReply: false },
        ...thread.replies.map((reply) => ({ comment: reply, isReply: true })),
      ]),
    [comments.data],
  );

  const body = cleanCommentBody(draft);
  const send = () => {
    if (!body) return;
    addComment.mutate(
      { body, parentId: replyTo ? (replyTo.parentId ?? replyTo.id) : null },
      {
        onSuccess: () => {
          setDraft('');
          setReplyTo(null);
        },
        onError: () => toast.show({ message: f.actionFailed, type: 'error' }),
      },
    );
  };

  const remove = (comment: Comment) =>
    deleteComment.mutate(comment.id, {
      onError: () => toast.show({ message: f.actionFailed, type: 'error' }),
    });

  const isMyStep = step.author.id === myId;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ height: Math.min(height * 0.55, 520) }}>
        {comments.isPending ? (
          <View className="gap-4 pt-2" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={48} />
            <Skeleton height={48} />
            <Skeleton height={48} />
          </View>
        ) : comments.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={f.commentsLoadError}
            actionLabel={f.retry}
            onAction={() => void comments.refetch()}
          />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(row) => row.comment.id}
            renderItem={({ item }) => (
              <CommentRow
                row={item}
                canDelete={item.comment.author.id === myId || isMyStep}
                canReport={item.comment.author.id !== myId}
                onReply={() => setReplyTo(item.comment)}
                onDelete={() => remove(item.comment)}
                onReport={() =>
                  setReporting({
                    target: {
                      kind: 'comment',
                      commentId: item.comment.id,
                      userId: item.comment.author.id,
                    },
                    name: personName(item.comment.author),
                  })
                }
              />
            )}
            onEndReached={() => {
              if (comments.hasNextPage && !comments.isFetchingNextPage)
                void comments.fetchNextPage();
            }}
            ListEmptyComponent={
              <Text tone="muted" className="py-8 text-center">
                {f.noComments}
              </Text>
            }
            ListFooterComponent={
              comments.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null
            }
          />
        )}
      </View>

      {replyTo ? (
        <View className="flex-row items-center justify-between pt-2">
          <Text variant="caption" tone="muted">
            {f.replyingTo(personName(replyTo.author))}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setReplyTo(null)}>
            <Text variant="caption" tone="accent">
              {f.cancelReply}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <View className="flex-row items-end gap-2 border-t border-line pt-3">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={f.commentPlaceholder}
          placeholderTextColor={colors.inkMuted}
          accessibilityLabel={replyTo ? f.replyingTo(personName(replyTo.author)) : f.comment}
          maxLength={COMMENT_MAX_LENGTH}
          multiline
          className="max-h-28 min-h-11 flex-1 rounded-md border border-line bg-canvas px-4 py-2.5 text-ink"
          style={typeScale.body}
        />
        <IconButton
          icon="arrow-up"
          variant="filled"
          accessibilityLabel={f.send}
          disabled={!body || addComment.isPending}
          onPress={send}
        />
      </View>

      <ReportSheet
        target={reporting?.target ?? null}
        name={reporting?.name ?? ''}
        onClose={() => setReporting(null)}
        onBlocked={onClose}
      />
    </KeyboardAvoidingView>
  );
}

type CommentRowProps = {
  row: Row;
  canDelete: boolean;
  canReport: boolean;
  onReply: () => void;
  onDelete: () => void;
  onReport: () => void;
};

function CommentRow({ row, canDelete, canReport, onReply, onDelete, onReport }: CommentRowProps) {
  const { comment, isReply } = row;
  const name = personName(comment.author);
  return (
    <View className={`flex-row gap-3 py-2.5 ${isReply ? 'pl-11' : ''}`}>
      <Avatar name={name} uri={comment.author.avatarUrl} size="sm" />
      <View className="flex-1 gap-1">
        <Text variant="caption" tone="muted">
          <Text variant="label">{name}</Text>
          {`  ${timeAgo(comment.createdAt)}${comment.editedAt ? ` · ${f.edited}` : ''}`}
        </Text>
        <Text>{comment.body}</Text>
        <View className="flex-row gap-5 pt-0.5">
          <TextAction label={f.reply} hint={f.replyHint(name)} onPress={onReply} />
          {canDelete ? (
            <TextAction label={f.deleteComment} hint={f.deleteCommentHint} onPress={onDelete} />
          ) : null}
          {canReport ? <TextAction label={f.reportComment} onPress={onReport} /> : null}
        </View>
      </View>
    </View>
  );
}

function TextAction({
  label,
  hint,
  onPress,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      hitSlop={10}
      onPress={onPress}
      className="min-h-8 justify-center"
    >
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </Pressable>
  );
}
