import { usePathname } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { handOffPreviewPosition } from '@/features/player/previewHandoff';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { getResumePositionSeconds } from '@/features/player/watchProgress';
import { parseEmbedPageMessage } from '@/features/player/youtubeEmbedPage';
import {
  buildFramePageHtml,
  FRAME_ELEMENT_STYLE,
  FRAME_PERMISSIONS,
  getPlayerPageCommands,
  readFramePageMessage,
} from '@/features/player/youtubeFramePage';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

import type {
  PreviewThumbnailRef,
  VideoHoverPreviewHandlers,
  VideoHoverPreviewTarget,
} from './videoHoverPreviewContract';

export type { VideoHoverPreviewTarget } from './videoHoverPreviewContract';

/** How long the mouse rests on a thumbnail before its preview starts, so passing over doesn't. */
const HOVER_DELAY_MILLISECONDS = 700;
/** YouTube requires embedded players of at least 200 × 200 px; 16:9 at this width is 216 tall. */
const PREVIEW_MIN_WIDTH = 384;
/** The preview grows a little past its thumbnail, as YouTube's own do. */
const PREVIEW_GROWTH = 1.15;
const VIDEO_ASPECT_RATIO = 16 / 9;
/** About how tall the title and buttons under the video are, to keep the panel on screen. */
const CAPTION_HEIGHT_ESTIMATE = 76;
const WINDOW_MARGIN = 8;
/** Under this, the preview has barely started, and the player starts as it would anyway. */
const MIN_HANDOFF_SECONDS = 1;
/** Above the app's screens and its own floating menus. */
const PREVIEW_LAYER = 1000;

type ActivePreview = {
  target: VideoHoverPreviewTarget;
  /** The screen the preview started on; it isn't shown on any other. */
  pathname: string;
  /** The hovered thumbnail's box in the window when the preview started. */
  anchor: DOMRect;
  startSeconds: number;
};

type HoverPreviewControls = {
  schedule: (target: VideoHoverPreviewTarget, readAnchor: () => DOMRect | null) => void;
  cancel: (videoId: string) => void;
};

/** Null outside the desktop layout, where cards preview nothing. */
const HoverPreviewContext = createContext<HoverPreviewControls | null>(null);

/**
 * Plays a short, muted preview of a video when the mouse rests on its thumbnail, like YouTube's
 * website does, in the web app's desktop layout. The preview is YouTube's own embedded player,
 * unmodified and uncovered, in a panel a little larger than the thumbnail, since YouTube's
 * players must be at least 200 × 200 px. Only one plays at a time, as YouTube requires.
 * Clicking the title opens the video where the preview got to. It uses no API quota.
 */
export function VideoHoverPreviewProvider({ children }: { children: ReactNode }) {
  const { isDesktop } = useDesktopLayout();
  const { getLatestProgress } = useWatchProgress();
  const pathname = usePathname();
  const [activePreview, setActivePreview] = useState<ActivePreview | null>(null);
  const scheduledRef = useRef<{
    videoId: string;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const close = useCallback(() => setActivePreview(null), []);

  const clearScheduled = useCallback(() => {
    if (scheduledRef.current) {
      clearTimeout(scheduledRef.current.timer);
      scheduledRef.current = null;
    }
  }, []);

  const schedule = useCallback(
    (target: VideoHoverPreviewTarget, readAnchor: () => DOMRect | null) => {
      clearScheduled();
      const timer = setTimeout(() => {
        scheduledRef.current = null;
        const anchor = readAnchor();

        if (anchor) {
          const startSeconds = getResumePositionSeconds(getLatestProgress(target.videoId));
          setActivePreview({ target, pathname, anchor, startSeconds });
        }
      }, HOVER_DELAY_MILLISECONDS);
      scheduledRef.current = { videoId: target.videoId, timer };
    },
    [clearScheduled, getLatestProgress, pathname],
  );

  const cancel = useCallback(
    (videoId: string) => {
      if (scheduledRef.current?.videoId === videoId) {
        clearScheduled();
      }
    },
    [clearScheduled],
  );

  useEffect(() => clearScheduled, [clearScheduled]);

  // Another screen, or a window narrowed to the phone layout, hides the preview.
  const visiblePreview = isDesktop && activePreview?.pathname === pathname ? activePreview : null;

  const controls = useMemo(
    () => (isDesktop ? { schedule, cancel } : null),
    [isDesktop, schedule, cancel],
  );

  return (
    <HoverPreviewContext.Provider value={controls}>
      {children}
      {visiblePreview ? (
        // A new video gets a new player page, so a second player never starts beside the first.
        <FloatingPreview
          key={visiblePreview.target.videoId}
          preview={visiblePreview}
          onClose={close}
        />
      ) : null}
    </HoverPreviewContext.Provider>
  );
}

const NO_PREVIEW: VideoHoverPreviewHandlers = {};

/**
 * Lets a card preview its video: give it the thumbnail's ref, and put the handlers on the card.
 * Pass null for a video that can't play here, such as an upcoming premiere.
 */
export function useVideoHoverPreview(
  target: VideoHoverPreviewTarget | null,
  thumbnailRef: PreviewThumbnailRef,
): VideoHoverPreviewHandlers {
  const controls = useContext(HoverPreviewContext);

  if (!controls || !target) {
    return NO_PREVIEW;
  }

  return {
    onHoverIn: () => controls.schedule(target, () => readWindowBox(thumbnailRef.current)),
    onHoverOut: () => controls.cancel(target.videoId),
  };
}

/** On the web, a View is a DOM element, which can tell where it is in the window. */
function readWindowBox(view: ComponentRef<typeof View> | null): DOMRect | null {
  const element = view as unknown as HTMLElement | null;
  return element?.getBoundingClientRect ? element.getBoundingClientRect() : null;
}

type FloatingPreviewProps = {
  preview: ActivePreview;
  onClose: () => void;
};

function FloatingPreview({ preview, onClose }: FloatingPreviewProps) {
  const { t } = useTranslation();
  const { target, anchor, startSeconds } = preview;
  const panelRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [isMuted, setIsMuted] = useState(true);
  // Built once; the preview always uses the privacy-enhanced host, since it is shown before
  // anyone has checked whether the video is Made for Kids (developer policies III.E.4.j).
  const [pageHtml] = useState(() =>
    buildFramePageHtml({
      videoId: target.videoId,
      startSeconds,
      origin: window.location.origin,
      showsYoutubeControls: false,
      isPrivacyEnhanced: true,
      isMuted: true,
    }),
  );
  const box = placePreview(anchor, window.innerWidth, window.innerHeight);

  useCloseWhenPointerLeaves(panelRef, anchor, onClose);
  useCloseOnPlayerError(frameRef, onClose);

  const openVideo = () => {
    const position = getPlayerPageCommands(frameRef.current)?.getPlaybackPosition();

    if (position && position.positionSeconds >= MIN_HANDOFF_SECONDS) {
      handOffPreviewPosition(target.videoId, Math.floor(position.positionSeconds));
    }

    onClose();
    target.onOpen();
  };

  const toggleSound = () => {
    getPlayerPageCommands(frameRef.current)?.setMuted(!isMuted);
    setIsMuted(!isMuted);
  };

  // Fixed to the window, drawn after the screens so it floats over them.
  return (
    <div
      ref={panelRef}
      style={{
        position: 'fixed',
        left: box.left,
        top: box.top,
        width: box.width,
        zIndex: PREVIEW_LAYER,
      }}
    >
      <View style={styles.panel}>
        <View style={styles.video}>
          <iframe
            ref={frameRef}
            srcDoc={pageHtml}
            title="YouTube video player"
            allow={FRAME_PERMISSIONS}
            style={FRAME_ELEMENT_STYLE}
          />
        </View>
        <View style={styles.caption}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('videos.previewOpen', { title: target.title })}
            accessibilityHint={t('videos.previewOpenHint')}
            onPress={openVideo}
            style={(state) => [styles.texts, isHovered(state) && styles.hoveredTexts]}
          >
            <Text style={styles.title} numberOfLines={2}>
              {target.title}
            </Text>
            <Text style={styles.details} numberOfLines={1}>
              {target.details}
            </Text>
          </Pressable>
          <IconButton
            iconName={isMuted ? 'volume-off' : 'volume-high'}
            size={20}
            accessibilityLabel={isMuted ? t('videos.previewUnmute') : t('videos.previewMute')}
            onPress={toggleSound}
            style={styles.captionButton}
          />
          <IconButton
            iconName="play-circle"
            size={28}
            color={colors.accent}
            accessibilityLabel={t('videos.previewWatch')}
            onPress={openVideo}
            style={styles.captionButton}
          />
        </View>
      </View>
    </div>
  );
}

/**
 * Where the panel goes: centered on the thumbnail, a little larger and at least YouTube's
 * minimum player size, kept inside the window.
 */
function placePreview(anchor: DOMRect, windowWidth: number, windowHeight: number) {
  const width = Math.max(PREVIEW_MIN_WIDTH, anchor.width * PREVIEW_GROWTH);
  const videoHeight = width / VIDEO_ASPECT_RATIO;
  const centeredLeft = anchor.left + anchor.width / 2 - width / 2;
  const centeredTop = anchor.top + anchor.height / 2 - videoHeight / 2;

  return {
    width,
    left: clamp(centeredLeft, WINDOW_MARGIN, windowWidth - width - WINDOW_MARGIN),
    top: clamp(
      centeredTop,
      WINDOW_MARGIN,
      windowHeight - videoHeight - CAPTION_HEIGHT_ESTIMATE - WINDOW_MARGIN,
    ),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Ends the preview once the mouse leaves both the panel and the thumbnail, or the page scrolls,
 * resizes or goes out of sight, or Escape is pressed. The page hears no mouse moves while the
 * mouse is over the player, which is its own page, so moves are only checked on the app's page.
 */
function useCloseWhenPointerLeaves(
  panelRef: RefObject<HTMLDivElement | null>,
  anchor: DOMRect,
  onClose: () => void,
) {
  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      const panelBox = panelRef.current?.getBoundingClientRect();
      const isOverPreview =
        isPointInside(anchor, event) || (panelBox !== undefined && isPointInside(panelBox, event));

      if (!isOverPreview) {
        onClose();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        onClose();
      }
    }

    // Scrolling happens inside the screens' own boxes, which only a capturing listener hears.
    const scrollOptions = { capture: true, passive: true } as const;
    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('scroll', onClose, scrollOptions);
    window.addEventListener('resize', onClose);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('scroll', onClose, scrollOptions);
      window.removeEventListener('resize', onClose);
    };
  }, [panelRef, anchor, onClose]);
}

function isPointInside(box: DOMRect, point: { clientX: number; clientY: number }): boolean {
  return (
    point.clientX >= box.left &&
    point.clientX <= box.right &&
    point.clientY >= box.top &&
    point.clientY <= box.bottom
  );
}

/** A video that can't play here (embedding refused, removed) just closes its preview. */
function useCloseOnPlayerError(frameRef: RefObject<HTMLIFrameElement | null>, onClose: () => void) {
  useEffect(() => {
    function handleWindowMessage(event: MessageEvent) {
      const pageMessage = readFramePageMessage(event, frameRef.current);
      const message = pageMessage === null ? null : parseEmbedPageMessage(pageMessage);

      if (message?.type === 'error') {
        onClose();
      }
    }

    window.addEventListener('message', handleWindowMessage);
    return () => window.removeEventListener('message', handleWindowMessage);
  }, [frameRef, onClose]);
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
  },
  video: {
    width: '100%',
    aspectRatio: VIDEO_ASPECT_RATIO,
    backgroundColor: colors.videoBackdrop,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
    padding: spacing.small,
  },
  texts: {
    flex: 1,
    gap: 2,
    paddingVertical: spacing.extraSmall,
    paddingHorizontal: spacing.small,
    borderRadius: 8,
  },
  hoveredTexts: {
    backgroundColor: colors.surfaceHovered,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  details: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  captionButton: {
    minWidth: 36,
    minHeight: 36,
  },
});
