import { useCallback, useMemo, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { TvVideoCard } from './TvVideoCard';

/** Fits the content area of a 960 dp wide TV. */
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
      <StatusView status="loading" message="Loading videos…" />
    );
  }

  return (
    <FlatList
      key={TV_VIDEO_GRID_COLUMNS}
      data={queue}
      keyExtractor={(video) => video.videoId}
      numColumns={TV_VIDEO_GRID_COLUMNS}
      // Focus reaches the next item in one press even when it is fully off screen (see TvVideoRow).
      snapToAlignment="item"
      removeClippedSubviews={false}
      renderItem={({ item, index }) => (
        <TvVideoCard
          video={item}
          now={now}
          onPress={openVideo}
          hasTVPreferredFocus={focusesFirstVideo && index === 0}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text style={styles.emptyMessage}>{emptyMessage}</Text>}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator color={colors.accent} /> : undefined}
      onEndReached={state.value.nextPageToken ? loadMore : undefined}
      onEndReachedThreshold={0.5}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.gridContent}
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
  gridContent: {
    gap: tvSpacing.large,
    paddingHorizontal: tvSpacing.screenHorizontal,
    paddingVertical: tvSpacing.screenVertical,
  },
  gridRow: {
    gap: tvSpacing.medium,
  },
  emptyMessage: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
