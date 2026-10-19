import { useState } from 'react';

import { Chip } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SuggestSheet } from './SuggestSheet';

type SuggestButtonProps = Omit<React.ComponentProps<typeof SuggestSheet>, 'visible' | 'onClose'>;

/** The "✨ Suggest" chip that opens the AI sheet. Drop it next to any text field. */
export function SuggestButton(props: SuggestButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Chip label={strings.ai.suggest} icon="sparkles-outline" onPress={() => setOpen(true)} />
      <SuggestSheet {...props} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
