import { useMemo } from 'react';

import { useUnfinishedVideos } from '@/features/player/WatchProgressProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';

/** Home shows the videos played last; Your list has them all. */
const MAX_CONTINUE_WATCHING_VIDEOS = 10;

/** The started, unfinished videos on Home, most recently played first. */
export function useContinueWatching(): UnfinishedVideo[] {
  const unfinishedVideos = useUnfinishedVideos();

  return useMemo(
    () => unfinishedVideos.slice(0, MAX_CONTINUE_WATCHING_VIDEOS),
    [unfinishedVideos],
  );
}
