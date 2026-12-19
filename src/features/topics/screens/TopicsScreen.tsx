import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus } from '@/components/ListStatus';
import { StatusView } from '@/components/StatusView';
import { describeDataStatus } from '@/features/dataStatus/describeDataStatus';
import { findFolder, type TopicFolder } from '@/features/folders/folderLibrary';
import { countChannelsPerFolder } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useDesktopReadingPadding } from '@/features/layout/useDesktopReadingPadding';
import { FolderActionsSheet } from '@/features/inbox/components/FolderActionsSheet';
import { NewTopicSheet } from '@/features/inbox/components/NewTopicSheet';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { isVideoWatched } from '@/features/player/watchProgress';
import { useShortsVerdicts } from '@/features/shorts/useShortsFilter';
import { TopicRow } from '@/features/topics/components/TopicRow';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';
import {
  countRecentUnwatched,
  findTopicCoverVideo,
  mergeChannelVideos,
  type TopicVideo,
} from '@/features/topics/topicFeed';
import { useChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useTranslation } from 'react-i18next';

type TopicListItem = {
  folder: TopicFolder;
  channelCount: number;
  coverVideo: TopicVideo | null;
  recentUnwatchedCount: number;
};

/**
 * The Topics tab: one row per topic with the thumbnail of its newest video that isn't a Short.
 * Tapping a topic opens the newest videos of all its channels. Uploads come from the free RSS
 * feeds, in the same order as in the topic.
 */
export function TopicsScreen() {
  const { t } = useTranslation();
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView status="loading" message={t('topics.loading')} />
      </SafeAreaView>
    );
  }

  return <TopicList />;
}

function TopicList() {
  const { t } = useTranslation();
  const { library, subscribedChannels } = useChannelInbox();
  const { getProgress } = useWatchProgress();
  const [folderIdForActions, setFolderIdForActions] = useState<string | null>(null);
  const [isNewTopicSheetVisible, setIsNewTopicSheetVisible] = useState(false);
  const now = useCurrentTime();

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
  const { classifyVideo, isCheckingLengths } = useShortsVerdicts(allVideos);

  const topicListItems = useMemo<TopicListItem[]>(() => {
    const channelCountByFolderId = countChannelsPerFolder(library, subscribedChannels);
    const isWatched = (videoId: string) => isVideoWatched(getProgress(videoId));

    return library.folders.map((folder) => {
      const channelIds = getTopicChannels(library, folder, subscribedChannels).map(
        (channel) => channel.channelId,
      );
      const videos = mergeChannelVideos(channelIds, videosByChannelId);

      return {
        folder,
        channelCount: channelCountByFolderId.get(folder.id) ?? 0,
        coverVideo: findTopicCoverVideo(videos, classifyVideo, isCheckingLengths),
        recentUnwatchedCount: countRecentUnwatched(videos, now, isWatched),
      };
    });
  }, [
    classifyVideo,
    getProgress,
    isCheckingLengths,
    library,
    now,
    subscribedChannels,
    videosByChannelId,
  ]);

  const readingPadding = useDesktopReadingPadding();
  const openTopic = useCallback(
    (folderId: string) => router.push({ pathname: '/topic/[folderId]', params: { folderId } }),
    [],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={[styles.header, readingPadding]}>
        <Text style={styles.title} accessibilityRole="header">
          {t('navigation.topics')}
        </Text>
        <Text style={styles.subtitle}>
          {describeDataStatus({
            feeds,
            isCheckingForShorts: false,
            usualText: t('topics.subtitlePhone'),
            now,
          })}
        </Text>
      </View>

      <FlashList
        data={topicListItems}
        keyExtractor={(item) => item.folder.id}
        renderItem={({ item }) => (
          <TopicRow
            folder={item.folder}
            channelCount={item.channelCount}
            coverVideo={item.coverVideo}
            recentUnwatchedCount={item.recentUnwatchedCount}
            now={now}
            onPress={openTopic}
            onOpenMenu={setFolderIdForActions}
          />
        )}
        contentContainerStyle={[styles.listContent, readingPadding]}
        refreshControl={
          <AccentRefreshControl refreshing={feeds.isRefreshing} onRefresh={feeds.refresh} />
        }
        ListEmptyComponent={
          <ListStatus
            status="empty"
            message={t('topics.emptyPhone')}
            action={{ label: t('topics.createTopic'), onPress: () => setIsNewTopicSheetVisible(true) }}
          />
        }
      />

      <FolderActionsSheet
        folder={folderIdForActions ? (findFolder(library, folderIdForActions) ?? null) : null}
        onClose={() => setFolderIdForActions(null)}
        onDeleted={() => setFolderIdForActions(null)}
      />
      <NewTopicSheet
        isVisible={isNewTopicSheetVisible}
        onClose={() => setIsNewTopicSheetVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    gap: 2,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
    paddingBottom: spacing.medium,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  listContent: {
    paddingBottom: spacing.large,
  },
});
