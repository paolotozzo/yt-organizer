import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useOnScreenReturn } from '@/utils/useOnScreenReturn';

import { useChannelFeedStore } from './ChannelFeedsProvider';
import type { ChannelFeedSnapshot, ChannelVideosByChannelId } from './channelFeedStore';
import { useStableChannelIds } from './useStableChannelIds';

export type FeedCheckProgress = {
  checkedCount: number;
  totalCount: number;
};

export type ChannelFeedVideos = {
  /**
   * The videos of these channels, and maybe of others: only use it for the channels asked for,
   * as it isn't updated when only other channels' videos change.
   */
  videosByChannelId: ChannelVideosByChannelId;
  /** False until the cached feeds have been read, so screens don't flash an empty state. */
  hasReadCache: boolean;
  /**
   * True once the videos include those of the channels asked for now. Right after the channels
   * change, the added ones are missing until their cached feeds are read.
   */
  hasReadRequestedChannels: boolean;
  /** Set while feeds are being fetched from YouTube, null otherwise and during retries. */
  checkProgress: FeedCheckProgress | null;
  /** How many channels were asked for. */
  channelCount: number;
  /** Channels whose last check failed. They may still show older videos. */
  uncheckedChannelCount: number;
  /** Those of them without even older videos to show. */
  unavailableChannelCount: number;
  /** When the newest of these channels' feeds arrived; null while there is none. */
  videosUpdatedAt: number | null;
  isRefreshing: boolean;
  /** Pull to refresh: reads again every channel's feed that wasn't read moments ago. */
  refresh: () => Promise<void>;
};

/**
 * The recent uploads of several channels, from their free RSS feeds (no API quota), shared with
 * the other screens. Cached feeds show at once; those older than the maximum age are fetched
 * again when the screen opens and each time the person comes back to it, and failed ones are
 * retried on their own (see ChannelFeedStore).
 */
export function useChannelFeedVideos(channelIds: readonly string[]): ChannelFeedVideos {
  const store = useChannelFeedStore();
  const stableChannelIds = useStableChannelIds(channelIds);
  // Only a change to these channels' feeds renders the screen again, not one to any feed.
  const getSelection = useMemo(
    () => createFeedsSelector(store.getSnapshot, stableChannelIds),
    [stableChannelIds, store],
  );
  const { status, videosByChannelId } = useSyncExternalStore(store.subscribe, getSelection);
  const [hasReadCache, setHasReadCache] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => store.watch(stableChannelIds), [stableChannelIds, store]);
  useOnScreenReturn(() => store.checkStaleFeeds(stableChannelIds));

  const refresh = useCallback(async () => {
    setIsRefreshing(true);

    try {
      await store.refresh(stableChannelIds);
    } finally {
      setIsRefreshing(false);
    }
  }, [stableChannelIds, store]);

  if (status.hasReadRequestedChannels && !hasReadCache) {
    setHasReadCache(true);
  }

  return {
    ...status,
    videosByChannelId,
    hasReadCache: hasReadCache || status.hasReadRequestedChannels,
    isRefreshing,
    refresh,
  };
}

type FeedsSelection = { status: FeedsStatus; videosByChannelId: ChannelVideosByChannelId };

/**
 * Reads what the shared feeds say about these channels, keeping the last answer while nothing
 * about them changed, so a feed fetched for another screen or channel renders nothing here.
 */
function createFeedsSelector(
  getSnapshot: () => ChannelFeedSnapshot,
  channelIds: readonly string[],
): () => FeedsSelection {
  let lastSnapshot: ChannelFeedSnapshot | null = null;
  let lastSelection: FeedsSelection | null = null;

  return () => {
    const snapshot = getSnapshot();

    if (snapshot === lastSnapshot && lastSelection) {
      return lastSelection;
    }

    const selection = {
      status: describeFeedsOfChannels(snapshot, channelIds),
      videosByChannelId: snapshot.videosByChannelId,
    };
    const isUnchanged =
      lastSelection !== null &&
      isSameStatus(lastSelection.status, selection.status) &&
      channelIds.every(
        (channelId) =>
          lastSelection?.videosByChannelId.get(channelId) ===
          selection.videosByChannelId.get(channelId),
      );
    lastSnapshot = snapshot;
    lastSelection = isUnchanged && lastSelection ? lastSelection : selection;
    return lastSelection;
  };
}

function isSameStatus(a: FeedsStatus, b: FeedsStatus): boolean {
  return (
    a.hasReadRequestedChannels === b.hasReadRequestedChannels &&
    a.checkProgress?.checkedCount === b.checkProgress?.checkedCount &&
    a.checkProgress?.totalCount === b.checkProgress?.totalCount &&
    a.channelCount === b.channelCount &&
    a.uncheckedChannelCount === b.uncheckedChannelCount &&
    a.unavailableChannelCount === b.unavailableChannelCount &&
    a.videosUpdatedAt === b.videosUpdatedAt
  );
}

type FeedsStatus = Pick<
  ChannelFeedVideos,
  | 'hasReadRequestedChannels'
  | 'checkProgress'
  | 'channelCount'
  | 'uncheckedChannelCount'
  | 'unavailableChannelCount'
  | 'videosUpdatedAt'
>;

/** What the shared feeds say about these channels only. */
export function describeFeedsOfChannels(
  snapshot: ChannelFeedSnapshot,
  channelIds: readonly string[],
): FeedsStatus {
  const countIn = (channelIdSet: ReadonlySet<string>) =>
    channelIds.filter((channelId) => channelIdSet.has(channelId)).length;
  const totalCount = countIn(snapshot.checkingChannelIds);
  const checkedCount = countIn(snapshot.checkedChannelIds);
  const failedChannelIds = channelIds.filter((channelId) =>
    snapshot.failedChannelIds.has(channelId),
  );

  return {
    hasReadRequestedChannels: channelIds.every((channelId) =>
      snapshot.readChannelIds.has(channelId),
    ),
    checkProgress: checkedCount < totalCount ? { checkedCount, totalCount } : null,
    channelCount: channelIds.length,
    uncheckedChannelCount: failedChannelIds.length,
    unavailableChannelCount: failedChannelIds.filter(
      (channelId) => !snapshot.videosByChannelId.has(channelId),
    ).length,
    videosUpdatedAt: findLatestUpdate(snapshot, channelIds),
  };
}

function findLatestUpdate(
  snapshot: ChannelFeedSnapshot,
  channelIds: readonly string[],
): number | null {
  const updateTimes = channelIds.flatMap(
    (channelId) => snapshot.updatedAtByChannelId.get(channelId) ?? [],
  );
  return updateTimes.length > 0 ? Math.max(...updateTimes) : null;
}
