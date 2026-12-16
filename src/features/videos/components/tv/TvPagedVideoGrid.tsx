import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvLoadingMessage } from '@/components/tv/TvLoadingMessage';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

import { TvVideoGrid, type TvVideoGridProps } from './TvVideoGrid';
import { useTranslation } from 'react-i18next';

type TvPagedVideoGridProps<Video extends ChannelVideo> = Omit<
  TvVideoGridProps,
  'videos' | 'footer' | 'onEndReached'
> & {
  pagedVideos: PagedVideos<Video>;
  /** The channel each video is shown and played with. Must be stable. */
  getVideoChannel: (video: Video) => VideoChannel;
};

/**
 * The TV version of PagedVideoList: videos in a grid that loads the next page as the remote
 * moves down. Selecting a video plays it, with the loaded videos as "Up next".
 */
export function TvPagedVideoGrid<Video extends ChannelVideo>({
  pagedVideos,
  getVideoChannel,
  header,
  horizontalPadding = tvSpacing.screenHorizontal,
  ...gridProps
}: TvPagedVideoGridProps<Video>) {
  const { t } = useTranslation();
  const { state, isLoadingMore, loadMore } = pagedVideos;

  const queue = useMemo<QueuedVideo[]>(
    () =>
      state.status === 'loaded'
        ? state.value.videos.map((video) => toQueuedVideo(video, getVideoChannel(video)))
        : [],
    [getVideoChannel, state],
  );

  if (state.status !== 'loaded') {
    return state.status === 'failed' ? (
      <StatusView status="failed" errorMessage={state.errorMessage} onRetry={pagedVideos.refresh} />
    ) : (
      <TvLoadingMessage message={t('videos.loading')} horizontalPadding={horizontalPadding} />
    );
  }

  return (
    <TvVideoGrid
      {...gridProps}
      videos={queue}
      horizontalPadding={horizontalPadding}
      header={
        <>
          {header}
          <RefreshProblemText
            problem={pagedVideos.problem}
            listedThings="videos"
            style={styles.problem}
          />
        </>
      }
      // Below the last row while the next page loads, so reaching the end shows more is coming.
      footer={
        isLoadingMore ? (
          <TvLoadingMessage message={t('videos.loadingMore')} horizontalPadding={0} />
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
});
