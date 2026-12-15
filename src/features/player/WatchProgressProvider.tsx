import { useFocusEffect } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';
import { refreshStoredVideoDetails } from '@/features/videos/storedVideoDetailsRefresh';
import { useMissingVideoDetailsFetch } from '@/features/videos/useMissingVideoDetailsFetch';
import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useDailyMaintenance } from '@/utils/useDailyMaintenance';
import type { HeldBackActions } from '@/utils/usePersistedReducer';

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
import { createWatchProgressCloudAdapter } from './watchProgressCloud';
import {
  addMissingWatchedVideoDetails,
  applyRefreshedWatchedVideoDetails,
  expireWatchedVideoDetails,
  findWatchedVideoIdsMissingDetails,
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
      isPlaying: boolean;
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
  | {
      type: 'missingDetailsFetched';
      detailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>;
      now: number;
    }
  | { type: 'expiredDetailsDropped'; now: number };

type WatchProgressContextValue = {
  isLoaded: boolean;
  /**
   * The progress the screens show. It leaves out what the open player has reported so far (see
   * PLAYER_REPORTS), and it is a new function whenever that progress changes.
   */
  getProgress: (videoId: string) => WatchProgress | undefined;
  /** The progress including what the open player has reported so far. Stable. */
  getLatestProgress: (videoId: string) => WatchProgress | undefined;
  /**
   * Positions reported while playing are saved at most every 30 seconds; a position reported
   * as playback pauses is saved at once.
   */
  recordPosition: (
    videoId: string,
    positionSeconds: number,
    durationSeconds: number,
    isPlaying?: boolean,
  ) => void;
  /** Saves what the player reported and shows it on the other screens. Stable. */
  releasePlayerReports: () => void;
  markWatched: (videoId: string) => void;
  /** Keeps what the player shows about a video, for "Continue watching". Stable. */
  rememberVideo: (video: QueuedVideo) => void;
  /** What the screens show; like `getProgress`, without the open player's reports so far. */
  library: WatchProgressLibrary;
  /** Hides a video from "Continue watching" until it is played again. */
  removeFromContinueWatching: (videoId: string) => void;
};

/** The latest progress of every video, for components that follow a single video. Stable. */
type LatestWatchProgressStore = {
  getProgress: (videoId: string) => WatchProgress | undefined;
  subscribe: (listener: () => void) => () => void;
};

const WatchProgressContext = createContext<WatchProgressContextValue | null>(null);
const LatestWatchProgressContext = createContext<LatestWatchProgressStore | null>(null);

/**
 * Progress arrives every 5 seconds during playback, and each save writes the whole library (up
 * to 200 videos), which is slow on a low-memory TV. Positions while playing are saved this often.
 */
const PLAYING_POSITION_SAVE_INTERVAL_MS = 30_000;

/**
 * What the open player reports: the video it opened and where playback is. The screens under
 * the player would all render again for each report (about 1,200 components every 5 seconds on
 * the TV, half a second of work), unseen. So the reports wait until the player closes or the
 * video ends; only the progress bars of that one video follow them live.
 */
const PLAYER_REPORTS: HeldBackActions<WatchProgressAction> = {
  isHeldBack: (action) => action.type === 'positionRecorded' || action.type === 'videoOpened',
  canSaveLater: (action) => action.type === 'positionRecorded' && action.isPlaying,
  saveDelayMs: PLAYING_POSITION_SAVE_INTERVAL_MS,
};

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
    case 'missingDetailsFetched':
      return addMissingWatchedVideoDetails(library, action.detailsByVideoId, action.now);
    case 'expiredDetailsDropped':
      return expireWatchedVideoDetails(library, action.now);
  }
}

const WATCH_PROGRESS_CLOUD_ADAPTER = createWatchProgressCloudAdapter<WatchProgressAction>();

function restoreWatchProgress(library: WatchProgressLibrary): WatchProgressAction {
  return { type: 'libraryLoaded', library };
}

/**
 * How far the user got in each video, kept on the device, synced with the account's other
 * devices and shared by every screen.
 */
export function WatchProgressProvider({ userId, children }: PropsWithChildren<{ userId: string }>) {
  const {
    state: library,
    isLoaded,
    dispatch,
    getLatestState,
    subscribeToLatestState,
    releaseHeldBackActions,
  } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: watchProgressReducer,
    createInitialState: createEmptyWatchProgressLibrary,
    createRestoredAction: restoreWatchProgress,
    loadState: loadWatchProgressLibrary,
    saveState: saveWatchProgressLibrary,
    description: 'watch progress',
    heldBackActions: PLAYER_REPORTS,
    cloud: WATCH_PROGRESS_CLOUD_ADAPTER,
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

  // Videos played on another device arrive without details; this device fetches its own.
  const now = useCurrentTime();
  const videoIdsMissingDetails = useMemo(
    () => findWatchedVideoIdsMissingDetails(library, now),
    [library, now],
  );
  useMissingVideoDetailsFetch({
    videoIds: videoIdsMissingDetails,
    isReady: isLoaded,
    getAccessToken,
    applyDetails: (detailsByVideoId) =>
      dispatch({ type: 'missingDetailsFetched', detailsByVideoId, now: Date.now() }),
    description: 'videos played on another device',
  });

  // Stable, so the player can call it from an effect without running it on every change.
  const rememberVideo = useCallback(
    (video: QueuedVideo) => {
      if (isLoaded) {
        dispatch({ type: 'videoOpened', video, now: Date.now() });
      }
    },
    [dispatch, isLoaded],
  );

  const getLatestProgress = useCallback(
    (videoId: string) => getLatestState().progressByVideoId[videoId],
    [getLatestState],
  );
  const latestProgressStore = useMemo<LatestWatchProgressStore>(
    () => ({ getProgress: getLatestProgress, subscribe: subscribeToLatestState }),
    [getLatestProgress, subscribeToLatestState],
  );

  const contextValue = useMemo<WatchProgressContextValue>(
    () => ({
      isLoaded,
      getProgress: (videoId) => library.progressByVideoId[videoId],
      getLatestProgress,
      // Changes made before the stored record arrives would be overwritten by it, so wait.
      recordPosition: (videoId, positionSeconds, durationSeconds, isPlaying = false) => {
        if (isLoaded) {
          dispatch({
            type: 'positionRecorded',
            videoId,
            positionSeconds,
            durationSeconds,
            isPlaying,
            now: Date.now(),
          });
        }
      },
      releasePlayerReports: releaseHeldBackActions,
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
    [dispatch, getLatestProgress, isLoaded, library, releaseHeldBackActions, rememberVideo],
  );

  return (
    <LatestWatchProgressContext.Provider value={latestProgressStore}>
      <WatchProgressContext.Provider value={contextValue}>{children}</WatchProgressContext.Provider>
    </LatestWatchProgressContext.Provider>
  );
}

export function useWatchProgress(): WatchProgressContextValue {
  const contextValue = useContext(WatchProgressContext);

  if (!contextValue) {
    throw new Error('useWatchProgress must be used inside a WatchProgressProvider.');
  }

  return contextValue;
}

/**
 * One video's latest progress, including what the open player has reported so far. The
 * component renders again only when that video's progress changes, not for any other video.
 */
export function useLatestVideoProgress(videoId: string): WatchProgress | undefined {
  const store = useContext(LatestWatchProgressContext);

  if (!store) {
    throw new Error('useLatestVideoProgress must be used inside a WatchProgressProvider.');
  }

  return useSyncExternalStore(store.subscribe, () => store.getProgress(videoId));
}

/**
 * Saves what the player reported, and shows it on the other screens, when the player screen
 * loses focus or closes.
 */
export function useReleasePlayerReportsOnBlur(): void {
  const { releasePlayerReports } = useWatchProgress();

  useFocusEffect(useCallback(() => releasePlayerReports, [releasePlayerReports]));
}

/** Started, unfinished videos played in the last 30 days, most recently played first. */
export function useUnfinishedVideos(): UnfinishedVideo[] {
  const { library } = useWatchProgress();
  const now = useCurrentTime();

  return useMemo(() => listUnfinishedVideos(library, now), [library, now]);
}
