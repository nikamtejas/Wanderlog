import { TabPlaceholder } from '@/features/shell/TabPlaceholder';
import { strings } from '@/lib/strings';

// Placeholder until T-1.1 (trips and steps) replaces it.
export default function TripsTab() {
  return (
    <TabPlaceholder
      title={strings.tabs.trips}
      icon="albums-outline"
      emptyTitle={strings.trips.emptyTitle}
      emptyBody={strings.trips.emptyBody}
      actionLabel={strings.trips.startTrip}
    />
  );
}
