import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Icon, Sheet, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useBlock, useReport } from '../api';
import type { ReportReason, ReportTarget } from '../types';

const f = strings.feed;
const REASONS: readonly ReportReason[] = [
  'spam',
  'harassment',
  'inappropriate',
  'privacy',
  'other',
];

type Stage = 'menu' | 'reasons' | 'block';

type ReportSheetProps = {
  /** null closes the sheet. */
  target: ReportTarget | null;
  /** The person behind the step or comment. */
  name: string;
  onClose: () => void;
  /** Called after a block went through (e.g. to close a comments sheet). */
  onBlocked?: () => void;
};

/** "…" menu for someone else's step, comment or event: report it, or block the person. */
export function ReportSheet({ target, name, onClose, onBlocked }: ReportSheetProps) {
  const [stage, setStage] = useState<Stage>('menu');
  const report = useReport();
  const block = useBlock();
  const toast = useToast();

  const close = () => {
    onClose();
    setStage('menu');
  };

  const sendReport = (reason: ReportReason) => {
    if (!target) return;
    report.mutate(
      { target, reason },
      {
        onSuccess: () => {
          toast.show({ message: f.reportSent, type: 'success' });
          close();
        },
        onError: () => toast.show({ message: f.actionFailed, type: 'error' }),
      },
    );
  };

  const confirmBlock = () => {
    if (!target) return;
    block.mutate(target.userId, {
      onSuccess: () => {
        toast.show({ message: f.blocked(name), type: 'success' });
        close();
        onBlocked?.();
      },
      onError: () => toast.show({ message: f.actionFailed, type: 'error' }),
    });
  };

  const reportLabel =
    target?.kind === 'step'
      ? f.reportStep
      : target?.kind === 'comment'
        ? f.reportComment
        : target?.kind === 'event'
          ? strings.events.report
          : target?.kind === 'event_message'
            ? strings.events.reportMessage
            : f.reportUser(name);

  return (
    <Sheet
      visible={target !== null}
      onClose={close}
      title={
        stage === 'reasons' ? f.reportTitle : stage === 'block' ? f.blockTitle(name) : undefined
      }
    >
      {stage === 'menu' ? (
        <View className="gap-1">
          <MenuRow icon="flag-outline" label={reportLabel} onPress={() => setStage('reasons')} />
          <MenuRow
            icon="ban-outline"
            label={f.block(name)}
            danger
            onPress={() => setStage('block')}
          />
          <Button label={f.cancel} variant="ghost" fullWidth onPress={close} />
        </View>
      ) : stage === 'reasons' ? (
        <View className="gap-1">
          <Text tone="muted" className="pb-2">
            {f.reportBody(name)}
          </Text>
          {REASONS.map((reason) => (
            <MenuRow
              key={reason}
              label={f.reasons[reason]}
              disabled={report.isPending}
              onPress={() => sendReport(reason)}
            />
          ))}
          <Button label={f.cancel} variant="ghost" fullWidth onPress={close} />
        </View>
      ) : (
        <View className="gap-5">
          <Text tone="muted">{f.blockBody}</Text>
          <View className="gap-2">
            <Button
              label={f.blockConfirm}
              icon="ban-outline"
              fullWidth
              loading={block.isPending}
              onPress={confirmBlock}
            />
            <Button label={f.cancel} variant="ghost" fullWidth onPress={close} />
          </View>
        </View>
      )}
    </Sheet>
  );
}

type MenuRowProps = {
  label: string;
  onPress: () => void;
  icon?: 'flag-outline' | 'ban-outline';
  danger?: boolean;
  disabled?: boolean;
};

function MenuRow({ label, onPress, icon, danger = false, disabled = false }: MenuRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-3 rounded-md px-2 active:bg-surface-muted ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {icon ? <Icon name={icon} size={22} color={danger ? colors.danger : colors.ink} /> : null}
      <Text tone={danger ? 'danger' : 'default'} className="flex-1">
        {label}
      </Text>
    </Pressable>
  );
}
