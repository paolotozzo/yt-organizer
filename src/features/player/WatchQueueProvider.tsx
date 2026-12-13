import { router } from 'expo-router';
import { createContext, useCallback, useContext, useState, type PropsWithChildren } from 'react';

import type { ChannelVideo } from '@/features/videos/channelVideo';

/** A video with enough of its channel to show it on the player screen without asking YouTube. */
export type QueuedVideo = ChannelVideo & {
  channelId: string;
  channelTitle: string;
  channelThumbnailUrl: string | null;
};

type PlayVideo = (videoId: string, queue: QueuedVideo[]) => void;

// Two contexts, so that the lists, which only start videos, don't all render again each time a
// video opens and the queue changes.
const WatchQueueContext = createContext<QueuedVideo[] | null>(null);
const PlayVideoContext = createContext<PlayVideo | null>(null);

/**
 * Remembers which list the playing video came from (a channel's uploads, a saved list), so
 * "Up next" can follow it with no extra request. It lives in memory only.
 */
export function WatchQueueProvider({ children }: PropsWithChildren) {
  const [queue, setQueue] = useState<QueuedVideo[]>([]);

  const playVideo = useCallback<PlayVideo>((videoId, nextQueue) => {
    setQueue(nextQueue);
    router.push({ pathname: '/watch/[videoId]', params: { videoId } });
  }, []);

  return (
    <PlayVideoContext.Provider value={playVideo}>
      <WatchQueueContext.Provider value={queue}>{children}</WatchQueueContext.Provider>
    </PlayVideoContext.Provider>
  );
}

/** The list the current video was opened from, in its order; it feeds "Up next". */
export function useWatchQueue(): QueuedVideo[] {
  const queue = useContext(WatchQueueContext);

  if (!queue) {
    throw new Error('useWatchQueue must be used inside a WatchQueueProvider.');
  }

  return queue;
}

/** Opens the player screen on one video of a list, keeping the list as the queue. Stable. */
export function usePlayVideo(): PlayVideo {
  const playVideo = useContext(PlayVideoContext);

  if (!playVideo) {
    throw new Error('usePlayVideo must be used inside a WatchQueueProvider.');
  }

  return playVideo;
}
