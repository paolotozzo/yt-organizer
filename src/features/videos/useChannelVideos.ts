import { useCallback } from 'react';

import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';

import type { ChannelVideo } from './channelVideo';
import { fetchChannelVideosPage } from './channelVideosApi';
import type { PagedVideos } from './usePagedVideos';
import { useUploadsWithFeed } from './useUploadsWithFeed';

/** All of a channel's uploads, Shorts included, newest first (see useUploadsWithFeed). */
export function useChannelVideos(
  channelId: string,
  getAccessToken: () => Promise<string>,
  { isEnabled = true }: { isEnabled?: boolean } = {},
): PagedVideos<ChannelVideo> {
  const fetchPage = useCallback(
    async (pageToken: string | null) =>
      fetchChannelVideosPage(await getAccessToken(), channelId, pageToken),
    [channelId, getAccessToken],
  );

  return useUploadsWithFeed({
    entryName: youtubeCacheEntryNames.channelVideos(channelId),
    fetchPage,
    feedId: channelId,
    isEnabled,
  });
}
