import { TabPlaceholder } from '@/features/shell/TabPlaceholder';
import { strings } from '@/lib/strings';

// Placeholder until the social feed (V3) replaces it.
export default function FeedTab() {
  return (
    <TabPlaceholder
      title={strings.tabs.feed}
      icon="newspaper-outline"
      emptyTitle={strings.feed.emptyTitle}
      emptyBody={strings.feed.emptyBody}
    />
  );
}
