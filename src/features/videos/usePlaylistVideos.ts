import { useCallback } from 'react';

import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';

import { isPlaylistVideosPage, type PlaylistVideo } from './channelVideo';
import { fetchPlaylistVideosPage } from './channelVideosApi';
import { usePagedVideos, type PagedVideos } from './usePagedVideos';

/** A playlist's videos in its own order; the first page is cached. */
export function usePlaylistVideos(
  userId: string,
  playlistId: string,
  getAccessToken: () => Promise<string>,
): PagedVideos<PlaylistVideo> {
  const fetchPage = useCallback(
    async (pageToken: string | null) =>
      fetchPlaylistVideosPage(await getAccessToken(), playlistId, pageToken),
    [getAccessToken, playlistId],
  );

  return usePagedVideos({
    userId,
    entryName: youtubeCacheEntryNames.playlistVideos(playlistId),
    maxAgeMilliseconds: youtubeCacheMaxAge.playlistVideos,
    isValidPage: isPlaylistVideosPage,
    fetchPage,
  });
}
