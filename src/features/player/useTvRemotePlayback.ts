import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useTVEventHandler, type TVRemoteEvent } from 'react-native';

import type {
  EmbeddedYoutubePlayerHandle,
  PlayerStatus,
} from '@/features/player/components/EmbeddedYoutubePlayer';
import {
  areControlsShown,
  controlsShownUntilAfterPlaybackChange,
  controlsShownUntilAfterTap,
} from '@/features/player/youtubeControlsVisibility';

/** How far the remote's left and right buttons jump in the video. */
const REMOTE_SEEK_SECONDS = 10;

/**
 * Lets the tap that reveals the controls land before playback toggles: a tap and a pause sent
 * together left the video playing on the Chromecast.
 */
const TOGGLE_AFTER_TAP_MILLISECONDS = 200;

export type TvRemotePlayback = {
  /** Pass to the player's onStatus. */
  handleStatus: (status: PlayerStatus) => void;
  /** Select on the focused view over the player. */
  togglePlayback: () => void;
};

/**
 * Drives the TV player from the remote. Every button press brings up YouTube's own controls
 * (by tapping the player, see revealYoutubeControls) unless they already show; left/right and
 * rewind/fast-forward jump 10 seconds, select and play/pause toggle playback. Back is left to
 * navigation. Nothing reacts while `isEnabled` is false, e.g. while "Up next" counts down.
 */
export function useTvRemotePlayback(
  playerRef: RefObject<EmbeddedYoutubePlayerHandle | null>,
  isEnabled: boolean,
): TvRemotePlayback {
  const isPlayingRef = useRef(true);
  const controlsShownUntilRef = useRef(0);
  const toggleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (toggleTimerRef.current) {
        clearTimeout(toggleTimerRef.current);
      }
    },
    [],
  );

  const handleStatus = useCallback((status: PlayerStatus) => {
    if (status.isPlaying !== isPlayingRef.current) {
      controlsShownUntilRef.current = controlsShownUntilAfterPlaybackChange(
        controlsShownUntilRef.current,
        Date.now(),
        status.isPlaying,
      );
    }
    isPlayingRef.current = status.isPlaying;
  }, []);

  /** Taps the player if its controls are believed hidden; returns whether it tapped. */
  const revealControls = useCallback((): boolean => {
    const now = Date.now();

    if (areControlsShown(controlsShownUntilRef.current, now)) {
      return false;
    }

    controlsShownUntilRef.current = controlsShownUntilAfterTap(now, isPlayingRef.current);
    playerRef.current?.revealYoutubeControls();
    return true;
  }, [playerRef]);

  const togglePlayback = useCallback(() => {
    if (!revealControls()) {
      playerRef.current?.togglePlayback();
      return;
    }

    if (toggleTimerRef.current) {
      clearTimeout(toggleTimerRef.current);
    }
    toggleTimerRef.current = setTimeout(
      () => playerRef.current?.togglePlayback(),
      TOGGLE_AFTER_TAP_MILLISECONDS,
    );
  }, [playerRef, revealControls]);

  const seekBy = useCallback(
    (seconds: number) => {
      revealControls();
      playerRef.current?.seekBy(seconds);
    },
    [playerRef, revealControls],
  );

  const handleRemoteEvent = useCallback(
    (event: TVRemoteEvent) => {
      if (!isEnabled || isKeyDown(event)) {
        return;
      }

      switch (event.eventType) {
        case 'playPause':
          togglePlayback();
          break;
        case 'left':
        case 'rewind':
          seekBy(-REMOTE_SEEK_SECONDS);
          break;
        case 'right':
        case 'fastForward':
          seekBy(REMOTE_SEEK_SECONDS);
          break;
        case 'up':
        case 'down':
          revealControls();
          break;
        // Select runs the focused view's onPress, which toggles playback.
      }
    },
    [isEnabled, revealControls, seekBy, togglePlayback],
  );

  useTVEventHandler(handleRemoteEvent);

  return { handleStatus, togglePlayback };
}

/** Android TV reports each press twice (key down and key up); only the key up counts. */
function isKeyDown(event: TVRemoteEvent): boolean {
  return event.eventKeyAction !== undefined && Number(event.eventKeyAction) === 0;
}
