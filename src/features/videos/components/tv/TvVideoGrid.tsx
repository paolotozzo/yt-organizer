import { useCallback, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';

import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvGrid } from '@/components/tv/TvGrid';
import { usePlayVideo, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { TvVideoCard } from './TvVideoCard';

/** Videos a row in a full-width TV grid; their width follows the screen (see TvGrid). */
export const TV_VIDEO_GRID_COLUMNS = 4;

export type TvVideoGridProps = {
  videos: QueuedVideo[];
  emptyMessage: string;
  /** Scrolls with the grid, above the videos. */
  header?: ReactElement;
  /** Scrolls with the grid, below the videos. */
  footer?: ReactElement | null;
  /**
   * Moves the focus to the first video once it shows. Off for a grid opened from tabs above
   * it, so the focus stays on the tabs.
   */
  focusesFirstVideo?: boolean;
  /** Space beside the grid; less than the screen margin when it sits beside the side menu. */
  horizontalPadding?: number;
  /** Called with the first video's view, e.g. to make it a focus destination. */
  onFirstVideoView?: (view: TvFocusableView | null) => void;
  onEndReached?: () => void;
  /** Videos marked "New", which fade in when they arrive in an open grid. */
  newVideoIds?: ReadonlySet<string>;
};

/** A grid of videos for the remote. Selecting one plays it, with all of them as "Up next". */
export function TvVideoGrid({
  videos,
  emptyMessage,
  header,
  footer,
  focusesFirstVideo = true,
  horizontalPadding = tvSpacing.screenHorizontal,
  onFirstVideoView,
  onEndReached,
  newVideoIds = NO_VIDEO_IDS,
}: TvVideoGridProps) {
  const now = useCurrentTime();
  const playVideo = usePlayVideo();
  const openVideo = useCallback(
    (videoId: string) => playVideo(videoId, videos),
    [playVideo, videos],
  );

  return (
    <TvGrid
      items={videos}
      columns={TV_VIDEO_GRID_COLUMNS}
      horizontalPadding={horizontalPadding}
      renderItem={(video, index, itemWidth) => (
        <TvArrivingVideo videoId={video.videoId} isNew={newVideoIds.has(video.videoId)}>
          <TvVideoCard
            video={video}
            now={now}
            onPress={openVideo}
            width={itemWidth}
            hasTVPreferredFocus={focusesFirstVideo && index === 0}
            viewRef={index === 0 ? onFirstVideoView : undefined}
            isNew={newVideoIds.has(video.videoId)}
          />
        </TvArrivingVideo>
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text style={styles.emptyMessage}>{emptyMessage}</Text>}
      ListFooterComponent={footer}
      onEndReached={onEndReached}
    />
  );
}

const NO_VIDEO_IDS: ReadonlySet<string> = new Set();

const ARRIVAL_MILLISECONDS = 360;
const SHIFT_MILLISECONDS = 240;
/** How far a new video slides in from, the way the grid moves when videos arrive at its start. */
const ARRIVAL_OFFSET = -24;

type TvArrivingVideoProps = {
  videoId: string;
  isNew: boolean;
  children: ReactElement;
};

/**
 * A grid cell that eases in the video it gets in place of another: the grid's cells keep their
 * place (see TvGrid), so videos arriving at the start show as each cell's video changing. A new
 * video slides and fades in; one moved along by them fades back in, so the change reads as the
 * grid making room rather than a sudden swap. Native, so the JavaScript thread stays free.
 */
function TvArrivingVideo({ videoId, isNew, children }: TvArrivingVideoProps) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));
  const shownVideoIdRef = useRef(videoId);

  // Before the frame that shows the new video, so it never flashes in at full opacity.
  useLayoutEffect(() => {
    if (shownVideoIdRef.current === videoId) {
      return;
    }

    shownVideoIdRef.current = videoId;
    opacity.setValue(isNew ? 0 : 0.35);
    translateX.setValue(isNew ? ARRIVAL_OFFSET : 0);
    const duration = isNew ? ARRIVAL_MILLISECONDS : SHIFT_MILLISECONDS;
    const easing = Easing.out(Easing.cubic);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, easing, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration, easing, useNativeDriver: true }),
    ]).start();
  }, [isNew, opacity, translateX, videoId]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>{children}</Animated.View>
  );
}

const styles = StyleSheet.create({
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
