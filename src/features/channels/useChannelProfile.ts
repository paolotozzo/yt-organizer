import { useCallback } from 'react';

import { useCachedYoutubeResource } from '@/features/youtube/useCachedYoutubeResource';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';

import { isChannelProfile } from './channelProfile';
import { fetchChannelProfile } from './channelProfileApi';

/** The channel's banner, handle, counts and description, cached for a day. */
export function useChannelProfile(
  userId: string,
  channelId: string,
  getAccessToken: () => Promise<string>,
) {
  const fetchFreshProfile = useCallback(
    async () => fetchChannelProfile(await getAccessToken(), channelId),
    [channelId, getAccessToken],
  );

  return useCachedYoutubeResource({
    userId,
    entryName: youtubeCacheEntryNames.channelProfile(channelId),
    maxAgeMilliseconds: youtubeCacheMaxAge.channelProfile,
    isValidValue: isChannelProfile,
    fetchFreshValue: fetchFreshProfile,
    fallbackErrorMessage: 'Could not load the channel details.',
  });
}
