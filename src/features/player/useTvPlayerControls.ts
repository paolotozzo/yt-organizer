import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { BackHandler, useTVEventHandler, type TVRemoteEvent } from 'react-native';

import type {
  EmbeddedYoutubePlayerHandle,
  PlayerStatus,
} from '@/features/player/components/EmbeddedYoutubePlayer';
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
  status: PlayerStatus | null;
  /** While left or right moves a target position, the position the video will jump to. */
  scrubTargetSeconds: number | null;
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
  const [status, setStatus] = useState<PlayerStatus | null>(null);
  const [scrubTargetSeconds, setScrubTargetSeconds] = useState<number | null>(null);
  const scrubRef = useRef<Scrub | null>(null);
  const isProgressBarFocusedRef = useRef(false);
  const statusRef = useRef<PlayerStatus | null>(null);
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

  /** Shows the strip and restarts its hide timer, which only runs while the video plays. */
  const showControls = useCallback(() => {
    clearHideTimer();
    setIsShown(true);
    hideTimerRef.current = setTimeout(() => {
      const isPaused = statusRef.current?.isPlaying === false;
      if (!isPaused && !scrubRef.current) {
        setIsShown(false);
      }
    }, CONTROLS_HIDE_DELAY_MILLISECONDS);
  }, [clearHideTimer]);

  const hideControls = useCallback(() => {
    clearHideTimer();
    setIsShown(false);
  }, [clearHideTimer]);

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
  const handleStatus = useCallback(
    (nextStatus: PlayerStatus) => {
      if (nextStatus.videoId !== videoId) {
        return;
      }
      statusRef.current = nextStatus;
      statusReceivedAtRef.current = Date.now();
      setStatus(nextStatus);
    },
    [videoId],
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
      const status = statusRef.current;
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
        statusRef.current?.durationSeconds ?? 0,
      );

      scrubRef.current = { targetSeconds };
      setScrubTargetSeconds(targetSeconds);
      showControls();
    },
    [showControls],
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
      setScrubTargetSeconds(null);
      playerRef.current?.requestStatus();
    }, SEEK_SETTLE_MILLISECONDS);
    showControls();
  }, [clearScrubTimers, playerRef, showControls]);

  const seekTo = useCallback(
    (seconds: number) => {
      scrubRef.current = { targetSeconds: seconds };
      setScrubTargetSeconds(seconds);
      commitScrub();
    },
    [commitScrub],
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
    status,
    scrubTargetSeconds,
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
