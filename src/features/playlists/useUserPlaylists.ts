import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';
import type { YoutubeResourceDefinition } from '@/features/youtube/youtubeResource';

import { fetchAllUserPlaylists } from './playlistsApi';
import { isUserPlaylistList, type UserPlaylist } from './userPlaylist';
import { i18n } from '@/i18n/i18n';

/** The user's own playlists, from the cache when it is recent enough. */
export function useUserPlaylists(getAccessToken: () => Promise<string>) {
  return useYoutubeResource(defineUserPlaylists(getAccessToken));
}

export function defineUserPlaylists(
  getAccessToken: () => Promise<string>,
): YoutubeResourceDefinition<UserPlaylist[]> {
  return {
    entryName: youtubeCacheEntryNames.playlists,
    maxAgeMilliseconds: youtubeCacheMaxAge.playlists,
    isValidValue: isUserPlaylistList,
    fetchFreshValue: async () => fetchAllUserPlaylists(await getAccessToken()),
    fallbackErrorMessage: i18n.t('errors.loadYourPlaylists'),
  };
}
