import {
  createElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { View } from 'react-native';

import { parseEmbedPageMessage } from '@/features/player/youtubeEmbedPage';
import {
  buildFramePageHtml,
  FRAME_ELEMENT_STYLE,
  FRAME_PERMISSIONS,
  getPlayerPageCommands,
  readFramePageMessage,
  type PlayerPageCommands,
} from '@/features/player/youtubeFramePage';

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
    const commands = getPlayerPageCommands(frameRef.current);

    if (commands) {
      command(commands);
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
      const pageMessage = readFramePageMessage(event, frameRef.current);
      const message = pageMessage === null ? null : parseEmbedPageMessage(pageMessage);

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
        allow: FRAME_PERMISSIONS,
        allowFullScreen: true,
        style: FRAME_ELEMENT_STYLE,
      })}
    </View>
  );
}
