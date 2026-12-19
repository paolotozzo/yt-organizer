import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { buildEmbedPageHtml, parseEmbedPageMessage } from '@/features/player/youtubeEmbedPage';
import { colors } from '@/theme/colors';

import {
  dispatchPageMessage,
  playerFrameStyles,
  usePauseWhenOutOfSight,
  type EmbeddedYoutubePlayerProps,
} from './embeddedYoutubePlayerContract';

export type {
  EmbeddedYoutubePlayerHandle,
  PlayerStatus,
} from './embeddedYoutubePlayerContract';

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
    return (
      <View
        style={props.isFillingScreen ? playerFrameStyles.fillingFrame : playerFrameStyles.frame}
      />
    );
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
    <View style={isFillingScreen ? playerFrameStyles.fillingFrame : playerFrameStyles.frame}>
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
  webView: {
    flex: 1,
    backgroundColor: colors.videoBackdrop,
  },
});
