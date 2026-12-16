import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';

import { isChannelProfile } from './channelProfile';
import { fetchChannelProfile } from './channelProfileApi';
import { i18n } from '@/i18n/i18n';

/** The channel's banner, handle, counts and description, cached for a day. */
export function useChannelProfile(channelId: string, getAccessToken: () => Promise<string>) {
  return useYoutubeResource({
    entryName: youtubeCacheEntryNames.channelProfile(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelProfile,
    isValidValue: isChannelProfile,
    fetchFreshValue: async () => fetchChannelProfile(await getAccessToken(), channelId),
    fallbackErrorMessage: i18n.t('errors.loadChannelDetails'),
  });
}
