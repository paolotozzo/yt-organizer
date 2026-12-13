import { useCallback, type ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';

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
        <TvVideoCard
          video={video}
          now={now}
          onPress={openVideo}
          width={itemWidth}
          hasTVPreferredFocus={focusesFirstVideo && index === 0}
          viewRef={index === 0 ? onFirstVideoView : undefined}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text style={styles.emptyMessage}>{emptyMessage}</Text>}
      ListFooterComponent={footer}
      onEndReached={onEndReached}
    />
  );
}

const styles = StyleSheet.create({
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
