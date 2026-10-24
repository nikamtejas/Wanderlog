import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Sheet, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { DateField } from '../../trips/components/DateField';
import { toISODate } from '../../trips/dates';
import { useCopyAsTemplate } from '../api';

const s = strings.planner;

/** "Use as template": name and start date for my copy of a public trip, then open its plan. */
export function TemplateSheet({
  trip,
  visible,
  onClose,
}: {
  trip: { id: string; title: string };
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const copy = useCopyAsTemplate();
  const [title, setTitle] = useState(trip.title);
  const [start, setStart] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() + 1);
    return date;
  });

  const create = () =>
    copy.mutate(
      { tripId: trip.id, startDate: toISODate(start), title },
      {
        onSuccess: (newTripId) => {
          toast.show({ message: s.templateCreated, type: 'success' });
          onClose();
          router.push({ pathname: '/trips/[tripId]/plan', params: { tripId: newTripId } });
        },
        onError: () => toast.show({ message: s.templateFailed, type: 'error' }),
      },
    );

  return (
    <Sheet visible={visible} onClose={onClose} title={s.templateTitle}>
      <View className="gap-4">
        <Text tone="muted">{s.templateBody}</Text>
        <Input label={s.templateName} value={title} onChangeText={setTitle} maxLength={120} />
        <DateField label={s.templateStart} mode="date" value={start} onChange={setStart} />
        <Button
          label={s.templateCreate}
          icon="copy-outline"
          fullWidth
          loading={copy.isPending}
          onPress={create}
        />
      </View>
    </Sheet>
  );
}
