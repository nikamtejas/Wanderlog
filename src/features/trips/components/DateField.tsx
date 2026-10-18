import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { Icon, Input, PressableScale, Text, useTheme } from '@/components/ui';

import { formatDate, formatTime, parseISODate, toISODate } from '../dates';

type DateFieldProps = {
  label: string;
  value: Date;
  mode: 'date' | 'time';
  onChange: (value: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  error?: string;
  testID?: string;
};

/** Native date or time picker: compact inline on iOS, a dialog on Android, text on web. */
export function DateField(props: DateFieldProps) {
  if (Platform.OS === 'web') return <WebDateField {...props} />;

  const { label, value, mode, onChange, minimumDate, maximumDate, error, testID } = props;
  return (
    <View className="gap-1.5 self-stretch">
      <Text variant="label">{label}</Text>
      {Platform.OS === 'ios' ? (
        <IosPicker {...{ value, mode, onChange, minimumDate, maximumDate, label, testID }} />
      ) : (
        <AndroidPicker {...{ value, mode, onChange, minimumDate, maximumDate, label, testID }} />
      )}
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type PickerProps = Omit<DateFieldProps, 'error'>;

function IosPicker({
  value,
  mode,
  onChange,
  minimumDate,
  maximumDate,
  label,
  testID,
}: PickerProps) {
  const { colors, scheme } = useTheme();
  return (
    <View className="flex-row">
      <DateTimePicker
        testID={testID}
        accessibilityLabel={label}
        value={value}
        mode={mode}
        display="compact"
        accentColor={colors.accent}
        themeVariant={scheme}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onChange={(_event, next) => {
          if (next) onChange(next);
        }}
      />
    </View>
  );
}

function AndroidPicker({
  value,
  mode,
  onChange,
  minimumDate,
  maximumDate,
  label,
  testID,
}: PickerProps) {
  const { colors } = useTheme();
  const text = mode === 'date' ? formatDate(toISODate(value)) : formatTime(value);

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text}`}
      onPress={() =>
        DateTimePickerAndroid.open({
          value,
          mode,
          minimumDate,
          maximumDate,
          onChange: (event, next) => {
            if (event.type === 'set' && next) onChange(next);
          },
        })
      }
      className="min-h-[52px] flex-row items-center gap-2 rounded-md border-[1.5px] border-line bg-surface px-4"
    >
      <Icon
        name={mode === 'date' ? 'calendar-outline' : 'time-outline'}
        size={20}
        color={colors.inkMuted}
      />
      <Text>{text}</Text>
    </PressableScale>
  );
}

const timePattern = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** The native picker doesn't run on web, so dates are typed as YYYY-MM-DD and times as HH:MM. */
function WebDateField({ label, value, mode, onChange, error, testID }: DateFieldProps) {
  const format = () =>
    mode === 'date'
      ? toISODate(value)
      : `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  const [text, setText] = useState(format);

  const commit = (next: string) => {
    setText(next);
    if (mode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(next)) {
      onChange(parseISODate(next));
    } else if (mode === 'time') {
      const match = timePattern.exec(next);
      if (match) {
        const time = new Date(value);
        time.setHours(Number(match[1]), Number(match[2]), 0, 0);
        onChange(time);
      }
    }
  };

  return (
    <Input
      testID={testID}
      label={label}
      value={text}
      onChangeText={commit}
      placeholder={mode === 'date' ? 'YYYY-MM-DD' : 'HH:MM'}
      error={error}
      icon={mode === 'date' ? 'calendar-outline' : 'time-outline'}
    />
  );
}
