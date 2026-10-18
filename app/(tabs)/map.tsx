import { TabPlaceholder } from '@/features/shell/TabPlaceholder';
import { strings } from '@/lib/strings';

// Placeholder until T-1.2 (journey map) replaces it.
export default function MapTab() {
  return (
    <TabPlaceholder
      title={strings.tabs.map}
      icon="earth-outline"
      emptyTitle={strings.map.emptyTitle}
      emptyBody={strings.map.emptyBody}
    />
  );
}
