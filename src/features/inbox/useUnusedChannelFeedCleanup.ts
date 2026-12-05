import { useEffect, useMemo } from 'react';

import type { FolderLibrary } from '@/features/folders/folderLibrary';
import { deleteUnusedChannelFeeds } from '@/features/topics/channelFeedVideosLoader';

/** Waits this long after the topics change, so editing several topics cleans up once. */
const CLEANUP_DELAY_MILLISECONDS = 10_000;

/**
 * Deletes the cached feeds of channels taken out of every topic, shortly after the topics are
 * loaded or changed. Nothing runs before the library has loaded, when it would look empty.
 */
export function useUnusedChannelFeedCleanup(
  userId: string,
  library: FolderLibrary,
  isLibraryLoaded: boolean,
): void {
  // A string, so the cleanup only reruns when the set of channels in topics changes.
  const channelIdsInTopicsKey = useMemo(
    () => Object.keys(library.folderIdsByChannelId).sort().join(','),
    [library.folderIdsByChannelId],
  );

  useEffect(() => {
    if (!isLibraryLoaded) {
      return;
    }

    const channelIdsInTopics = new Set(channelIdsInTopicsKey.split(',').filter(Boolean));
    const timeoutId = setTimeout(() => {
      deleteUnusedChannelFeeds(userId, channelIdsInTopics).catch((error: unknown) =>
        console.warn('Could not delete the cached feeds of channels in no topic', error),
      );
    }, CLEANUP_DELAY_MILLISECONDS);

    return () => clearTimeout(timeoutId);
  }, [channelIdsInTopicsKey, isLibraryLoaded, userId]);
}
