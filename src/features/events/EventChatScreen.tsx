import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  typeScale,
  useTheme,
  useToast,
} from '@/components/ui';
import { isTempId } from '@/lib/infinitePages';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import {
  useChatPeople,
  useDeleteMessage,
  useMessages,
  useSendMessage,
  type ChatRoom,
  type Message,
} from '../chat/api';
import { ReportSheet } from '../feed/components/ReportSheet';
import { timeAgo } from '../feed/logic';
import type { ReportTarget } from '../feed/types';
import { personName } from '../social/people';
import type { Person } from '../social/types';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useEvent } from './api';
import { isInsider } from './rules';
import type { TravelEvent } from './types';

const s = strings.events;
const MAX_LENGTH = 4000;

export function EventChatScreen({ eventId }: { eventId: string }) {
  const myId = useAuth().session?.user.id;
  const event = useEvent(eventId);

  let content;
  if (event.isPending) {
    content = (
      <View className="gap-3 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={48} />
        <Skeleton height={48} />
      </View>
    );
  } else if (!event.data || !isInsider(event.data, myId)) {
    // The database agrees: only the host and people going can read or post.
    content = (
      <EmptyState
        icon="chatbubbles-outline"
        title={event.isError ? s.chatLoadError : s.chatTitle}
        message={event.isError ? undefined : s.chatOnlyInsiders}
        actionLabel={event.isError ? s.retry : undefined}
        onAction={event.isError ? () => void event.refetch() : undefined}
      />
    );
  } else {
    content = <Chat event={event.data} myId={myId} />;
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={s.back} title={event.data?.title ?? s.chatTitle} />
      {content}
    </SafeAreaView>
  );
}

function Chat({ event, myId }: { event: TravelEvent; myId: string | undefined }) {
  const { colors } = useTheme();
  const toast = useToast();
  const room = useMemo((): ChatRoom => ({ kind: 'event', id: event.id }), [event.id]);
  const messages = useMessages(room);
  const send = useSendMessage(room);
  const remove = useDeleteMessage(room);
  const [draft, setDraft] = useState('');
  const [deleting, setDeleting] = useState<Message | null>(null);
  const [reporting, setReporting] = useState<{ target: ReportTarget; name: string } | null>(null);

  // Pages come newest first; the list shows the oldest at the top, like any chat.
  const list = useMemo(() => (messages.data?.pages.flat() ?? []).reverse(), [messages.data]);
  const people = useChatPeople(list.map((m) => m.senderId));
  const isHost = event.host.id === myId;

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    send.mutate(
      { body },
      {
        onError: () => {
          setDraft(body);
          toast.show({ message: s.sendFailed, type: 'error' });
        },
      },
    );
  };

  const openOptions = (message: Message, sender: Person | undefined) => {
    if (isTempId(message.id)) return;
    if (message.senderId === myId || isHost) setDeleting(message);
    else if (sender) {
      setReporting({
        target: { kind: 'event_message', messageId: message.id, userId: message.senderId },
        name: personName(sender),
      });
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      {messages.isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} accessibilityLabel={strings.ui.loading} />
        </View>
      ) : messages.isError ? (
        <View className="flex-1 justify-center">
          <EmptyState
            icon="cloud-offline-outline"
            title={s.chatLoadError}
            actionLabel={s.retry}
            onAction={() => void messages.refetch()}
          />
        </View>
      ) : (
        <FlashList
          data={list}
          maintainVisibleContentPosition={{
            startRenderingFromBottom: true,
            autoscrollToBottomThreshold: 0.2,
          }}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
          onStartReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
          }}
          // Above the oldest message: older pages loading, then the safety tip at the very top.
          ListHeaderComponent={
            <View className="gap-3 pb-4">
              {messages.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null}
              {!messages.hasNextPage ? (
                <Card>
                  <View className="flex-row gap-3">
                    <Icon name="shield-checkmark-outline" color={colors.accent} />
                    <Text variant="caption" tone="muted" className="flex-1">
                      {s.safetyTip}
                    </Text>
                  </View>
                </Card>
              ) : null}
              {list.length === 0 ? (
                <Text tone="muted" className="text-center">
                  {s.chatEmpty}
                </Text>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => {
            const sender = people.data?.[item.senderId];
            const above = list[index - 1];
            return (
              <Bubble
                message={item}
                sender={sender}
                mine={item.senderId === myId}
                fromHost={item.senderId === event.host.id}
                showName={above?.senderId !== item.senderId}
                onLongPress={() => openOptions(item, sender)}
              />
            );
          }}
        />
      )}

      <View className="flex-row items-end gap-2 border-t border-line px-4 py-2">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={s.chatPlaceholder}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.accent}
          accessibilityLabel={s.chatPlaceholder}
          multiline
          maxLength={MAX_LENGTH}
          maxFontSizeMultiplier={1.8}
          className="max-h-32 min-h-11 flex-1 rounded-md border-[1.5px] border-line bg-surface px-4 py-2.5 text-ink"
          style={{ fontFamily: typeScale.body.fontFamily, fontSize: typeScale.body.fontSize }}
        />
        <IconButton
          icon="send"
          accessibilityLabel={s.send}
          disabled={!draft.trim()}
          onPress={submit}
        />
      </View>

      <ConfirmSheet
        visible={deleting !== null}
        title={s.deleteMessageTitle}
        body={s.deleteMessageBody}
        confirmLabel={s.deleteMessage}
        cancelLabel={strings.feed.cancel}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
          setDeleting(null);
        }}
        onClose={() => setDeleting(null)}
      />
      <ReportSheet
        target={reporting?.target ?? null}
        name={reporting?.name ?? ''}
        onClose={() => setReporting(null)}
      />
    </KeyboardAvoidingView>
  );
}

type BubbleProps = {
  message: Message;
  sender: Person | undefined;
  mine: boolean;
  fromHost: boolean;
  showName: boolean;
  onLongPress: () => void;
};

function Bubble({ message, sender, mine, fromHost, showName, onLongPress }: BubbleProps) {
  const name = sender ? personName(sender) : '';
  const pending = isTempId(message.id);
  const meta = [timeAgo(message.createdAt), message.editedAt ? s.edited : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View className={`flex-row gap-2 pt-1 ${mine ? 'justify-end' : 'justify-start'}`}>
      {!mine ? (
        <View className="w-8">
          {showName ? <Avatar name={name} uri={sender?.avatarUrl ?? null} size="sm" /> : null}
        </View>
      ) : null}
      <Pressable
        onLongPress={onLongPress}
        accessibilityHint={s.messageOptions}
        accessibilityLabel={`${mine ? strings.groups.you : name}: ${message.body ?? ''}. ${meta}`}
        className={`max-w-[78%] gap-0.5 rounded-lg px-3.5 py-2 ${
          mine ? 'bg-accent' : 'bg-surface'
        } ${pending ? 'opacity-60' : ''}`}
      >
        {!mine && showName ? (
          <Text variant="label" tone="accent">
            {fromHost ? `${name} · ${s.host}` : name}
          </Text>
        ) : null}
        <Text tone={mine ? 'onAccent' : 'default'}>{message.body}</Text>
        <Text variant="caption" tone={mine ? 'onAccent' : 'muted'} className="self-end">
          {meta}
        </Text>
      </Pressable>
    </View>
  );
}
