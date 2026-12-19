import { FlashList } from '@shopify/flash-list';
import { useCallback, useMemo, useState, type ReactElement } from 'react';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus, LoadMoreFooter } from '@/components/ListStatus';
import { RefreshProblemText } from '@/features/dataStatus/RefreshProblemText';
import { usePlayVideo, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import type { VideoChannel } from '@/features/savedLists/SavedVideoListsProvider';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { SaveVideoSheet } from '@/features/videos/components/SaveVideoSheet';
import { VideoCard, type VideoCardAction } from '@/features/videos/components/VideoCard';
import { useVideoGrid, VideoGridCell } from '@/features/videos/components/videoGrid';
import type { PagedVideos } from '@/features/videos/usePagedVideos';
import { spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useNavigationBarClearance } from '@/utils/useNavigationBarClearance';
import { useTranslation } from 'react-i18next';

type PagedVideoListProps<Video extends ChannelVideo> = {
  pagedVideos: PagedVideos<Video>;
  /** The channel each video is shown, played and saved with. Must be stable. */
  getVideoChannel: (video: Video) => VideoChannel;
  emptyMessage: string;
  /** Scrolls with the list, above the videos. */
  header?: ReactElement;
};

/**
 * Videos that load page by page as the list scrolls, with pull to refresh. Tapping a video
 * plays it with the loaded videos as "Up next"; its save button adds it to a list or playlist.
 */
export function PagedVideoList<Video extends ChannelVideo>({
  pagedVideos,
  getVideoChannel,
  emptyMessage,
  header,
}: PagedVideoListProps<Video>) {
  const { t } = useTranslation();
  const { state } = pagedVideos;
  const loadedVideos = state.status === 'loaded' ? state.value.videos : null;
  const now = useCurrentTime();
  const [videoToSave, setVideoToSave] = useState<Video | null>(null);
  const listBottomPadding = useNavigationBarClearance(spacing.extraLarge);
  const grid = useVideoGrid();

  const playVideo = usePlayVideo();
  const openVideo = useCallback(
    (video: ChannelVideo) => {
      const queue = (loadedVideos ?? []).map((loadedVideo) =>
        toQueuedVideo(loadedVideo, getVideoChannel(loadedVideo)),
      );
      playVideo(video.videoId, queue);
    },
    [getVideoChannel, loadedVideos, playVideo],
  );
  const saveAction = useMemo<VideoCardAction>(
    () => ({
      iconName: 'playlist-plus',
      label: t('common.save'),
      // VideoCard hands back the video it was given, which is always a Video here.
      onPress: (video) => setVideoToSave(video as Video),
    }),
    [t],
  );

  return (
    <>
      <FlashList
        // A new column count lays the list out again from the start.
        key={grid.columns}
        numColumns={grid.columns}
        data={loadedVideos ?? NO_VIDEOS}
        keyExtractor={(video) => video.videoId}
        renderItem={({ item: video }) => (
          <VideoGridCell isGrid={grid.isGrid}>
            <VideoCard
              video={video}
              channel={getVideoChannel(video)}
              now={now}
              onPress={openVideo}
              action={saveAction}
              isGridCell={grid.isGrid}
            />
          </VideoGridCell>
        )}
        ListHeaderComponent={
          <>
            {header}
            <RefreshProblemText problem={pagedVideos.problem} listedThings="videos" />
          </>
        }
        // The header grows once the channel details and banner arrive; keeping the visible
        // item in place would then scroll the banner out of view on first load.
        maintainVisibleContentPosition={{ disabled: true }}
        onEndReached={pagedVideos.loadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={[grid.gridContentStyle, { paddingBottom: listBottomPadding }]}
        refreshControl={
          <AccentRefreshControl
            refreshing={pagedVideos.isRefreshing}
            onRefresh={pagedVideos.refresh}
          />
        }
        ListEmptyComponent={
          state.status === 'loading' ? (
            <ListStatus status="loading" />
          ) : state.status === 'failed' ? (
            <ListStatus
              status="failed"
              errorMessage={state.errorMessage}
              onRetry={pagedVideos.refresh}
            />
          ) : (
            <ListStatus status="empty" message={emptyMessage} />
          )
        }
        ListFooterComponent={
          <LoadMoreFooter
            isLoadingMore={pagedVideos.isLoadingMore}
            errorMessage={pagedVideos.loadMoreErrorMessage}
          />
        }
      />
      <SaveVideoSheet
        video={videoToSave}
        channel={videoToSave ? getVideoChannel(videoToSave) : EMPTY_CHANNEL}
        onClose={() => setVideoToSave(null)}
      />
    </>
  );
}

const NO_VIDEOS: never[] = [];

/** Never shown: the save sheet is hidden while there is no video to save. */
const EMPTY_CHANNEL: VideoChannel = { channelId: '', title: '', thumbnailUrl: null };

function toQueuedVideo(video: ChannelVideo, channel: VideoChannel): QueuedVideo {
  return {
    ...video,
    channelId: channel.channelId,
    channelTitle: channel.title,
    channelThumbnailUrl: channel.thumbnailUrl,
  };
}
