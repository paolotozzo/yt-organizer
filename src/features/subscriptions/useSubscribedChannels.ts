import { useMemo } from 'react';

import { youtubeCacheEntryNames, youtubeCacheMaxAge } from '@/features/youtube/freshnessPolicy';
import { useYoutubeResource } from '@/features/youtube/useYoutubeResource';
import type { YoutubeResourceProblem } from '@/features/youtube/youtubeResource';

import { isSubscribedChannelList, type SubscribedChannel } from './subscribedChannel';
import { fetchSubscribedChannelSet } from './youtubeSubscriptionsApi';
import { i18n } from '@/i18n/i18n';

export type SubscribedChannelsState =
  | { status: 'loading' }
  | { status: 'failed'; errorMessage: string }
  | { status: 'loaded'; channels: SubscribedChannel[] };

type UseSubscribedChannelsResult = {
  state: SubscribedChannelsState;
  isRefreshing: boolean;
  /** Why the list shown may be out of date, if its last check failed. */
  problem: YoutubeResourceProblem | null;
  /** Fetches the list from YouTube, ignoring the cache. */
  refresh: () => Promise<void>;
};

/**
 * The user's subscriptions: cached ones are shown right away, and YouTube is only asked when
 * the cached list is missing or older than `youtubeCacheMaxAge.subscriptions`.
 */
export function useSubscribedChannels(
  getAccessToken: () => Promise<string>,
): UseSubscribedChannelsResult {
  const { state, isRefreshing, problem, refresh } = useYoutubeResource({
    entryName: youtubeCacheEntryNames.subscriptions,
    maxAgeMilliseconds: youtubeCacheMaxAge.subscriptions,
    isValidValue: isSubscribedChannelList,
    fetchFreshValue: async () => fetchSubscribedChannelSet(await getAccessToken()),
    fallbackErrorMessage: i18n.t('errors.loadSubscriptions'),
  });

  const subscriptionsState = useMemo<SubscribedChannelsState>(
    () => (state.status === 'loaded' ? { status: 'loaded', channels: state.value } : state),
    [state],
  );

  return { state: subscriptionsState, isRefreshing, problem, refresh };
}
