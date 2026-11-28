import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';

import { usePersistedReducer } from '@/utils/usePersistedReducer';

import {
  createEmptyWatchProgressLibrary,
  markVideoWatched,
  recordWatchPosition,
  type WatchProgress,
  type WatchProgressLibrary,
} from './watchProgress';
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
  | { type: 'videoEnded'; videoId: string; now: number };

type WatchProgressContextValue = {
  isLoaded: boolean;
  getProgress: (videoId: string) => WatchProgress | undefined;
  recordPosition: (videoId: string, positionSeconds: number, durationSeconds: number) => void;
  markWatched: (videoId: string) => void;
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
    }),
    [dispatch, isLoaded, library],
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
