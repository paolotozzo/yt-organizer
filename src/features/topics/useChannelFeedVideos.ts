import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useOnScreenReturn } from '@/utils/useOnScreenReturn';

import { useChannelFeedStore } from './ChannelFeedsProvider';
import type { ChannelFeedSnapshot, ChannelVideosByChannelId } from './channelFeedStore';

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
  /** Channels whose last check failed. They may still show older videos. */
  uncheckedChannelCount: number;
  /** Those of them without even older videos to show. */
  unavailableChannelCount: number;
  isRefreshing: boolean;
  /** Pull to refresh: reads every channel's feed again, ignoring the cache. */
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
  'hasReadRequestedChannels' | 'checkProgress' | 'uncheckedChannelCount' | 'unavailableChannelCount'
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
    uncheckedChannelCount: failedChannelIds.length,
    unavailableChannelCount: failedChannelIds.filter(
      (channelId) => !snapshot.videosByChannelId.has(channelId),
    ).length,
  };
}

/**
 * The same array for as long as the same channels are asked for, in any order, so a parent
 * that rebuilds or re-sorts the list doesn't make the feeds load again.
 */
function useStableChannelIds(channelIds: readonly string[]): readonly string[] {
  const channelIdsKey = [...channelIds].sort().join(',');
  // The key captures the content, so the array only changes when the channels do.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => channelIds, [channelIdsKey]);
}
