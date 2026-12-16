import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';

import { isChannelPlaylistList } from './channelPlaylist';
import { fetchAllChannelPlaylists } from './playlistsApi';
import { i18n } from '@/i18n/i18n';

/** The playlists a channel made, from the cache when it is recent enough. */
export function useChannelPlaylists(channelId: string, getAccessToken: () => Promise<string>) {
  return useYoutubeResource({
    entryName: youtubeCacheEntryNames.channelPlaylists(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelPlaylists,
    isValidValue: isChannelPlaylistList,
    fetchFreshValue: async () => fetchAllChannelPlaylists(await getAccessToken(), channelId),
    fallbackErrorMessage: i18n.t('errors.loadChannelPlaylists'),
  });
}
