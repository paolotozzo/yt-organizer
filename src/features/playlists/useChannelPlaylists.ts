import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';

import { isChannelPlaylistList } from './channelPlaylist';
import { fetchAllChannelPlaylists } from './playlistsApi';

/** The playlists a channel made, from the cache when it is recent enough. */
export function useChannelPlaylists(channelId: string, getAccessToken: () => Promise<string>) {
  return useYoutubeResource({
    entryName: youtubeCacheEntryNames.channelPlaylists(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelPlaylists,
    isValidValue: isChannelPlaylistList,
    fetchFreshValue: async () => fetchAllChannelPlaylists(await getAccessToken(), channelId),
    fallbackErrorMessage: 'Could not load the playlists. Pull down to try again.',
  });
}
