import { useMemo } from 'react';

import { fetchAllSubscribedChannels } from '@/features/subscriptions/youtubeSubscriptionsApi';
import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';
import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';

import { buildRankByChannelId } from './channelSorting';

const NO_RANKS: ReadonlyMap<string, number> = new Map();

/** YouTube's order of the channels with unseen activity, loaded only while `isEnabled`. */
export function useUnreadRanking(getAccessToken: () => Promise<string>, isEnabled: boolean) {
  const { state, isRefreshing, problem, refresh } = useYoutubeResource(
    {
      entryName: youtubeCacheEntryNames.subscriptionRanking('unread'),
      maxAgeMilliseconds: youtubeCacheMaxAge.subscriptionRankings,
      isValidValue: isStringList,
      fetchFreshValue: async () => {
        const channels = await fetchAllSubscribedChannels(await getAccessToken(), 'unread');
        return channels.map((channel) => channel.channelId);
      },
      fallbackErrorMessage:
        'Could not load the sort order from YouTube. Pull down to try again.',
    },
    { isEnabled },
  );
  const rankByChannelId = useMemo(
    () => (state.status === 'loaded' ? buildRankByChannelId(state.value) : NO_RANKS),
    [state],
  );

  return {
    rankByChannelId,
    isLoading: isEnabled && (state.status === 'loading' || isRefreshing),
    errorMessage: problem?.errorMessage ?? null,
    refresh,
  };
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
