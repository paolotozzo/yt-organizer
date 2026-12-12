import { useCallback, useMemo } from 'react';

import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import {
  UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
  youtubeCacheEntryNames,
  youtubeCacheMaxAge,
} from '@/features/youtube/freshnessPolicy';
import type { CachedValueVerdict } from '@/features/youtube/youtubeResource';

import { isChannelVideosPage, type ChannelVideo, type ChannelVideosPage } from './channelVideo';
import { fetchChannelVideosPage } from './channelVideosApi';
import { usePagedVideos, type PagedVideos } from './usePagedVideos';

/**
 * A channel's uploads, newest first. The first page is cached for
 * `youtubeCacheMaxAge.channelVideos`; after that, the channel's free uploads feed is asked
 * first, and the API only when there is a new video. While the feed fails, the cached page is
 * kept for up to a day rather than spending quota.
 */
export function useChannelVideos(
  channelId: string,
  getAccessToken: () => Promise<string>,
): PagedVideos<ChannelVideo> {
  const feedStore = useChannelFeedStore();
  const fetchPage = useCallback(
    async (pageToken: string | null) =>
      fetchChannelVideosPage(await getAccessToken(), channelId, pageToken),
    [channelId, getAccessToken],
  );

  const freeCheck = useMemo(
    () => ({
      check: async (cachedPage: ChannelVideosPage) =>
        compareNewestUpload(cachedPage, await feedStore.getFeedNow(channelId)),
      unverifiedMaxAgeMilliseconds: UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS,
      problemMessage: "Couldn't check for new videos.",
    }),
    [channelId, feedStore],
  );

  return usePagedVideos({
    entryName: youtubeCacheEntryNames.channelVideos(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelVideos,
    isValidPage: isChannelVideosPage,
    fetchPage,
    freeCheck,
  });
}

/**
 * Whether the feed's newest video is the one the cached page starts with. View counts and
 * live badges may be slightly old then; pull to refresh brings them up to date.
 */
function compareNewestUpload(
  cachedPage: ChannelVideosPage,
  feedVideos: readonly ChannelVideo[] | null,
): CachedValueVerdict {
  if (!feedVideos) {
    return 'unknown';
  }

  return feedVideos[0]?.videoId === cachedPage.videos[0]?.videoId ? 'current' : 'outdated';
}
