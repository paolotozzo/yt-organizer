import { useEffect, useMemo } from 'react';

import type { FolderLibrary } from '@/features/folders/folderLibrary';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import { getChannelIdsInAnyTopic } from '@/features/topics/topicChannels';
import { useStableChannelIds } from '@/features/topics/useStableChannelIds';

/**
 * Loads the uploads feeds of every channel in a topic as soon as the topics and subscriptions
 * are known, so they are already there, or on their way, when Topics or Today opens.
 */
export function useTopicFeedPreload(
  library: FolderLibrary,
  isLibraryLoaded: boolean,
  subscribedChannels: readonly SubscribedChannel[],
): void {
  const store = useChannelFeedStore();
  const channelIds = useStableChannelIds(
    useMemo(
      () => (isLibraryLoaded ? getChannelIdsInAnyTopic(library, subscribedChannels) : []),
      [isLibraryLoaded, library, subscribedChannels],
    ),
  );

  useEffect(() => store.watch(channelIds), [channelIds, store]);
}
