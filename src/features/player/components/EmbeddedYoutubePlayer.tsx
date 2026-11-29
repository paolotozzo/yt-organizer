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
import { AppState, findNodeHandle, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { tapView } from '@/features/player/tvPlayerTap';
import {
  buildEmbedPageHtml,
  parseEmbedPageMessage,
  type EmbedPageMessage,
} from '@/features/player/youtubeEmbedPage';
import { colors } from '@/theme/colors';

export type EmbeddedYoutubePlayerHandle = {
  seekTo: (seconds: number) => void;
  /** Moves forward (positive) or back (negative) from the current position, e.g. from a TV remote. */
  seekBy: (seconds: number) => void;
  togglePlayback: () => void;
  /**
   * TV: taps the player where it shows nothing, which brings up YouTube's own controls (title,
   * progress bar, times); they appear only on a tap, and a remote can't tap.
   */
  revealYoutubeControls: () => void;
};

export type PlayerStatus = {
  videoId: string;
  positionSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
};

type EmbeddedYoutubePlayerProps = {
  videoId: string;
  /** Where playback starts, for the first video and for each video switched to. */
  startSeconds: number;
  onProgress: (videoId: string, positionSeconds: number, durationSeconds: number) => void;
  onEnded: (videoId: string) => void;
  onError: (errorCode: number) => void;
  /** Called with the playback status whenever playback starts, pauses or buffers. */
  onStatus?: (status: PlayerStatus) => void;
  /** Takes all the space it is given instead of a 16:9 frame, e.g. in landscape. */
  isFillingScreen?: boolean;
  ref?: Ref<EmbeddedYoutubePlayerHandle>;
};

const VIDEO_ASPECT_RATIO = 16 / 9;

/**
 * Where a tap reveals YouTube's controls without pressing one: left of the play button and
 * below the title, which is empty in both regular videos and Shorts.
 */
const EMPTY_PLAYER_SPOT = { xFraction: 0.25, yFraction: 0.4 };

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
 * next video in the same player. Playback pauses whenever the screen or the app goes out of
 * sight, since YouTube doesn't allow playing in the background.
 */
export function EmbeddedYoutubePlayer({
  videoId,
  startSeconds,
  onProgress,
  onEnded,
  onError,
  onStatus,
  isFillingScreen = false,
  ref,
}: EmbeddedYoutubePlayerProps) {
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  // The WebView's ref is an imperative handle with no native view; taps go to this host frame,
  // which passes them on to the WebView inside it.
  const frameRef = useRef<ComponentRef<typeof View>>(null);
  const loadedVideoIdRef = useRef(videoId);
  // Built once: later videos load through the player API, without reloading the page.
  const [pageHtml] = useState(() =>
    buildEmbedPageHtml({ videoId, startSeconds, origin: APP_ORIGIN }),
  );

  const runInPage = useCallback((script: string) => {
    webViewRef.current?.injectJavaScript(`${script}; true;`);
  }, []);

  const pause = useCallback(() => runInPage('window.channelDesk.pause()'), [runInPage]);

  useImperativeHandle(
    ref,
    () => ({
      seekTo: (seconds) => runInPage(`window.channelDesk.seekTo(${Number(seconds)})`),
      seekBy: (seconds) => runInPage(`window.channelDesk.seekBy(${Number(seconds)})`),
      togglePlayback: () => runInPage('window.channelDesk.togglePlayback()'),
      revealYoutubeControls: () => {
        const frameTag = findNodeHandle(frameRef.current);
        if (frameTag) {
          tapView(frameTag, EMPTY_PLAYER_SPOT.xFraction, EMPTY_PLAYER_SPOT.yFraction).catch(
            (error: unknown) => console.warn('Could not reveal the player controls', error),
          );
        }
      },
    }),
    [runInPage],
  );

  useEffect(() => {
    if (loadedVideoIdRef.current === videoId) {
      return;
    }

    loadedVideoIdRef.current = videoId;
    runInPage(
      `window.channelDesk.loadVideo(${JSON.stringify(videoId)}, ${Number(startSeconds)})`,
    );
    // Only a new video reloads; the start position is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, runInPage]);

  usePauseWhenOutOfSight(pause);

  function handleMessage(event: WebViewMessageEvent) {
    const message = parseEmbedPageMessage(event.nativeEvent.data);

    if (message) {
      dispatchPageMessage(message, { onProgress, onEnded, onError, onStatus });
    }
  }

  return (
    <View
      ref={frameRef}
      collapsable={false}
      style={isFillingScreen ? styles.fillingFrame : styles.frame}
    >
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
  handlers: Pick<EmbeddedYoutubePlayerProps, 'onProgress' | 'onEnded' | 'onError' | 'onStatus'>,
) {
  switch (message.type) {
    case 'progress':
      handlers.onProgress(message.videoId, message.positionSeconds, message.durationSeconds);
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
