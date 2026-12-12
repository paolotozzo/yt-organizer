import { useCallback, useMemo, type ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';

import { StatusView } from '@/components/StatusView';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvGrid } from '@/components/tv/TvGrid';
import { TvLoadingMessage } from '@/components/tv/TvLoadingMessage';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { TvVideoCard } from './TvVideoCard';

/** Videos a row in a full-width TV grid; their width follows the screen (see TvGrid). */
export const TV_VIDEO_GRID_COLUMNS = 4;

type TvPagedVideoGridProps<Video extends ChannelVideo> = {
  pagedVideos: PagedVideos<Video>;
  /** The channel each video is shown and played with. Must be stable. */
  getVideoChannel: (video: Video) => VideoChannel;
  emptyMessage: string;
  /** Scrolls with the grid, above the videos. */
  header?: ReactElement;
  /**
   * Moves the focus to the first video once it shows. Off for a grid opened from tabs above
   * it, so the focus stays on the tabs.
   */
  focusesFirstVideo?: boolean;
  /** Space beside the grid; less than the screen margin when it sits beside the side menu. */
  horizontalPadding?: number;
  /** Called with the first video's view, e.g. to make it a focus destination. */
  onFirstVideoView?: (view: TvFocusableView | null) => void;
};

/**
 * The TV version of PagedVideoList: videos in a grid that loads the next page as the remote
 * moves down. Selecting a video plays it, with the loaded videos as "Up next".
 */
export function TvPagedVideoGrid<Video extends ChannelVideo>({
  pagedVideos,
  getVideoChannel,
  emptyMessage,
  header,
  focusesFirstVideo = true,
  horizontalPadding = tvSpacing.screenHorizontal,
  onFirstVideoView,
}: TvPagedVideoGridProps<Video>) {
  const { state, isLoadingMore, loadMore } = pagedVideos;
  const now = useCurrentTime();
  const { playVideo } = useWatchQueue();

  const queue = useMemo<QueuedVideo[]>(
    () =>
      state.status === 'loaded'
        ? state.value.videos.map((video) => toQueuedVideo(video, getVideoChannel(video)))
        : [],
    [getVideoChannel, state],
  );
  const openVideo = useCallback((videoId: string) => playVideo(videoId, queue), [playVideo, queue]);

  if (state.status !== 'loaded') {
    return state.status === 'failed' ? (
      <StatusView status="failed" errorMessage={state.errorMessage} onRetry={pagedVideos.refresh} />
    ) : (
      <TvLoadingMessage message="Loading videos…" horizontalPadding={horizontalPadding} />
    );
  }

  return (
    <TvGrid
      items={queue}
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
      ListHeaderComponent={
        <>
          {header}
          <RefreshProblemText
            problem={pagedVideos.problem}
            listedThings="videos"
            style={styles.problem}
          />
        </>
      }
      ListEmptyComponent={<Text style={styles.emptyMessage}>{emptyMessage}</Text>}
      // Below the last row while the next page loads, so reaching the end shows more is coming.
      ListFooterComponent={
        isLoadingMore ? (
          <TvLoadingMessage message="Loading more videos…" horizontalPadding={0} />
        ) : null
      }
      onEndReached={state.value.nextPageToken ? loadMore : undefined}
    />
  );
}

function toQueuedVideo(video: ChannelVideo, channel: VideoChannel): QueuedVideo {
  return {
    ...video,
    channelId: channel.channelId,
    channelTitle: channel.title,
    channelThumbnailUrl: channel.thumbnailUrl,
  };
}

const styles = StyleSheet.create({
  problem: {
    paddingHorizontal: 0,
    fontSize: tvFontSizes.body,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
