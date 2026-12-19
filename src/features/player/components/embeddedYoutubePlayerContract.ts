import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type Ref } from 'react';
import { AppState, StyleSheet } from 'react-native';

import type { EmbedPageMessage } from '@/features/player/youtubeEmbedPage';
import type { SubtitleChoice, SubtitlesReport } from '@/features/player/videoSubtitles';
import { colors } from '@/theme/colors';

/**
 * What the embedded YouTube player offers the screens, whatever hosts it: a WebView on phones
 * and TVs (EmbeddedYoutubePlayer.tsx) or an iframe on the web (EmbeddedYoutubePlayer.web.tsx).
 */

export type EmbeddedYoutubePlayerHandle = {
  seekTo: (seconds: number) => void;
  /** Moves forward (positive) or back (negative) from the current position, e.g. from a TV remote. */
  seekBy: (seconds: number) => void;
  togglePlayback: () => void;
  setPlaybackRate: (rate: number) => void;
  /** Asks the page for its playback status, which arrives through onStatus. */
  requestStatus: () => void;
  /** Asks the page which subtitles the video has, which arrive through onSubtitles. */
  requestSubtitles: () => void;
  /** Shows subtitles in a language, or none for null. */
  setSubtitles: (choice: SubtitleChoice | null) => void;
};

export type PlayerStatus = {
  videoId: string;
  positionSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
  playbackRate: number;
};

export type EmbeddedYoutubePlayerProps = {
  videoId: string;
  /** Where playback starts, for the first video and for each video switched to. */
  startSeconds: number;
  onProgress: (
    videoId: string,
    positionSeconds: number,
    durationSeconds: number,
    isPlaying: boolean,
  ) => void;
  onEnded: (videoId: string) => void;
  onError: (errorCode: number) => void;
  /** Called with the playback status when asked for and whenever playback starts or pauses. */
  onStatus?: (status: PlayerStatus) => void;
  /** Called with the video's subtitles when asked for and whenever the app changes them. */
  onSubtitles?: (report: SubtitlesReport) => void;
  /** Takes all the space it is given instead of a 16:9 frame, e.g. in landscape. */
  isFillingScreen?: boolean;
  /** False hides YouTube's own controls, when the app shows its own (the TV control strip). */
  showsYoutubeControls?: boolean;
  /**
   * Made for Kids videos play from YouTube's privacy-enhanced host, without tracking. Moving
   * between a kids video and another one reloads the player on the other host. Null while the
   * status is being looked up: the frame stays empty, since the host can't be chosen yet.
   */
  isMadeForKids: boolean | null;
  ref?: Ref<EmbeddedYoutubePlayerHandle>;
};

export const VIDEO_ASPECT_RATIO = 16 / 9;

/** Passes a message from the player page to the handler it is for. */
export function dispatchPageMessage(
  message: EmbedPageMessage,
  handlers: Pick<
    EmbeddedYoutubePlayerProps,
    'onProgress' | 'onEnded' | 'onError' | 'onStatus' | 'onSubtitles'
  >,
) {
  switch (message.type) {
    case 'progress':
      handlers.onProgress(
        message.videoId,
        message.positionSeconds,
        message.durationSeconds,
        message.isPlaying,
      );
      break;
    case 'ended':
      if (message.videoId) {
        handlers.onEnded(message.videoId);
      }
      break;
    case 'error':
      handlers.onError(message.errorCode);
      break;
    case 'status':
      handlers.onStatus?.(message);
      break;
    case 'subtitles':
      handlers.onSubtitles?.(message);
      break;
    case 'ready':
      break;
  }
}

/** Pauses when the user leaves the screen (it stays mounted under the next one) or the app. */
export function usePauseWhenOutOfSight(pause: () => void) {
  useFocusEffect(useCallback(() => pause, [pause]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') {
        pause();
      }
    });

    return () => subscription.remove();
  }, [pause]);
}

export const playerFrameStyles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: VIDEO_ASPECT_RATIO,
    backgroundColor: colors.videoBackdrop,
  },
  fillingFrame: {
    flex: 1,
    backgroundColor: colors.videoBackdrop,
  },
});
