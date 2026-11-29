import { useCallback } from 'react';

import { fetchLatestUploadFromFeed } from '@/features/youtube/channelUploadsFeed';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';

import { isChannelVideosPage, type ChannelVideo, type ChannelVideosPage } from './channelVideo';
import { fetchChannelVideosPage } from './channelVideosApi';
import { usePagedVideos, type PagedVideos } from './usePagedVideos';

/**
 * A channel's uploads, newest first. The first page is cached for
 * `youtubeCacheMaxAge.channelVideos`; after that, the channel's free uploads feed is asked
 * first, and the API only when there is a new video.
 */
export function useChannelVideos(
  userId: string,
  channelId: string,
  getAccessToken: () => Promise<string>,
): PagedVideos<ChannelVideo> {
  const fetchPage = useCallback(
    async (pageToken: string | null) =>
      fetchChannelVideosPage(await getAccessToken(), channelId, pageToken),
    [channelId, getAccessToken],
  );

  const hasNoNewUpload = useCallback(
    (cachedPage: ChannelVideosPage) => hasSameNewestUpload(channelId, cachedPage),
    [channelId],
  );

  return usePagedVideos({
    userId,
    entryName: youtubeCacheEntryNames.channelVideos(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelVideos,
    isValidPage: isChannelVideosPage,
    fetchPage,
    isCachedValueStillCurrent: hasNoNewUpload,
  });
}

/**
 * Whether the feed's newest video is the one the cached page starts with. View counts and
 * live badges may be slightly old then; pull to refresh brings them up to date.
 */
async function hasSameNewestUpload(
  channelId: string,
  cachedPage: ChannelVideosPage,
): Promise<boolean> {
  try {
    const latestUpload = await fetchLatestUploadFromFeed(channelId);
    return (latestUpload?.videoId ?? null) === (cachedPage.videos[0]?.videoId ?? null);
  } catch (error) {
    console.warn(`Uploads feed failed for channel ${channelId}, asking the API`, error);
    return false;
  }
}
