import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { BackHandler, useTVEventHandler, type TVRemoteEvent } from 'react-native';

import type {
  EmbeddedYoutubePlayerHandle,
  PlayerStatus,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import { TvPlayerStatusStore } from '@/features/player/tvPlayerStatusStore';
import { estimateCurrentPosition, moveScrubTarget } from '@/features/player/tvScrubbing';

/** The controls hide after this long without a button press while the video plays. */
const CONTROLS_HIDE_DELAY_MILLISECONDS = 5_000;
/** How often the controls ask the player for its position while shown. */
const STATUS_POLL_MILLISECONDS = 1_000;
/** While left or right is held, the target moves this often. */
const HELD_STEP_INTERVAL_MILLISECONDS = 250;
/** Quick presses add up; the video jumps once no press came for this long. */
const PRESS_SEEK_DELAY_MILLISECONDS = 700;
/** After a seek, the player's reported position catches up within this time. */
const SEEK_SETTLE_MILLISECONDS = 800;

type Scrub = { targetSeconds: number };

export type TvPlayerControls = {
  areControlsVisible: boolean;
  /**
   * The player's last reported status and, while left or right moves a target position, where
   * the video will jump to. A store, not state, so a new position renders only what shows it.
   */
  statusStore: TvPlayerStatusStore;
  /** Pass to the player's onStatus. */
  handleStatus: (status: PlayerStatus) => void;
  setIsProgressBarFocused: (isFocused: boolean) => void;
  showControls: () => void;
  togglePlayback: () => void;
  /** Jumps straight to a position, e.g. a chapter's start, showing it until the player catches up. */
  seekTo: (seconds: number) => void;
};

/**
 * The remote's control of the TV player and of the control strip below it. Any button shows the
 * strip, which hides again a few seconds after the last press while the video plays (it stays up
 * while paused or seeking). Left and right seek once the strip shows and its progress bar has the
 * focus (elsewhere they move between its buttons; with the strip hidden they only show it): each
 * press moves a target 10 seconds, a held button moves it faster, and the video jumps there on
 * release. Back hides the strip first.
 * Nothing reacts while `isEnabled` is false, e.g. while "Up next" counts down.
 */
export function useTvPlayerControls(
  playerRef: RefObject<EmbeddedYoutubePlayerHandle | null>,
  videoId: string,
  isEnabled: boolean,
): TvPlayerControls {
  const [isShown, setIsShown] = useState(false);
  const isShownRef = useRef(false);
  const [statusStore] = useState(() => new TvPlayerStatusStore());
  const scrubRef = useRef<Scrub | null>(null);
  const isProgressBarFocusedRef = useRef(false);
  const statusReceivedAtRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressSeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const clearScrubTimers = useCallback(() => {
    if (pressSeekTimerRef.current) {
      clearTimeout(pressSeekTimerRef.current);
      pressSeekTimerRef.current = null;
    }
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const setShown = useCallback((isNowShown: boolean) => {
    isShownRef.current = isNowShown;
    setIsShown(isNowShown);
  }, []);

  /**
   * The strip asks for the position only while it shows, so its last report is as old as the
   * strip was hidden. Until the next report arrives, it shows where playback must be by now.
   */
  const showEstimatedPosition = useCallback(() => {
    const { status } = statusStore.getSnapshot();
    if (!status?.isPlaying) {
      return;
    }

    const now = Date.now();
    const estimatedSeconds = estimateCurrentPosition(
      status.positionSeconds,
      statusReceivedAtRef.current,
      now,
      status.isPlaying,
      status.playbackRate,
    );
    statusReceivedAtRef.current = now;
    statusStore.setStatus({
      ...status,
      positionSeconds: Math.min(estimatedSeconds, status.durationSeconds),
    });
  }, [statusStore]);

  /** Shows the strip and restarts its hide timer, which only runs while the video plays. */
  const showControls = useCallback(() => {
    clearHideTimer();
    if (!isShownRef.current) {
      showEstimatedPosition();
    }
    setShown(true);
    hideTimerRef.current = setTimeout(() => {
      const isPaused = statusStore.getSnapshot().status?.isPlaying === false;
      if (!isPaused && !scrubRef.current) {
        setShown(false);
      }
    }, CONTROLS_HIDE_DELAY_MILLISECONDS);
  }, [clearHideTimer, setShown, showEstimatedPosition, statusStore]);

  const hideControls = useCallback(() => {
    clearHideTimer();
    setShown(false);
  }, [clearHideTimer, setShown]);

  useEffect(
    () => () => {
      clearHideTimer();
      clearScrubTimers();
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
      }
    },
    [clearHideTimer, clearScrubTimers],
  );

  // A status from the previous video must not show on the next one.
  useEffect(() => statusStore.reset(), [statusStore, videoId]);

  const handleStatus = useCallback(
    (nextStatus: PlayerStatus) => {
      if (nextStatus.videoId !== videoId) {
        return;
      }
      statusReceivedAtRef.current = Date.now();
      statusStore.setStatus(nextStatus);
    },
    [statusStore, videoId],
  );

  const areControlsVisible = isShown && isEnabled;

  useEffect(() => {
    if (!areControlsVisible) {
      return;
    }

    playerRef.current?.requestStatus();
    const pollTimer = setInterval(
      () => playerRef.current?.requestStatus(),
      STATUS_POLL_MILLISECONDS,
    );
    return () => clearInterval(pollTimer);
  }, [areControlsVisible, playerRef]);

  const togglePlayback = useCallback(() => {
    playerRef.current?.togglePlayback();
    showControls();
  }, [playerRef, showControls]);

  /** Moves the target one step from where it is (or from the playing position). */
  const stepScrub = useCallback(
    (direction: 1 | -1, heldRepeats: number) => {
      const { status } = statusStore.getSnapshot();
      const startSeconds =
        scrubRef.current?.targetSeconds ??
        (status
          ? estimateCurrentPosition(
              status.positionSeconds,
              statusReceivedAtRef.current,
              Date.now(),
              status.isPlaying,
              status.playbackRate,
            )
          : 0);
      const targetSeconds = moveScrubTarget(
        startSeconds,
        direction,
        heldRepeats,
        status?.durationSeconds ?? 0,
      );

      scrubRef.current = { targetSeconds };
      statusStore.setScrubTarget(targetSeconds);
      showControls();
    },
    [showControls, statusStore],
  );

  /** Jumps to the target, and keeps showing it until the player has caught up. */
  const commitScrub = useCallback(() => {
    clearScrubTimers();
    const scrub = scrubRef.current;
    if (!scrub) {
      return;
    }

    scrubRef.current = null;
    playerRef.current?.seekTo(scrub.targetSeconds);
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = setTimeout(() => {
      statusStore.setScrubTarget(null);
      playerRef.current?.requestStatus();
    }, SEEK_SETTLE_MILLISECONDS);
    showControls();
  }, [clearScrubTimers, playerRef, showControls, statusStore]);

  const seekTo = useCallback(
    (seconds: number) => {
      scrubRef.current = { targetSeconds: seconds };
      statusStore.setScrubTarget(seconds);
      commitScrub();
    },
    [commitScrub, statusStore],
  );

  /** A short press: one step, and the jump once the presses stop. */
  const pressSeek = useCallback(
    (direction: 1 | -1) => {
      stepScrub(direction, 0);
      if (pressSeekTimerRef.current) {
        clearTimeout(pressSeekTimerRef.current);
      }
      pressSeekTimerRef.current = setTimeout(commitScrub, PRESS_SEEK_DELAY_MILLISECONDS);
    },
    [commitScrub, stepScrub],
  );

  /** A held button: steps that grow the longer it's held, and the jump on release. */
  const startHoldSeek = useCallback(
    (direction: 1 | -1) => {
      clearScrubTimers();
      let heldRepeats = 0;
      stepScrub(direction, heldRepeats);
      holdTimerRef.current = setInterval(() => {
        heldRepeats += 1;
        stepScrub(direction, heldRepeats);
      }, HELD_STEP_INTERVAL_MILLISECONDS);
    },
    [clearScrubTimers, stepScrub],
  );

  /**
   * react-native-tvos reports a short press only when it's released ("right", key up), and a
   * held button as "longRight" once when the hold starts (key down) and once on release (key up).
   */
  const handleRemoteEvent = useCallback(
    (event: TVRemoteEvent) => {
      if (!isEnabled) {
        return;
      }

      const isHoldStart = Number(event.eventKeyAction) === 0;
      const press = getSeekPress(event.eventType);

      // As in YouTube's TV app, left and right first only bring up the strip; they seek once it
      // shows and its progress bar has the focus. Rewind and fast-forward always seek.
      if (press !== null && !press.isMediaKey && !isShown) {
        if (!isHoldStart) {
          showControls();
        }
        return;
      }

      if (press !== null && (isProgressBarFocusedRef.current || press.isMediaKey)) {
        if (!press.isHeld) {
          pressSeek(press.direction);
        } else if (isHoldStart) {
          startHoldSeek(press.direction);
        } else {
          commitScrub();
        }
        return;
      }

      if (isHoldStart) {
        return;
      }

      if (event.eventType === 'playPause') {
        togglePlayback();
      } else {
        // Any other button, including select (handled by the focused view), keeps the strip up.
        showControls();
      }
    },
    [commitScrub, isEnabled, isShown, pressSeek, showControls, startHoldSeek, togglePlayback],
  );

  useTVEventHandler(handleRemoteEvent);

  useEffect(() => {
    if (!areControlsVisible) {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      hideControls();
      return true;
    });
    return () => subscription.remove();
  }, [areControlsVisible, hideControls]);

  const setIsProgressBarFocused = useCallback((isFocused: boolean) => {
    isProgressBarFocusedRef.current = isFocused;
  }, []);

  return {
    areControlsVisible,
    statusStore,
    handleStatus,
    setIsProgressBarFocused,
    showControls,
    togglePlayback,
    seekTo,
  };
}

type SeekPress = { direction: 1 | -1; isHeld: boolean; isMediaKey: boolean };

const SEEK_PRESSES: Readonly<Record<string, SeekPress>> = {
  right: { direction: 1, isHeld: false, isMediaKey: false },
  left: { direction: -1, isHeld: false, isMediaKey: false },
  longRight: { direction: 1, isHeld: true, isMediaKey: false },
  longLeft: { direction: -1, isHeld: true, isMediaKey: false },
  // The remote's rewind and fast-forward keys always seek, wherever the focus is.
  fastForward: { direction: 1, isHeld: false, isMediaKey: true },
  rewind: { direction: -1, isHeld: false, isMediaKey: true },
  longFastForward: { direction: 1, isHeld: true, isMediaKey: true },
  longRewind: { direction: -1, isHeld: true, isMediaKey: true },
};

function getSeekPress(eventType: string): SeekPress | null {
  return SEEK_PRESSES[eventType] ?? null;
}
