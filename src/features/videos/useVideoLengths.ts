import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';

import {
  findVideoIdsWithoutLength,
  fromStoredVideoLength,
  type VideoLengthRecord,
} from './videoLengthCache';
import type { VideoLengthAndShape } from './videoLengthsApi';
import { fetchMissingVideoLengths, readStoredVideoLengths } from './videoLengthStore';

const NO_LENGTHS: ReadonlyMap<string, VideoLengthAndShape> = new Map();

export type VideoLengths = {
  lengthsByVideoId: ReadonlyMap<string, VideoLengthAndShape>;
  /** True once stored lengths were read and any missing ones were fetched or failed. */
  isSettled: boolean;
};

/**
 * The lengths and shapes of the given videos, which the free RSS feeds leave out. Stored ones
 * show at once; only videos never seen before are asked from YouTube, 50 per quota unit. Until
 * a length arrives, or if YouTube can't be reached, the video has no entry.
 */
export function useVideoLengths(userId: string, videoIds: readonly string[]): VideoLengths {
  const { getAccessToken } = useAuth();
  const stableVideoIds = useStableVideoIds(videoIds);
  const [record, setRecord] = useState<VideoLengthRecord | null>(null);
  const [settledVideoIds, setSettledVideoIds] = useState<readonly string[] | null>(null);

  useEffect(() => {
    let isCurrent = true;

    async function loadLengths() {
      const storedRecord = await readStoredVideoLengths(userId);

      if (isCurrent) {
        setRecord(storedRecord);
      }

      if (findVideoIdsWithoutLength(storedRecord, stableVideoIds).length > 0) {
        try {
          const updatedRecord = await fetchMissingVideoLengths(
            userId,
            stableVideoIds,
            getAccessToken,
          );

          if (isCurrent) {
            setRecord(updatedRecord);
          }
        } catch (error) {
          console.warn('Could not fetch video lengths; they stay unknown for now', error);
        }
      }

      if (isCurrent) {
        setSettledVideoIds(stableVideoIds);
      }
    }

    if (userId && stableVideoIds.length > 0) {
      loadLengths();
    }

    return () => {
      isCurrent = false;
    };
  }, [getAccessToken, stableVideoIds, userId]);

  const lengthsByVideoId = useMemo(
    () =>
      record
        ? new Map(
            Object.entries(record).map(([videoId, storedLength]) => [
              videoId,
              fromStoredVideoLength(storedLength),
            ]),
          )
        : NO_LENGTHS,
    [record],
  );

  return {
    lengthsByVideoId,
    isSettled: stableVideoIds.length === 0 || settledVideoIds === stableVideoIds,
  };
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
