import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus } from '@/components/ListStatus';
import { PillButton } from '@/components/PillButton';
import { StatusView } from '@/components/StatusView';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { NewTopicSheet } from '@/features/inbox/components/NewTopicSheet';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { HideShortsToggle } from '@/features/shorts/components/HideShortsToggle';
import { SHORTS_CHECK_MESSAGE } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import {
  describeCheckProgress,
  describeUncheckedChannels,
} from '@/features/topics/feedCheckMessages';
import type { TopicVideo } from '@/features/topics/topicFeed';
import { DailyPlanCard } from '@/features/today/components/DailyPlanCard';
import { PlanVideoRow } from '@/features/today/components/PlanVideoRow';
import { TopicLatestVideos } from '@/features/today/components/TopicLatestVideos';
import type { PlanItem } from '@/features/today/dailyPlan';
import { getTopicNamesOfChannels } from '@/features/today/topicLookup';
import {
  DAILY_BUDGET_CHOICES_MINUTES,
  useTodayBriefing,
  type TodayBriefing,
  type TopicFeed,
} from '@/features/today/useTodayBriefing';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';

/** Newest videos shown under each topic; "See all" opens the rest. */
const LATEST_VIDEOS_PER_TOPIC = 3;

const NO_TOPICS_MESSAGE =
  'Today plans what to watch from the channels in your topics. Create a topic to get started.';
const NO_TOPIC_CHANNELS_MESSAGE =
  'Today plans what to watch from the channels in your topics. On Home, long press channels ' +
  'to file them into a topic.';
const EMPTY_PLAN_MESSAGE =
  'No unplayed videos from this week fit your time. Pick a longer time, or pull down to ' +
  'check for new uploads.';
const NO_TOPIC_VIDEOS_MESSAGE = 'No uploads found yet. Pull down to check again.';

/**
 * The Today tab: a random viewing plan that fits the time the user picks, then the newest videos
 * of each topic with the start of their descriptions. Computed on the device from the free RSS
 * feeds of the channels in their topics.
 */
export function TodayScreen() {
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView status="loading" message="Preparing your day…" />
      </SafeAreaView>
    );
  }

  return <TodayBriefingView />;
}

function TodayBriefingView() {
  const briefing = useTodayBriefing();
  const { library } = useChannelInbox();
  const { feeds, plan } = briefing;
  const playFromList = usePlayFromList();

  const planTopicNames = useMemo(
    () => getTopicNamesOfChannels(library, plan.items.map((item) => item.video.channelId)),
    [library, plan.items],
  );
  const plannedVideos = useMemo(() => plan.items.map((item) => item.video), [plan.items]);

  const playPlanItem = useCallback(
    (item: PlanItem) => playFromList(item.video.videoId, plannedVideos),
    [playFromList, plannedVideos],
  );
  const firstUnwatchedItem = plan.items.find((item) => !item.isWatched);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <AccentRefreshControl refreshing={feeds.isRefreshing} onRefresh={feeds.refresh} />
        }
      >
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header">
              Today
            </Text>
            {briefing.channelCount > 0 ? <HideShortsToggle /> : null}
          </View>
          <Text style={styles.subtitle}>{describeBriefingStatus(briefing)}</Text>
        </View>

        {briefing.channelCount === 0 ? (
          <NoTopicChannelsStatus hasTopics={library.folders.length > 0} />
        ) : !feeds.hasReadCache ? (
          <ListStatus status="loading" />
        ) : (
          <>
            <DailyPlanCard
              plan={plan}
              topicNames={planTopicNames}
              budgetChoicesMinutes={DAILY_BUDGET_CHOICES_MINUTES}
              budgetMinutes={briefing.budgetMinutes}
              onSelectBudget={briefing.setBudgetMinutes}
            />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                Your queue
              </Text>
              <View style={styles.sectionActions}>
                <PillButton
                  label="Reshuffle"
                  iconName="shuffle-variant"
                  accessibilityHint="Replaces the queue with other random videos"
                  onPress={briefing.createNewPlan}
                />
                {firstUnwatchedItem ? (
                  <PillButton
                    label="Play all"
                    iconName="play"
                    onPress={() => playPlanItem(firstUnwatchedItem)}
                  />
                ) : null}
              </View>
            </View>
            {briefing.isPlanReady ? (
              <PlanList items={plan.items} onPressItem={playPlanItem} />
            ) : (
              <ListStatus status="loading" />
            )}

            <LatestByTopicSection
              topicFeeds={briefing.topicFeeds}
              isCheckingForShorts={briefing.isCheckingForShorts}
              onPlay={playFromList}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Today's one action when no topic has channels: create the first topic, or fill one on Home. */
function NoTopicChannelsStatus({ hasTopics }: { hasTopics: boolean }) {
  const [isNewTopicSheetVisible, setIsNewTopicSheetVisible] = useState(false);

  if (hasTopics) {
    return (
      <ListStatus
        status="empty"
        message={NO_TOPIC_CHANNELS_MESSAGE}
        action={{ label: 'Go to Home', onPress: () => router.navigate('/') }}
      />
    );
  }

  return (
    <>
      <ListStatus
        status="empty"
        message={NO_TOPICS_MESSAGE}
        action={{ label: 'Create a topic', onPress: () => setIsNewTopicSheetVisible(true) }}
      />
      <NewTopicSheet
        isVisible={isNewTopicSheetVisible}
        onClose={() => setIsNewTopicSheetVisible(false)}
      />
    </>
  );
}

function PlanList({
  items,
  onPressItem,
}: {
  items: readonly PlanItem[];
  onPressItem: (item: PlanItem) => void;
}) {
  const { library, subscribedChannels } = useChannelInbox();
  const channelsById = useChannelsById(subscribedChannels);

  if (items.length === 0) {
    return (
      <ListStatus
        status="empty"
        message={EMPTY_PLAN_MESSAGE}
      />
    );
  }

  return items.map((item, index) => (
    <PlanVideoRow
      key={item.video.videoId}
      item={item}
      rank={index + 1}
      channelTitle={channelsById.get(item.video.channelId)?.title ?? ''}
      topicName={getFolderNamesOfChannel(library, item.video.channelId)[0] ?? null}
      onPress={onPressItem}
    />
  ));
}

function LatestByTopicSection({
  topicFeeds,
  isCheckingForShorts,
  onPlay,
}: {
  topicFeeds: readonly TopicFeed[];
  /** New videos are held back until Hide Shorts can tell them apart, so none may show yet. */
  isCheckingForShorts: boolean;
  onPlay: (videoId: string, videos: readonly TopicVideo[]) => void;
}) {
  const { subscribedChannels } = useChannelInbox();
  const channelsById = useChannelsById(subscribedChannels);
  const now = useCurrentTime();
  const topicsWithVideos = topicFeeds.filter((topicFeed) => topicFeed.videos.length > 0);

  const getChannelTitle = useCallback(
    (channelId: string) => channelsById.get(channelId)?.title ?? '',
    [channelsById],
  );

  return (
    <>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Latest in your topics
        </Text>
      </View>
      {topicsWithVideos.length === 0 ? (
        isCheckingForShorts ? (
          <ListStatus status="loading" />
        ) : (
          <ListStatus status="empty" message={NO_TOPIC_VIDEOS_MESSAGE} />
        )
      ) : (
        topicsWithVideos.map(({ folder, videos }) => (
          <TopicLatestVideos
            key={folder.id}
            topicName={folder.name}
            videos={videos.slice(0, LATEST_VIDEOS_PER_TOPIC)}
            getChannelTitle={getChannelTitle}
            now={now}
            onPressVideo={(video) => onPlay(video.videoId, videos)}
            onSeeAll={() =>
              router.push({ pathname: '/topic/[folderId]', params: { folderId: folder.id } })
            }
          />
        ))
      )}
    </>
  );
}

/** Plays one video of a list in the app, with the list as "Up next". */
function usePlayFromList(): (videoId: string, videos: readonly TopicVideo[]) => void {
  const { subscribedChannels } = useChannelInbox();
  const { playVideo } = useWatchQueue();
  const channelsById = useChannelsById(subscribedChannels);

  return useCallback(
    (videoId: string, videos: readonly TopicVideo[]) => {
      const queue = videos.map((video) => toQueuedVideo(video, channelsById.get(video.channelId)));
      playVideo(videoId, queue);
    },
    [channelsById, playVideo],
  );
}

function useChannelsById(
  subscribedChannels: readonly SubscribedChannel[],
): ReadonlyMap<string, SubscribedChannel> {
  return useMemo(
    () => new Map(subscribedChannels.map((channel) => [channel.channelId, channel])),
    [subscribedChannels],
  );
}

function toQueuedVideo(video: TopicVideo, channel: SubscribedChannel | undefined): QueuedVideo {
  return {
    ...video,
    channelTitle: channel?.title ?? '',
    channelThumbnailUrl: channel?.thumbnailUrl ?? null,
  };
}

function describeBriefingStatus({ feeds, isCheckingForShorts }: TodayBriefing): string {
  if (feeds.checkProgress) {
    return describeCheckProgress(feeds.checkProgress);
  }

  if (isCheckingForShorts) {
    return SHORTS_CHECK_MESSAGE;
  }

  return describeUncheckedChannels(feeds) ?? 'Made from this week’s uploads in your topics';
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.extraLarge,
  },
  header: {
    gap: 2,
    paddingHorizontal: spacing.medium,
    paddingTop: spacing.small,
    paddingBottom: spacing.medium,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
    paddingHorizontal: spacing.medium,
    marginTop: spacing.large,
    marginBottom: spacing.small,
  },
  sectionActions: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
});
