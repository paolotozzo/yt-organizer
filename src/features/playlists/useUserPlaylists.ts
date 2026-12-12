import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';

import { fetchAllUserPlaylists } from './playlistsApi';
import { isUserPlaylistList } from './userPlaylist';

/** The user's own playlists, from the cache when it is recent enough. */
export function useUserPlaylists(getAccessToken: () => Promise<string>) {
  return useYoutubeResource({
    entryName: youtubeCacheEntryNames.playlists,
    maxAgeMilliseconds: youtubeCacheMaxAge.playlists,
    isValidValue: isUserPlaylistList,
    fetchFreshValue: async () => fetchAllUserPlaylists(await getAccessToken()),
    fallbackErrorMessage: 'Could not load your playlists.',
  });
}
