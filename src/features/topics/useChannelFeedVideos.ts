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
  /** The videos of every channel any screen has asked for, not only of these channels. */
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
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const stableChannelIds = useStableChannelIds(channelIds);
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

  const status = useMemo(
    () => describeFeedsOfChannels(snapshot, stableChannelIds),
    [snapshot, stableChannelIds],
  );

  if (status.hasReadRequestedChannels && !hasReadCache) {
    setHasReadCache(true);
  }

  return {
    ...status,
    videosByChannelId: snapshot.videosByChannelId,
    hasReadCache: hasReadCache || status.hasReadRequestedChannels,
    isRefreshing,
    refresh,
  };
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
