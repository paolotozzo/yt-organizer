import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * The first video of each channel's Videos tab when the person last saw it, for this run of the
 * app. Kept in memory only: after a restart, the videos cached on the device are the ones seen.
 */
const seenFirstVideoIdByChannelId = new Map<string, string>();

const NO_NEW_VIDEO_IDS: ReadonlySet<string> = new Set();

/**
 * The videos of a channel's Videos tab that are new to the person: those above the first video
 * they saw before (or the first shown when the page opened), such as uploads that arrive while
 * it is open. Leaving the page counts everything it showed as seen.
 */
export function useNewVideoIds(
  channelId: string,
  videos: readonly { videoId: string }[] | null,
): ReadonlySet<string> {
  const firstVideoId = videos?.[0]?.videoId ?? null;
  const [seenFirstVideoId, setSeenFirstVideoId] = useState<string | null>(null);
  const latestFirstVideoIdRef = useRef(firstVideoId);

  // Taken once, when the first videos show.
  if (seenFirstVideoId === null && firstVideoId !== null) {
    setSeenFirstVideoId(seenFirstVideoIdByChannelId.get(channelId) ?? firstVideoId);
  }

  useEffect(() => {
    latestFirstVideoIdRef.current = firstVideoId;
  }, [firstVideoId]);

  useEffect(
    () => () => {
      if (latestFirstVideoIdRef.current !== null) {
        seenFirstVideoIdByChannelId.set(channelId, latestFirstVideoIdRef.current);
      }
    },
    [channelId],
  );

  return useMemo(() => {
    const seenIndex = videos?.findIndex((video) => video.videoId === seenFirstVideoId) ?? -1;

    // Not among those loaded, e.g. seen long ago: nothing is marked rather than everything.
    return seenIndex <= 0 || !videos
      ? NO_NEW_VIDEO_IDS
      : new Set(videos.slice(0, seenIndex).map((video) => video.videoId));
  }, [seenFirstVideoId, videos]);
}
