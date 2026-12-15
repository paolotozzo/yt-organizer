import { useEffect, useMemo, useRef } from 'react';

import { fetchCurrentVideoDetails, type CurrentVideoDetails } from './currentVideoDetailsApi';

/** Lets videos arriving together, e.g. a whole list synced from another device, share requests. */
const FETCH_DELAY_MS = 1_500;

type MissingVideoDetailsFetchOptions = {
  /** Videos the device has no details for, such as ones saved on another device. */
  videoIds: readonly string[];
  isReady: boolean;
  getAccessToken: () => Promise<string>;
  /** Receives YouTube's details of the videos asked for; missing ones are private or deleted. */
  applyDetails: (
    detailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>,
    requestedVideoIds: string[],
  ) => void;
  /** What is fetched, for warnings, e.g. "saved videos". */
  description: string;
};

/**
 * Fetches YouTube's details of videos the device knows only by id, each at most once while the
 * app runs (1 quota unit per 50 videos). A failed fetch is tried again when the ids change.
 */
export function useMissingVideoDetailsFetch({
  videoIds,
  isReady,
  getAccessToken,
  applyDetails,
  description,
}: MissingVideoDetailsFetchOptions): void {
  const requestedVideoIdsRef = useRef(new Set<string>());
  const callbacksRef = useRef({ getAccessToken, applyDetails });
  const videoIdsKey = useMemo(() => [...videoIds].sort().join(','), [videoIds]);

  useEffect(() => {
    callbacksRef.current = { getAccessToken, applyDetails };
  });

  useEffect(() => {
    const videoIdsToFetch = videoIdsKey
      .split(',')
      .filter((videoId) => videoId && !requestedVideoIdsRef.current.has(videoId));

    if (!isReady || videoIdsToFetch.length === 0) {
      return;
    }

    const timer = setTimeout(() => {
      const requestedVideoIds = requestedVideoIdsRef.current;
      videoIdsToFetch.forEach((videoId) => requestedVideoIds.add(videoId));

      fetchCurrentVideoDetails(callbacksRef.current.getAccessToken, videoIdsToFetch)
        .then((detailsByVideoId) =>
          callbacksRef.current.applyDetails(detailsByVideoId, videoIdsToFetch),
        )
        .catch((error: unknown) => {
          videoIdsToFetch.forEach((videoId) => requestedVideoIds.delete(videoId));
          console.warn(`Could not fetch the details of ${description}`, error);
        });
    }, FETCH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [description, isReady, videoIdsKey]);
}
