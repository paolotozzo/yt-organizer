import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { CardGrid } from '@/components/CardGrid';
import { CollectionCard } from '@/components/CollectionCard';
import { IconButton } from '@/components/IconButton';
import { ListStatus } from '@/components/ListStatus';
import { PillButton } from '@/components/PillButton';
import { StatusView } from '@/components/StatusView';
import { describeDataStatus } from '@/features/dataStatus/describeDataStatus';
import { findFolder, type TopicFolder } from '@/features/folders/folderLibrary';
import { countChannelsPerFolder } from '@/features/folders/folderViews';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import {
  DESKTOP_PAGE_PADDING,
  DesktopPageHeader,
  RefreshButton,
} from '@/features/layout/DesktopPageHeader';
import { FolderActionsSheet } from '@/features/inbox/components/FolderActionsSheet';
import { NewTopicSheet } from '@/features/inbox/components/NewTopicSheet';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { LockedTopicsSection } from '@/features/pro/components/LockedTopicsSection';
import { isVideoWatched } from '@/features/player/watchProgress';
import { useShortsVerdicts } from '@/features/shorts/useShortsFilter';
import { describeTopicDetails, TopicRow } from '@/features/topics/components/TopicRow';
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

  const { isDesktop } = useDesktopLayout();
  const openTopic = useCallback(
    (folderId: string) => router.push({ pathname: '/topic/[folderId]', params: { folderId } }),
    [],
  );
  const subtitle = describeDataStatus({
    feeds,
    isCheckingForShorts: false,
    usualText: t('topics.subtitlePhone'),
    now,
  });
  const sheets = (
    <>
      <FolderActionsSheet
        folder={folderIdForActions ? (findFolder(library, folderIdForActions) ?? null) : null}
        onClose={() => setFolderIdForActions(null)}
        onDeleted={() => setFolderIdForActions(null)}
      />
      <NewTopicSheet
        isVisible={isNewTopicSheetVisible}
        onClose={() => setIsNewTopicSheetVisible(false)}
      />
    </>
  );

  // The web app's desktop layout: the topics side by side as cards, across the whole window.
  if (isDesktop) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.desktopContent}>
          <DesktopPageHeader title={t('navigation.topics')} subtitle={subtitle}>
            <RefreshButton isRefreshing={feeds.isRefreshing} onRefresh={feeds.refresh} />
            <PillButton
              iconName="plus"
              label={t('topics.newTopic')}
              onPress={() => setIsNewTopicSheetVisible(true)}
            />
          </DesktopPageHeader>
          {topicListItems.length === 0 ? (
            <ListStatus
              status="empty"
              message={t('topics.emptyPhone')}
              action={{
                label: t('topics.createTopic'),
                onPress: () => setIsNewTopicSheetVisible(true),
              }}
            />
          ) : (
            <CardGrid
              items={topicListItems}
              keyExtractor={(item) => item.folder.id}
              renderCard={(item, cardWidth) => (
                <CollectionCard
                  width={cardWidth}
                  name={item.folder.name}
                  details={describeTopicDetails(
                    item.channelCount,
                    item.recentUnwatchedCount,
                    item.coverVideo,
                    now,
                  )}
                  areDetailsHighlighted={item.recentUnwatchedCount > 0}
                  imageUrl={item.coverVideo?.thumbnailUrl ?? null}
                  iconName="folder-play-outline"
                  nameIconName={item.folder.isPinned ? 'pin' : undefined}
                  accessibilityHint={t('topics.openHint')}
                  onPress={() => openTopic(item.folder.id)}
                >
                  <IconButton
                    iconName="dots-vertical"
                    accessibilityLabel={t('topics.optionsFor', { topic: item.folder.name })}
                    onPress={() => setFolderIdForActions(item.folder.id)}
                  />
                </CollectionCard>
              )}
            />
          )}
          <LockedTopicsSection />
        </ScrollView>
        {sheets}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {t('navigation.topics')}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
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
        ListFooterComponent={<LockedTopicsSection />}
        contentContainerStyle={styles.listContent}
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

      {sheets}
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
  desktopContent: {
    padding: DESKTOP_PAGE_PADDING,
    paddingBottom: spacing.extraLarge,
  },
});
