import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { fetchVideoDurations } from '@/features/videos/videoDurationsApi';
import { youtubeCacheEntryNames } from '@/features/youtube/youtubeCachePolicy';
import { readCachedEntry, writeCachedEntry } from '@/features/youtube/youtubeDataCache';

import {
  findVideoIdsWithoutDuration,
  isVideoDurationRecord,
  mergeVideoDurations,
  type VideoDurationRecord,
} from './videoDurationCache';

const NO_DURATIONS: ReadonlyMap<string, number | null> = new Map();

export type VideoDurations = {
  durationSecondsByVideoId: ReadonlyMap<string, number | null>;
  /** True once stored lengths were read and any missing ones were fetched or failed. */
  isSettled: boolean;
};

/**
 * The lengths of the given videos, which the free RSS feeds leave out. Stored lengths show at
 * once; only videos never seen before are asked from YouTube, 50 per quota unit. Until a
 * length arrives, or if YouTube can't be reached, the video has no entry and the plan
 * estimates it.
 */
export function useVideoDurations(
  userId: string,
  videoIds: readonly string[],
): VideoDurations {
  const { getAccessToken } = useAuth();
  const stableVideoIds = useStableVideoIds(videoIds);
  const [record, setRecord] = useState<VideoDurationRecord | null>(null);
  const [settledVideoIds, setSettledVideoIds] = useState<readonly string[] | null>(null);

  useEffect(() => {
    let isCurrent = true;

    async function loadDurations() {
      const cachedEntry = await readCachedEntry(
        userId,
        youtubeCacheEntryNames.videoDurations,
        isVideoDurationRecord,
      );
      const cachedRecord = cachedEntry?.value ?? {};

      if (isCurrent) {
        setRecord(cachedRecord);
      }

      const missingVideoIds = findVideoIdsWithoutDuration(cachedRecord, stableVideoIds);

      if (missingVideoIds.length === 0) {
        if (isCurrent) {
          setSettledVideoIds(stableVideoIds);
        }
        return;
      }

      try {
        const fetchedDurations = await fetchVideoDurations(await getAccessToken(), missingVideoIds);
        const mergedRecord = mergeVideoDurations(cachedRecord, fetchedDurations, stableVideoIds);
        await writeCachedEntry(userId, youtubeCacheEntryNames.videoDurations, mergedRecord);

        if (isCurrent) {
          setRecord(mergedRecord);
        }
      } catch (error) {
        console.warn('Could not fetch video lengths; the plan keeps estimating them', error);
      }

      if (isCurrent) {
        setSettledVideoIds(stableVideoIds);
      }
    }

    if (userId && stableVideoIds.length > 0) {
      loadDurations();
    }

    return () => {
      isCurrent = false;
    };
  }, [getAccessToken, stableVideoIds, userId]);

  const durationSecondsByVideoId = useMemo(
    () => (record ? new Map(Object.entries(record)) : NO_DURATIONS),
    [record],
  );

  return {
    durationSecondsByVideoId,
    isSettled: stableVideoIds.length === 0 || settledVideoIds === stableVideoIds,
  };
}

/** The same array for as long as the same videos are asked for, in any order. */
function useStableVideoIds(videoIds: readonly string[]): readonly string[] {
  const videoIdsKey = [...videoIds].sort().join(',');
  // The key captures the content, so the array only changes when the videos do.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => videoIds, [videoIdsKey]);
}
