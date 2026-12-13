import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
} from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import {
  buildEmbedPageHtml,
  parseEmbedPageMessage,
  type EmbedPageMessage,
} from '@/features/player/youtubeEmbedPage';
import type { SubtitleChoice, SubtitlesReport } from '@/features/player/videoSubtitles';
import { colors } from '@/theme/colors';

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

type EmbeddedYoutubePlayerProps = {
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

const VIDEO_ASPECT_RATIO = 16 / 9;


/**
 * YouTube asks apps that embed its player in a WebView to identify themselves through the
 * page's origin, as https://<application id>. Without it, many videos refuse to play.
 */
function buildAppOrigin(): string {
  const applicationId =
    Constants.expoConfig?.android?.package ?? Constants.expoConfig?.ios?.bundleIdentifier ?? '';
  return `https://${applicationId.toLowerCase()}`;
}

const APP_ORIGIN = buildAppOrigin();

/**
 * YouTube's own embedded player, unmodified, in a 16:9 frame. Switching `videoId` loads the
 * next video in the same player, unless the player has to move to the other host. Playback
 * pauses whenever the screen or the app goes out of sight, since YouTube doesn't allow
 * playing in the background.
 */
export function EmbeddedYoutubePlayer({ isMadeForKids, ...props }: EmbeddedYoutubePlayerProps) {
  if (isMadeForKids === null) {
    return <View style={props.isFillingScreen ? styles.fillingFrame : styles.frame} />;
  }

  // The host is fixed when the page is built, so a new host needs a new page.
  return (
    <YoutubePlayerPage
      key={isMadeForKids ? 'privacy-enhanced' : 'standard'}
      isMadeForKids={isMadeForKids}
      {...props}
    />
  );
}

type YoutubePlayerPageProps = Omit<EmbeddedYoutubePlayerProps, 'isMadeForKids'> & {
  isMadeForKids: boolean;
};

function YoutubePlayerPage({
  videoId,
  startSeconds,
  onProgress,
  onEnded,
  onError,
  onStatus,
  onSubtitles,
  isFillingScreen = false,
  showsYoutubeControls = true,
  isMadeForKids,
  ref,
}: YoutubePlayerPageProps) {
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const loadedVideoIdRef = useRef(videoId);
  // Built once: later videos load through the player API, without reloading the page.
  const [pageHtml] = useState(() =>
    buildEmbedPageHtml({
      videoId,
      startSeconds,
      origin: APP_ORIGIN,
      showsYoutubeControls,
      isPrivacyEnhanced: isMadeForKids,
    }),
  );

  const runInPage = useCallback((script: string) => {
    webViewRef.current?.injectJavaScript(`${script}; true;`);
  }, []);

  const pause = useCallback(() => runInPage('window.vidBentoPlayer.pause()'), [runInPage]);

  useImperativeHandle(
    ref,
    () => ({
      seekTo: (seconds) => runInPage(`window.vidBentoPlayer.seekTo(${Number(seconds)})`),
      seekBy: (seconds) => runInPage(`window.vidBentoPlayer.seekBy(${Number(seconds)})`),
      togglePlayback: () => runInPage('window.vidBentoPlayer.togglePlayback()'),
      setPlaybackRate: (rate) => runInPage(`window.vidBentoPlayer.setPlaybackRate(${Number(rate)})`),
      requestStatus: () => runInPage('window.vidBentoPlayer.reportStatus()'),
      requestSubtitles: () => runInPage('window.vidBentoPlayer.reportSubtitles()'),
      setSubtitles: (choice) =>
        runInPage(`window.vidBentoPlayer.setSubtitles(${JSON.stringify(choice)})`),
    }),
    [runInPage],
  );

  useEffect(() => {
    if (loadedVideoIdRef.current === videoId) {
      return;
    }

    loadedVideoIdRef.current = videoId;
    runInPage(
      `window.vidBentoPlayer.loadVideo(${JSON.stringify(videoId)}, ${Number(startSeconds)})`,
    );
    // Only a new video reloads; the start position is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, runInPage]);

  usePauseWhenOutOfSight(pause);

  function handleMessage(event: WebViewMessageEvent) {
    const message = parseEmbedPageMessage(event.nativeEvent.data);

    if (message) {
      dispatchPageMessage(message, { onProgress, onEnded, onError, onStatus, onSubtitles });
    }
  }

  return (
    <View style={isFillingScreen ? styles.fillingFrame : styles.frame}>
      <WebView
        ref={webViewRef}
        source={{ html: pageHtml, baseUrl: APP_ORIGIN }}
        originWhitelist={['*']}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={keepPlayerPageInApp}
        onOpenWindow={(event) => openOutsideApp(event.nativeEvent.targetUrl)}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        style={styles.webView}
      />
    </View>
  );
}

function dispatchPageMessage(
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
function usePauseWhenOutOfSight(pause: () => void) {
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

/**
 * The player page and YouTube's frames inside it load in the WebView. Anything the user
 * opens from the player, such as the YouTube logo, goes to the YouTube app or the browser.
 */
function keepPlayerPageInApp(request: ShouldStartLoadRequest): boolean {
  const isPlayerPage = request.url.startsWith(APP_ORIGIN) || request.url.startsWith('about:');

  if (request.isTopFrame === false || isPlayerPage) {
    return true;
  }

  openOutsideApp(request.url);
  return false;
}

function openOutsideApp(url: string) {
  Linking.openURL(url).catch((error: unknown) => {
    console.warn(`Could not open ${url}`, error);
  });
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: VIDEO_ASPECT_RATIO,
    backgroundColor: colors.videoBackdrop,
  },
  fillingFrame: {
    flex: 1,
    backgroundColor: colors.videoBackdrop,
  },
  webView: {
    flex: 1,
    backgroundColor: colors.videoBackdrop,
  },
});
