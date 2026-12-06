import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ChannelVideo } from '@/features/videos/channelVideo';
import { youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';

import {
  fetchChannelFeeds,
  findChannelsWithStaleFeeds,
  readCachedChannelFeeds,
  type ChannelVideosByChannelId,
} from './channelFeedVideosLoader';

export type FeedCheckProgress = {
  checkedCount: number;
  totalCount: number;
};

export type ChannelFeedVideos = {
  videosByChannelId: ChannelVideosByChannelId;
  /** False until the cached feeds have been read, so screens don't flash an empty state. */
  hasReadCache: boolean;
  /**
   * True once the videos are those of the channels asked for now. Right after the channels
   * change, the previous channels' videos are still shown until the new cached feeds are read.
   */
  hasReadRequestedChannels: boolean;
  /** Set while feeds are being fetched from YouTube, null otherwise. */
  checkProgress: FeedCheckProgress | null;
  /** Channels whose feed failed in the last check and have no cached videos to show. */
  unavailableChannelCount: number;
  isRefreshing: boolean;
  /** Pull to refresh: reads every channel's feed again, ignoring the cache. */
  refresh: () => Promise<void>;
};

const NO_VIDEOS_BY_CHANNEL: ChannelVideosByChannelId = new Map<string, ChannelVideo[]>();

/**
 * The recent uploads of several channels, from their free RSS feeds (no API quota). Cached
 * feeds show at once; only feeds older than the maximum age are fetched again, in parallel.
 */
export function useChannelFeedVideos(
  userId: string,
  channelIds: readonly string[],
): ChannelFeedVideos {
  const stableChannelIds = useStableChannelIds(channelIds);
  const [videosByChannelId, setVideosByChannelId] = useState(NO_VIDEOS_BY_CHANNEL);
  const [hasReadCache, setHasReadCache] = useState(false);
  const [readChannelIds, setReadChannelIds] = useState<readonly string[] | null>(null);
  const [checkProgress, setCheckProgress] = useState<FeedCheckProgress | null>(null);
  const [unavailableChannelCount, setUnavailableChannelCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Only the newest load may update the state; an older one finishing late is ignored.
  const latestLoadIdRef = useRef(0);

  const loadFeeds = useCallback(
    async (forceRefresh: boolean) => {
      const loadId = latestLoadIdRef.current + 1;
      latestLoadIdRef.current = loadId;
      const isCurrentLoad = () => latestLoadIdRef.current === loadId;

      const cachedFeeds = await readCachedChannelFeeds(userId, stableChannelIds);
      const cachedVideos = new Map(
        [...cachedFeeds].map(([channelId, entry]) => [channelId, entry.value]),
      );

      if (!isCurrentLoad()) {
        return;
      }

      setVideosByChannelId(cachedVideos);
      setHasReadCache(true);
      setReadChannelIds(stableChannelIds);

      const channelIdsToFetch = forceRefresh
        ? stableChannelIds
        : findChannelsWithStaleFeeds(
            cachedFeeds,
            stableChannelIds,
            Date.now(),
            youtubeCacheMaxAge.channelFeedVideos,
          );

      if (channelIdsToFetch.length === 0) {
        setUnavailableChannelCount(0);
        return;
      }

      const totalCount = channelIdsToFetch.length;
      setCheckProgress({ checkedCount: 0, totalCount });

      const { videosByChannelId: fetchedVideos, failedChannelIds } = await fetchChannelFeeds(
        userId,
        channelIdsToFetch,
        (checkedCount) => {
          if (isCurrentLoad()) {
            setCheckProgress({ checkedCount, totalCount });
          }
        },
      );

      if (!isCurrentLoad()) {
        return;
      }

      setVideosByChannelId(new Map([...cachedVideos, ...fetchedVideos]));
      setUnavailableChannelCount(
        failedChannelIds.filter((channelId) => !cachedVideos.has(channelId)).length,
      );
      setCheckProgress(null);
    },
    [stableChannelIds, userId],
  );

  useEffect(() => {
    async function loadOnOpen() {
      await loadFeeds(false);
    }

    loadOnOpen();
  }, [loadFeeds]);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);

    try {
      await loadFeeds(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadFeeds]);

  return {
    videosByChannelId,
    hasReadCache,
    hasReadRequestedChannels: readChannelIds === stableChannelIds,
    checkProgress,
    unavailableChannelCount,
    isRefreshing,
    refresh,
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
