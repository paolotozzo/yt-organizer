import { useEffect, useMemo, useSyncExternalStore } from 'react';

import type { VideoLengthAndShape } from './videoLengthsApi';
import { useVideoLengthStore } from './VideoLengthsProvider';

export type VideoLengths = {
  lengthsByVideoId: ReadonlyMap<string, VideoLengthAndShape>;
  /** True once each length is known or its lookup failed. */
  isSettled: boolean;
};

/**
 * The lengths and shapes of the given videos, which the free RSS feeds leave out. Stored ones
 * show at once; only videos never seen before are asked from YouTube, 50 per quota unit. Until
 * a length arrives, or while YouTube can't be reached, the video has no entry.
 */
export function useVideoLengths(videoIds: readonly string[]): VideoLengths {
  const store = useVideoLengthStore();
  const stableVideoIds = useStableVideoIds(videoIds);
  const { lengthsByVideoId, hasReadRecord, failedVideoIds } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
  );

  useEffect(
    () => (stableVideoIds.length > 0 ? store.watch(stableVideoIds) : undefined),
    [stableVideoIds, store],
  );

  const isSettled = useMemo(
    () =>
      stableVideoIds.length === 0 ||
      (hasReadRecord &&
        stableVideoIds.every(
          (videoId) => lengthsByVideoId.has(videoId) || failedVideoIds.has(videoId),
        )),
    [failedVideoIds, hasReadRecord, lengthsByVideoId, stableVideoIds],
  );

  return { lengthsByVideoId, isSettled };
}

/** The same array for as long as the same videos are asked for, in any order. */
function useStableVideoIds(videoIds: readonly string[]): readonly string[] {
  // Sorting a long list on every render would be wasted work on a TV, so only a new array is
  // turned into a key.
  const videoIdsKey = useMemo(() => [...videoIds].sort().join(','), [videoIds]);
  // The key captures the content, so the array only changes when the videos do.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => videoIds, [videoIdsKey]);
}
