import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import {
  describeFeedsOfChannels,
  type FeedCheckProgress,
} from '@/features/topics/useChannelFeedVideos';
import { useStableChannelIds } from '@/features/topics/useStableChannelIds';

type LatestUploadTimes = {
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
  checkProgress: FeedCheckProgress | null;
  uncheckedChannelCount: number;
  refresh: () => Promise<void>;
};

const NO_CHANNEL_IDS: readonly string[] = [];
const NO_UPLOAD_TIMES: ReadonlyMap<string, number | null> = new Map();

/**
 * When each channel last uploaded, from the same free feeds as the topics, checked only while
 * `isEnabled`. Saved times show at once; new ones show together when a check ends, so the list
 * doesn't keep reordering under the person's finger.
 */
export function useLatestUploadTimes(
  subscribedChannelIds: readonly string[],
  isEnabled: boolean,
): LatestUploadTimes {
  const store = useChannelFeedStore();
  const channelIds = useStableChannelIds(isEnabled ? subscribedChannelIds : NO_CHANNEL_IDS);
  // Without the sort by latest upload, feeds arriving must not redraw the channel lists.
  const snapshot = useSyncExternalStore(store.subscribe, () =>
    isEnabled ? store.getSnapshot() : null,
  );
  const [settledUploadTimes, setSettledUploadTimes] = useState(NO_UPLOAD_TIMES);

  useEffect(
    () => (channelIds.length > 0 ? store.watchLatestUploads(channelIds) : undefined),
    [channelIds, store],
  );

  const status = useMemo(
    () => (snapshot ? describeFeedsOfChannels(snapshot, channelIds) : null),
    [channelIds, snapshot],
  );
  const checkProgress = status?.checkProgress ?? null;

  const isFirstLook = settledUploadTimes === NO_UPLOAD_TIMES;

  if (
    snapshot?.hasReadLatestUploads &&
    (isFirstLook || checkProgress === null) &&
    settledUploadTimes !== snapshot.latestUploadAtByChannelId
  ) {
    setSettledUploadTimes(snapshot.latestUploadAtByChannelId);
  }

  const refresh = useCallback(
    () => store.refreshLatestUploads(channelIds),
    [channelIds, store],
  );

  return {
    latestUploadAtByChannelId: settledUploadTimes,
    checkProgress,
    uncheckedChannelCount: status?.uncheckedChannelCount ?? 0,
    refresh,
  };
}
