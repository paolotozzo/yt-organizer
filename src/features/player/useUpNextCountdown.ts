import { useCallback, useEffect, useState } from 'react';

/** How long "Up next" waits after a video ends before playing the next one. */
export const UP_NEXT_COUNTDOWN_SECONDS = 5;
const TICK_MILLISECONDS = 1000;

export type UpNextCountdown = {
  /** Seconds until the next video plays, or null when no countdown is running. */
  secondsLeft: number | null;
  /** Starts counting down, if there is a next video. */
  start: () => void;
  cancel: () => void;
};

/**
 * A short countdown that plays the next video of the list once the current one ends, so a
 * list plays through on its own while the user can still stop it. Switching to another
 * video, by any means, cancels a running countdown.
 */
export function useUpNextCountdown(
  currentVideoId: string,
  nextVideoId: string | null,
  playVideo: (videoId: string) => void,
): UpNextCountdown {
  const [countdown, setCountdown] = useState<{ videoId: string; secondsLeft: number } | null>(
    null,
  );
  // A countdown belongs to the video that ended; any other video shows none.
  const secondsLeft = countdown?.videoId === currentVideoId ? countdown.secondsLeft : null;

  useEffect(() => {
    if (secondsLeft === null || nextVideoId === null) {
      return;
    }

    const timeout = setTimeout(() => {
      if (secondsLeft <= 1) {
        setCountdown(null);
        playVideo(nextVideoId);
      } else {
        setCountdown({ videoId: currentVideoId, secondsLeft: secondsLeft - 1 });
      }
    }, TICK_MILLISECONDS);
    return () => clearTimeout(timeout);
  }, [currentVideoId, nextVideoId, playVideo, secondsLeft]);

  const start = useCallback(() => {
    if (nextVideoId !== null) {
      setCountdown({ videoId: currentVideoId, secondsLeft: UP_NEXT_COUNTDOWN_SECONDS });
    }
  }, [currentVideoId, nextVideoId]);

  const cancel = useCallback(() => setCountdown(null), []);

  return { secondsLeft: nextVideoId === null ? null : secondsLeft, start, cancel };
}
