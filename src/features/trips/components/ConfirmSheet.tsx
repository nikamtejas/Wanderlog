import { View } from 'react-native';

import { Button, Sheet, Text } from '@/components/ui';

type ConfirmSheetProps = {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** "Are you sure?" for destructive actions. */
export function ConfirmSheet({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  loading,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View className="gap-5">
        <Text tone="muted">{body}</Text>
        <View className="gap-2">
          <Button
            label={confirmLabel}
            icon="trash-outline"
            fullWidth
            loading={loading}
            onPress={onConfirm}
          />
          <Button label={cancelLabel} variant="ghost" fullWidth onPress={onClose} />
        </View>
      </View>
    </Sheet>
  );
}
