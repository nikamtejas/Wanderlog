import { View } from 'react-native';

import { Chip, Sheet } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SUPPORTED_CURRENCIES } from '../../onboarding/countries';

type CurrencySheetProps = {
  visible: boolean;
  value: string;
  onChange: (code: string) => void;
  onClose: () => void;
};

/** Pick one of the currencies Frankfurter converts (same list as expenses). */
export function CurrencySheet({ visible, value, onChange, onClose }: CurrencySheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={strings.planner.currencyTitle}>
      <View className="flex-row flex-wrap gap-2 pb-2">
        {SUPPORTED_CURRENCIES.map((code) => (
          <Chip
            key={code}
            label={code}
            selected={code === value}
            onPress={() => {
              onChange(code);
              onClose();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
