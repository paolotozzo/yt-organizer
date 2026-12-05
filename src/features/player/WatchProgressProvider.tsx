import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';
import { refreshStoredVideoDetails } from '@/features/videos/storedVideoDetailsRefresh';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useDailyMaintenance } from '@/utils/useDailyMaintenance';
import { usePersistedReducer } from '@/utils/usePersistedReducer';

import type { QueuedVideo } from './WatchQueueProvider';
import {
  createEmptyWatchProgressLibrary,
  listUnfinishedVideos,
  markVideoWatched,
  recordWatchPosition,
  rememberVideoDetails,
  removeFromContinueWatching,
  type UnfinishedVideo,
  type WatchProgress,
  type WatchProgressLibrary,
} from './watchProgress';
import {
  applyRefreshedWatchedVideoDetails,
  expireWatchedVideoDetails,
  findWatchedVideoIdsToRefresh,
} from './watchProgressRetention';
import { loadWatchProgressLibrary, saveWatchProgressLibrary } from './watchProgressStorage';

type WatchProgressAction =
  | { type: 'libraryLoaded'; library: WatchProgressLibrary }
  | {
      type: 'positionRecorded';
      videoId: string;
      positionSeconds: number;
      durationSeconds: number;
      now: number;
    }
  | { type: 'videoEnded'; videoId: string; now: number }
  | { type: 'videoOpened'; video: QueuedVideo; now: number }
  | { type: 'removedFromContinueWatching'; videoId: string; now: number }
  | {
      type: 'videoDetailsRefreshed';
      currentDetailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>;
      requestedVideoIds: string[];
      now: number;
    }
  | { type: 'expiredDetailsDropped'; now: number };

type WatchProgressContextValue = {
  isLoaded: boolean;
  getProgress: (videoId: string) => WatchProgress | undefined;
  recordPosition: (videoId: string, positionSeconds: number, durationSeconds: number) => void;
  markWatched: (videoId: string) => void;
  /** Keeps what the player shows about a video, for "Continue watching". Stable. */
  rememberVideo: (video: QueuedVideo) => void;
  library: WatchProgressLibrary;
  /** Hides a video from "Continue watching" until it is played again. */
  removeFromContinueWatching: (videoId: string) => void;
};

const WatchProgressContext = createContext<WatchProgressContextValue | null>(null);

function watchProgressReducer(
  library: WatchProgressLibrary,
  action: WatchProgressAction,
): WatchProgressLibrary {
  switch (action.type) {
    case 'libraryLoaded':
      return action.library;
    case 'positionRecorded':
      return recordWatchPosition(
        library,
        action.videoId,
        action.positionSeconds,
        action.durationSeconds,
        action.now,
      );
    case 'videoEnded':
      return markVideoWatched(library, action.videoId, action.now);
    case 'videoOpened':
      return rememberVideoDetails(library, action.video, action.now);
    case 'removedFromContinueWatching':
      return removeFromContinueWatching(library, action.videoId, action.now);
    case 'videoDetailsRefreshed':
      return applyRefreshedWatchedVideoDetails(
        library,
        action.currentDetailsByVideoId,
        action.requestedVideoIds,
        action.now,
      );
    case 'expiredDetailsDropped':
      return expireWatchedVideoDetails(library, action.now);
  }
}

function restoreWatchProgress(library: WatchProgressLibrary): WatchProgressAction {
  return { type: 'libraryLoaded', library };
}

/** How far the user got in each video, kept on the device and shared by every screen. */
export function WatchProgressProvider({ userId, children }: PropsWithChildren<{ userId: string }>) {
  const {
    state: library,
    isLoaded,
    dispatch,
  } = usePersistedReducer({
    storageKey: userId,
    reducer: watchProgressReducer,
    createInitialState: createEmptyWatchProgressLibrary,
    createRestoredAction: restoreWatchProgress,
    loadState: loadWatchProgressLibrary,
    saveState: saveWatchProgressLibrary,
    description: 'watch progress',
  });
  const { getAccessToken } = useAuth();

  // YouTube's details of each played video are fetched again before they turn 30 days old.
  useDailyMaintenance(
    () =>
      refreshStoredVideoDetails({
        videoIdsToRefresh: findWatchedVideoIdsToRefresh(library, Date.now()),
        getAccessToken,
        applyRefresh: (currentDetailsByVideoId, requestedVideoIds) =>
          dispatch({
            type: 'videoDetailsRefreshed',
            currentDetailsByVideoId,
            requestedVideoIds,
            now: Date.now(),
          }),
        dropExpiredDetails: () => dispatch({ type: 'expiredDetailsDropped', now: Date.now() }),
        description: 'watched videos',
      }),
    isLoaded,
  );

  // Stable, so the player can call it from an effect without running it on every change.
  const rememberVideo = useCallback(
    (video: QueuedVideo) => {
      if (isLoaded) {
        dispatch({ type: 'videoOpened', video, now: Date.now() });
      }
    },
    [dispatch, isLoaded],
  );

  const contextValue = useMemo<WatchProgressContextValue>(
    () => ({
      isLoaded,
      getProgress: (videoId) => library.progressByVideoId[videoId],
      // Changes made before the stored record arrives would be overwritten by it, so wait.
      recordPosition: (videoId, positionSeconds, durationSeconds) => {
        if (isLoaded) {
          dispatch({
            type: 'positionRecorded',
            videoId,
            positionSeconds,
            durationSeconds,
            now: Date.now(),
          });
        }
      },
      markWatched: (videoId) => {
        if (isLoaded) {
          dispatch({ type: 'videoEnded', videoId, now: Date.now() });
        }
      },
      rememberVideo,
      library,
      removeFromContinueWatching: (videoId) => {
        if (isLoaded) {
          dispatch({ type: 'removedFromContinueWatching', videoId, now: Date.now() });
        }
      },
    }),
    [dispatch, isLoaded, library, rememberVideo],
  );

  return (
    <WatchProgressContext.Provider value={contextValue}>{children}</WatchProgressContext.Provider>
  );
}

export function useWatchProgress(): WatchProgressContextValue {
  const contextValue = useContext(WatchProgressContext);

  if (!contextValue) {
    throw new Error('useWatchProgress must be used inside a WatchProgressProvider.');
  }

  return contextValue;
}

/** Started, unfinished videos played in the last 30 days, most recently played first. */
export function useUnfinishedVideos(): UnfinishedVideo[] {
  const { library } = useWatchProgress();
  const now = useCurrentTime();

  return useMemo(() => listUnfinishedVideos(library, now), [library, now]);
}
