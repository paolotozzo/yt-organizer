import { buildEmbedPageHtml } from './youtubeEmbedPage';

/**
 * The web app runs the phone app's player page (youtubeEmbedPage.ts) in an iframe of its own
 * origin. These are the pieces both web players share: the bridge that passes the page's
 * messages to the app window, and the commands the page offers on `window.vidBentoPlayer`.
 */

/** The commands the player page offers on `window.vidBentoPlayer` (see youtubeEmbedPage.ts). */
export type PlayerPageCommands = {
  pause: () => void;
  togglePlayback: () => void;
  seekTo: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  loadVideo: (videoId: string, startSeconds: number) => void;
  reportStatus: () => void;
  reportSubtitles: () => void;
  setSubtitles: (choice: unknown) => void;
  setMuted: (isMuted: boolean) => void;
  getPlaybackPosition: () => {
    positionSeconds: number;
    durationSeconds: number;
  } | null;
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
export function buildFramePageHtml(options: Parameters<typeof buildEmbedPageHtml>[0]): string {
  return buildEmbedPageHtml(options).replace('<body>', `<body>\n${MESSAGE_BRIDGE_SCRIPT}`);
}

/** The page's commands, once it has set up its player; null before that. */
export function getPlayerPageCommands(frame: HTMLIFrameElement | null): PlayerPageCommands | null {
  const pageWindow = frame?.contentWindow as PlayerPageWindow | null | undefined;
  return pageWindow?.vidBentoPlayer ?? null;
}

/** The text of a message from the player page in `frame`, or null for any other message. */
export function readFramePageMessage(
  event: MessageEvent,
  frame: HTMLIFrameElement | null,
): string | null {
  const isFromThisPage =
    frame !== null &&
    event.source === frame.contentWindow &&
    event.origin === window.location.origin &&
    isPageMessage(event.data);

  return isFromThisPage ? event.data.data : null;
}

function isPageMessage(data: unknown): data is { source: string; data: string } {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === PAGE_MESSAGE_SOURCE &&
    typeof (data as { data?: unknown }).data === 'string'
  );
}

/** Lets the frame fill its box, with YouTube's player page inside. */
export const FRAME_ELEMENT_STYLE = {
  width: '100%',
  height: '100%',
  border: 'none',
  display: 'block',
} as const;

/** What the player's frame may do: start on its own, and go full screen. */
export const FRAME_PERMISSIONS = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
