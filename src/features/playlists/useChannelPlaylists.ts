import { useCallback } from 'react';

import { useCachedYoutubeResource } from '@/features/youtube/useCachedYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';

import { isChannelPlaylistList } from './channelPlaylist';
import { fetchAllChannelPlaylists } from './playlistsApi';

/** The playlists a channel made, from the cache when it is recent enough. */
export function useChannelPlaylists(
  userId: string,
  channelId: string,
  getAccessToken: () => Promise<string>,
) {
  const fetchFreshPlaylists = useCallback(
    async () => fetchAllChannelPlaylists(await getAccessToken(), channelId),
    [channelId, getAccessToken],
  );

  return useCachedYoutubeResource({
    userId,
    entryName: youtubeCacheEntryNames.channelPlaylists(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelPlaylists,
    isValidValue: isChannelPlaylistList,
    fetchFreshValue: fetchFreshPlaylists,
    fallbackErrorMessage: 'Could not load the playlists. Pull down to try again.',
  });
}
