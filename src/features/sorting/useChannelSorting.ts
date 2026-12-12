import { useCallback, useMemo } from 'react';

import { describeUncheckedChannels } from '@/features/dataStatus/describeDataStatus';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';

import { sortChannels, type ChannelSortOrder } from './channelSorting';
import { useLatestUploadTimes } from './useLatestUploadTimes';
import { useStoredSortOrder } from './useStoredSortOrder';
import { useUnreadRanking } from './useUnreadRanking';

export type SortProgress =
  | { status: 'idle' }
  | { status: 'loadingRanking' }
  | { status: 'checkingUploads'; checkedCount: number; totalCount: number };

const IDLE: SortProgress = { status: 'idle' };
const LOADING_RANKING: SortProgress = { status: 'loadingRanking' };

export type ChannelSorting = {
  sortOrder: ChannelSortOrder;
  setSortOrder: (sortOrder: ChannelSortOrder) => void;
  /** The subscribed channels in the chosen order. */
  sortedChannels: SubscribedChannel[];
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
  progress: SortProgress;
  /** What the order misses because its last load or check failed, if it did. */
  errorMessage: string | null;
  /** Pull to refresh: loads what the chosen order needs again. */
  refreshSortData: () => Promise<void>;
};

/**
 * Sorts the subscriptions in the order the user picked, and loads the data that order needs
 * only when it is picked: YouTube's ranking for "unread", and each channel's newest upload for
 * "latest upload". The subscription list itself comes in relevance order.
 */
export function useChannelSorting(
  userId: string,
  getAccessToken: () => Promise<string>,
  subscribedChannels: SubscribedChannel[],
): ChannelSorting {
  const { sortOrder, isRestored, setSortOrder } = useStoredSortOrder(userId);
  const canLoadSortData = isRestored && subscribedChannels.length > 0;
  const unreadRanking = useUnreadRanking(getAccessToken, canLoadSortData && sortOrder === 'unread');
  const channelIds = useMemo(
    () => subscribedChannels.map((channel) => channel.channelId),
    [subscribedChannels],
  );
  const uploadTimes = useLatestUploadTimes(
    channelIds,
    canLoadSortData && sortOrder === 'latestUpload',
  );
  const { rankByChannelId: unreadRankByChannelId, refresh: refreshUnreadRanking } = unreadRanking;
  const { latestUploadAtByChannelId, refresh: refreshUploadTimes } = uploadTimes;

  const sortedChannels = useMemo(
    () =>
      sortChannels(subscribedChannels, sortOrder, {
        unreadRankByChannelId,
        latestUploadAtByChannelId,
      }),
    [subscribedChannels, sortOrder, unreadRankByChannelId, latestUploadAtByChannelId],
  );

  const refreshSortData = useCallback(async () => {
    if (sortOrder === 'unread') {
      await refreshUnreadRanking();
    } else if (sortOrder === 'latestUpload') {
      await refreshUploadTimes();
    }
  }, [refreshUnreadRanking, refreshUploadTimes, sortOrder]);

  const { checkProgress, uncheckedChannelCount } = uploadTimes;
  const isLoadingRanking = unreadRanking.isLoading;
  const progress = useMemo<SortProgress>(() => {
    if (isLoadingRanking) {
      return LOADING_RANKING;
    }

    return checkProgress ? { status: 'checkingUploads', ...checkProgress } : IDLE;
  }, [checkProgress, isLoadingRanking]);
  const errorMessage =
    unreadRanking.errorMessage ?? describeUncheckedChannels(uncheckedChannelCount);

  return useMemo(
    () => ({
      sortOrder,
      setSortOrder,
      sortedChannels,
      latestUploadAtByChannelId,
      progress,
      errorMessage,
      refreshSortData,
    }),
    [
      sortOrder,
      setSortOrder,
      sortedChannels,
      latestUploadAtByChannelId,
      progress,
      errorMessage,
      refreshSortData,
    ],
  );
}
