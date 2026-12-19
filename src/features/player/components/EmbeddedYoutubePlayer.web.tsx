import {
  createElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { View } from 'react-native';

import { buildEmbedPageHtml, parseEmbedPageMessage } from '@/features/player/youtubeEmbedPage';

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

/** The commands the player page offers on `window.vidBentoPlayer` (see youtubeEmbedPage.ts). */
type PlayerPageCommands = {
  pause: () => void;
  togglePlayback: () => void;
  seekTo: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  loadVideo: (videoId: string, startSeconds: number) => void;
  reportStatus: () => void;
  reportSubtitles: () => void;
  setSubtitles: (choice: unknown) => void;
};

type PlayerPageWindow = Window & { vidBentoPlayer?: PlayerPageCommands };

/**
 * Tag on the page's messages, so the app tells them from YouTube's own, which reach the same
 * window from the player's frame inside the page.
 */
const PAGE_MESSAGE_SOURCE = 'vidbento-player-page';

/**
 * The page the phone app loads in a WebView talks to the app through
 * `window.ReactNativeWebView`. On the web it runs in an iframe of the app's own origin, and this
 * stand-in passes its messages to the app window instead.
 */
const MESSAGE_BRIDGE_SCRIPT = `<script>
  window.ReactNativeWebView = {
    postMessage: function (data) {
      window.parent.postMessage({ source: '${PAGE_MESSAGE_SOURCE}', data: data }, window.origin);
    },
  };
</script>`;

/** The page for an iframe: the phone app's player page with the message bridge in front. */
function buildFramePageHtml(options: Parameters<typeof buildEmbedPageHtml>[0]): string {
  return buildEmbedPageHtml(options).replace('<body>', `<body>\n${MESSAGE_BRIDGE_SCRIPT}`);
}

/**
 * The web version of the embedded player: YouTube's own IFrame player, unmodified, in a 16:9
 * frame. It runs the same player page as the phone app, in an iframe whose origin is the web
 * app's, which is the origin YouTube is told. Playback pauses when the screen or the tab goes
 * out of sight, since YouTube doesn't allow playing in the background.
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
    <YoutubePlayerFrame
      key={isMadeForKids ? 'privacy-enhanced' : 'standard'}
      isMadeForKids={isMadeForKids}
      {...props}
    />
  );
}

type YoutubePlayerFrameProps = Omit<EmbeddedYoutubePlayerProps, 'isMadeForKids'> & {
  isMadeForKids: boolean;
};

function YoutubePlayerFrame({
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
}: YoutubePlayerFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const loadedVideoIdRef = useRef(videoId);
  // Built once: later videos load through the player API, without reloading the page.
  const [pageHtml] = useState(() =>
    buildFramePageHtml({
      videoId,
      startSeconds,
      origin: window.location.origin,
      showsYoutubeControls,
      isPrivacyEnhanced: isMadeForKids,
    }),
  );

  /** Runs a command once the page has set up its player; earlier commands are dropped. */
  const runInPage = useCallback((command: (player: PlayerPageCommands) => void) => {
    const pageWindow = frameRef.current?.contentWindow as PlayerPageWindow | null | undefined;

    if (pageWindow?.vidBentoPlayer) {
      command(pageWindow.vidBentoPlayer);
    }
  }, []);

  const pause = useCallback(() => runInPage((player) => player.pause()), [runInPage]);

  useImperativeHandle(
    ref,
    () => ({
      seekTo: (seconds) => runInPage((player) => player.seekTo(seconds)),
      seekBy: (seconds) => runInPage((player) => player.seekBy(seconds)),
      togglePlayback: () => runInPage((player) => player.togglePlayback()),
      setPlaybackRate: (rate) => runInPage((player) => player.setPlaybackRate(rate)),
      requestStatus: () => runInPage((player) => player.reportStatus()),
      requestSubtitles: () => runInPage((player) => player.reportSubtitles()),
      setSubtitles: (choice) => runInPage((player) => player.setSubtitles(choice)),
    }),
    [runInPage],
  );

  useEffect(() => {
    if (loadedVideoIdRef.current === videoId) {
      return;
    }

    loadedVideoIdRef.current = videoId;
    runInPage((player) => player.loadVideo(videoId, startSeconds));
    // Only a new video reloads; the start position is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, runInPage]);

  useEffect(() => {
    function handleWindowMessage(event: MessageEvent) {
      const isFromThisPage =
        event.source === frameRef.current?.contentWindow &&
        event.origin === window.location.origin &&
        isPageMessage(event.data);

      if (!isFromThisPage) {
        return;
      }

      const message = parseEmbedPageMessage(event.data.data);

      if (message) {
        dispatchPageMessage(message, { onProgress, onEnded, onError, onStatus, onSubtitles });
      }
    }

    window.addEventListener('message', handleWindowMessage);
    return () => window.removeEventListener('message', handleWindowMessage);
  }, [onProgress, onEnded, onError, onStatus, onSubtitles]);

  usePauseWhenOutOfSight(pause);

  return (
    <View style={isFillingScreen ? playerFrameStyles.fillingFrame : playerFrameStyles.frame}>
      {createElement('iframe', {
        ref: frameRef,
        srcDoc: pageHtml,
        title: 'YouTube video player',
        allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
        allowFullScreen: true,
        style: FRAME_ELEMENT_STYLE,
      })}
    </View>
  );
}

function isPageMessage(data: unknown): data is { source: string; data: string } {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === PAGE_MESSAGE_SOURCE &&
    typeof (data as { data?: unknown }).data === 'string'
  );
}

const FRAME_ELEMENT_STYLE = {
  width: '100%',
  height: '100%',
  border: 'none',
  display: 'block',
} as const;
