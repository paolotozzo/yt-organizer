import { router } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import type { ChannelVideo } from '@/features/videos/channelVideo';

/** A video with enough of its channel to show it on the player screen without asking YouTube. */
export type QueuedVideo = ChannelVideo & {
  channelId: string;
  channelTitle: string;
  channelThumbnailUrl: string | null;
};

type WatchQueueContextValue = {
  /** The list the current video was opened from, in its order; it feeds "Up next". */
  queue: QueuedVideo[];
  /** Opens the player screen on one video of a list, keeping the list as the queue. */
  playVideo: (videoId: string, queue: QueuedVideo[]) => void;
};

const WatchQueueContext = createContext<WatchQueueContextValue | null>(null);

/**
 * Remembers which list the playing video came from (a channel's uploads, a saved list), so
 * "Up next" can follow it with no extra request. It lives in memory only.
 */
export function WatchQueueProvider({ children }: PropsWithChildren) {
  const [queue, setQueue] = useState<QueuedVideo[]>([]);

  const playVideo = useCallback((videoId: string, nextQueue: QueuedVideo[]) => {
    setQueue(nextQueue);
    router.push({ pathname: '/watch/[videoId]', params: { videoId } });
  }, []);

  const contextValue = useMemo(() => ({ queue, playVideo }), [playVideo, queue]);

  return <WatchQueueContext.Provider value={contextValue}>{children}</WatchQueueContext.Provider>;
}

export function useWatchQueue(): WatchQueueContextValue {
  const contextValue = useContext(WatchQueueContext);

  if (!contextValue) {
    throw new Error('useWatchQueue must be used inside a WatchQueueProvider.');
  }

  return contextValue;
}
