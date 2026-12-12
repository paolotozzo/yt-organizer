import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvButton } from '@/components/tv/TvButton';
import { describeDataStatus, SHORTS_CHECK_MESSAGE } from '@/features/dataStatus/describeDataStatus';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TvHideShortsChip } from '@/features/shorts/components/tv/TvHideShortsChip';
import { useShortsFilter } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { TvManageTopicsDialog } from '@/features/topics/components/tv/TvManageTopicsDialog';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';
import { mergeChannelVideos, type TopicVideo } from '@/features/topics/topicFeed';
import { useChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import {
  TvVideoRowList,
  type TvVideoRowData,
} from '@/features/videos/components/tv/TvVideoRowList';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

/** Enough to fill a few screens of a row; older videos are a topic page away. */
const MAX_VIDEOS_PER_ROW = 20;

/**
 * The Google TV home: one row per topic with its newest videos from all its channels, moved
 * through with the remote. Selecting a video plays it, with the rest of the row as "Up next".
 * Uploads come from the free RSS feeds, as on the phone's Topics tab. Shorts can be hidden.
 */
export function TopicsScreen() {
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return <StatusView status="loading" message="Loading your topics…" />;
  }

  return <TopicRows />;
}

function TopicRows() {
  const { library, subscribedChannels } = useChannelInbox();
  const { playVideo } = useWatchQueue();
  const now = useCurrentTime();
  const [isManageDialogVisible, setIsManageDialogVisible] = useState(false);

  const channelIdsInTopics = useMemo(
    () => getChannelIdsInAnyTopic(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const feeds = useChannelFeedVideos(channelIdsInTopics);
  const { videosByChannelId } = feeds;
  const allVideos = useMemo(
    () => mergeChannelVideos(channelIdsInTopics, videosByChannelId),
    [channelIdsInTopics, videosByChannelId],
  );
  const { withoutShorts, isCheckingLengths } = useShortsFilter(allVideos);

  const rows = useMemo<TvVideoRowData[]>(() => {
    const channelsById = new Map(subscribedChannels.map((channel) => [channel.channelId, channel]));

    return library.folders
      .map((folder) => {
        const channelIds = getTopicChannels(library, folder, subscribedChannels).map(
          (channel) => channel.channelId,
        );
        const topicVideos = withoutShorts(mergeChannelVideos(channelIds, videosByChannelId));
        const newestVideos = topicVideos.slice(0, MAX_VIDEOS_PER_ROW);

        return {
          key: folder.id,
          title: folder.name,
          videos: newestVideos.map((video) => toQueuedVideo(video, channelsById)),
        };
      })
      .filter((row) => row.videos.length > 0);
  }, [library, subscribedChannels, videosByChannelId, withoutShorts]);

  if (!feeds.hasReadCache) {
    return <StatusView status="loading" message="Loading your topics…" />;
  }

  return (
    <View style={styles.screen}>
      <TvVideoRowList
        rows={rows}
        now={now}
        onPlay={playVideo}
        header={
          <View style={styles.header}>
            <View style={styles.headerTexts}>
              <Text style={styles.title} accessibilityRole="header">
                Topics
              </Text>
              <Text style={styles.subtitle}>
                {describeDataStatus({
                  feeds,
                  isCheckingForShorts: isCheckingLengths,
                  usualText: 'The newest videos of each topic',
                  now,
                })}
              </Text>
            </View>
            <TvButton
              label="Manage topics"
              iconName="folder-cog-outline"
              onPress={() => setIsManageDialogVisible(true)}
              style={styles.headerButton}
            />
            <TvHideShortsChip />
          </View>
        }
        emptyContent={
          <Text style={styles.emptyMessage}>
            {library.folders.length === 0
              ? 'No topics yet. Choose Manage topics to create one and add its channels.'
              : isCheckingLengths
                ? SHORTS_CHECK_MESSAGE
                : 'No videos yet. Checking your channels for new uploads…'}
          </Text>
        }
      />
      {isManageDialogVisible ? (
        <TvManageTopicsDialog onClose={() => setIsManageDialogVisible(false)} />
      ) : null}
    </View>
  );
}

function toQueuedVideo(
  video: TopicVideo,
  channelsById: ReadonlyMap<string, SubscribedChannel>,
): QueuedVideo {
  const channel = channelsById.get(video.channelId);

  return {
    ...video,
    channelTitle: channel?.title ?? '',
    channelThumbnailUrl: channel?.thumbnailUrl ?? null,
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.large,
    paddingBottom: tvSpacing.large,
  },
  headerTexts: {
    flex: 1,
    gap: 2,
  },
  /** In line with the Hide Shorts chip, so Up and Down never jump between the two. */
  headerButton: {
    alignSelf: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
  emptyMessage: {
    paddingHorizontal: tvSpacing.large,
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
