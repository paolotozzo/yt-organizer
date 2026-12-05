import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus } from '@/components/ListStatus';
import { StatusView } from '@/components/StatusView';
import { useAuth } from '@/features/auth/AuthProvider';
import { findFolder, type TopicFolder } from '@/features/folders/folderLibrary';
import { countChannelsPerFolder } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { FolderActionsSheet } from '@/features/inbox/components/FolderActionsSheet';
import { NewTopicSheet } from '@/features/inbox/components/NewTopicSheet';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { isVideoWatched } from '@/features/player/watchProgress';
import { TopicRow } from '@/features/topics/components/TopicRow';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';
import {
  mergeChannelVideos,
  summarizeTopicFeed,
  type TopicSummary,
} from '@/features/topics/topicFeed';
import { useChannelFeedVideos, type FeedCheckProgress } from '@/features/topics/useChannelFeedVideos';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';

type TopicListItem = {
  folder: TopicFolder;
  channelCount: number;
  summary: TopicSummary;
};

/**
 * The Topics tab: one row per topic with the thumbnail of its newest upload. Tapping a topic
 * opens the newest videos of all its channels. Uploads come from the free RSS feeds.
 */
export function TopicsScreen() {
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView status="loading" message="Loading your topics…" />
      </SafeAreaView>
    );
  }

  return <TopicList />;
}

function TopicList() {
  const { session } = useAuth();
  const { library, subscribedChannels } = useChannelInbox();
  const { getProgress } = useWatchProgress();
  const [folderIdForActions, setFolderIdForActions] = useState<string | null>(null);
  const [isNewTopicSheetVisible, setIsNewTopicSheetVisible] = useState(false);
  const now = useCurrentTime();

  const channelIdsInTopics = useMemo(
    () => getChannelIdsInAnyTopic(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const feeds = useChannelFeedVideos(session?.user.id ?? '', channelIdsInTopics);
  const { videosByChannelId } = feeds;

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
        summary: summarizeTopicFeed(videos, now, isWatched),
      };
    });
  }, [getProgress, library, now, subscribedChannels, videosByChannelId]);

  const openTopic = useCallback(
    (folderId: string) => router.push({ pathname: '/topic/[folderId]', params: { folderId } }),
    [],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Topics
        </Text>
        <Text style={styles.subtitle}>{describeFeedCheck(feeds.checkProgress, feeds.unavailableChannelCount)}</Text>
      </View>

      <FlashList
        data={topicListItems}
        keyExtractor={(item) => item.folder.id}
        renderItem={({ item }) => (
          <TopicRow
            folder={item.folder}
            channelCount={item.channelCount}
            summary={item.summary}
            now={now}
            onPress={openTopic}
            onOpenMenu={setFolderIdForActions}
          />
        )}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <AccentRefreshControl refreshing={feeds.isRefreshing} onRefresh={feeds.refresh} />
        }
        ListEmptyComponent={
          <ListStatus
            status="empty"
            message="Topics group your channels, like Cooking or Tech, and show their newest videos together."
            action={{ label: 'Create a topic', onPress: () => setIsNewTopicSheetVisible(true) }}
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

function describeFeedCheck(
  checkProgress: FeedCheckProgress | null,
  unavailableChannelCount: number,
): string {
  if (checkProgress) {
    return `Checking new uploads… ${checkProgress.checkedCount} of ${checkProgress.totalCount} channels`;
  }

  if (unavailableChannelCount > 0) {
    return unavailableChannelCount === 1
      ? "1 channel's uploads couldn't be loaded. Pull down to retry."
      : `${unavailableChannelCount} channels' uploads couldn't be loaded. Pull down to retry.`;
  }

  return 'The newest videos of each topic, from all its channels';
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
