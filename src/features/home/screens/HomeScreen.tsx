import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccentRefreshControl } from '@/components/AccentRefreshControl';
import { ListStatus } from '@/components/ListStatus';
import { PillButton } from '@/components/PillButton';
import { StatusView } from '@/components/StatusView';
import { describeDataStatus } from '@/features/dataStatus/describeDataStatus';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';
import { AccountMenuButton } from '@/features/home/components/AccountMenuButton';
import { ContinueWatchingRow } from '@/features/home/components/ContinueWatchingRow';
import { HomeDesktopView } from '@/features/home/components/HomeDesktopView';
import { useContinueWatching } from '@/features/home/useContinueWatching';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { usePlayVideo, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TrialNoticeBanner } from '@/features/pro/components/TrialNoticeBanner';
import { HideShortsToggle } from '@/features/shorts/components/HideShortsToggle';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { TopicVideo } from '@/features/topics/topicFeed';
import { DailyPlanCard } from '@/features/today/components/DailyPlanCard';
import { PlanVideoRow } from '@/features/today/components/PlanVideoRow';
import { TopicLatestVideos } from '@/features/today/components/TopicLatestVideos';
import type { PlanItem } from '@/features/today/dailyPlan';
import { getTopicNamesOfChannels } from '@/features/today/topicLookup';
import {
  describeBriefing,
  DAILY_BUDGET_CHOICES_MINUTES,
  useTodayBriefing,
  type TopicFeed,
} from '@/features/today/useTodayBriefing';
import { colors, spacing } from '@/theme/colors';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useTranslation } from 'react-i18next';

/** Newest videos shown under each topic; "See all" opens the rest. */
const LATEST_VIDEOS_PER_TOPIC = 3;

/**
 * Home, where the app opens: videos to continue, a random viewing plan that fits the time the user
 * picks, then the newest videos of each topic with the start of their descriptions. Computed on
 * the device from the watch progress and the free RSS feeds of the channels in their topics.
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView status="loading" message={t('home.preparing')} />
      </SafeAreaView>
    );
  }

  if (inbox.subscriptionsState.status === 'failed') {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusView
          status="failed"
          errorMessage={inbox.subscriptionsState.errorMessage}
          onRetry={inbox.refreshSubscriptions}
        />
      </SafeAreaView>
    );
  }

  return <HomeBriefingView />;
}

function HomeBriefingView() {
  const { t } = useTranslation();
  const briefing = useTodayBriefing();
  const unfinishedVideos = useContinueWatching();
  const { library, subscribedChannels } = useChannelInbox();
  const { feeds, plan } = briefing;
  const now = useCurrentTime();
  const playFromList = usePlayFromList();
  const { isDesktop } = useDesktopLayout();
  const channelsById = useChannelsById(subscribedChannels);
  const getChannelTitle = useCallback(
    (channelId: string) => channelsById.get(channelId)?.title ?? '',
    [channelsById],
  );

  const planTopicNames = useMemo(
    () => getTopicNamesOfChannels(library, plan.items.map((item) => item.video.channelId)),
    [library, plan.items],
  );
  const plannedVideos = useMemo(() => plan.items.map((item) => item.video), [plan.items]);

  const playPlanItem = useCallback(
    (item: PlanItem) => playFromList(item.video.videoId, plannedVideos),
    [playFromList, plannedVideos],
  );
  const { removeFromPlan } = briefing;
  const removePlanItem = useCallback(
    (item: PlanItem) => removeFromPlan(item.video.videoId),
    [removeFromPlan],
  );
  const statusText = describeDataStatus({
    feeds,
    isCheckingForShorts: briefing.isCheckingForShorts,
    usualText: describeBriefing(),
    now,
  });

  if (isDesktop) {
    return (
      <HomeDesktopView
        briefing={briefing}
        statusText={statusText}
        library={library}
        planTopicNames={planTopicNames}
        unfinishedVideos={unfinishedVideos}
        getChannelTitle={getChannelTitle}
        now={now}
        onPlayPlanItem={playPlanItem}
        onRemovePlanItem={removePlanItem}
        onPlayFromList={playFromList}
      />
    );
  }

  // Below the queue, so Reshuffle and the queue it changes stay together on screen.
  const continueWatchingRow =
    unfinishedVideos.length > 0 ? (
      <ContinueWatchingRow unfinishedVideos={unfinishedVideos} />
    ) : null;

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
            <Image source={VIDBENTO_LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
            <Text style={styles.title} accessibilityRole="header">
              {t('home.title')}
            </Text>
            {briefing.channelCount > 0 ? <HideShortsToggle /> : null}
            <AccountMenuButton />
          </View>
          <Text style={styles.subtitle}>{statusText}</Text>
        </View>

        <TrialNoticeBanner style={styles.trialNotice} />

        {briefing.channelCount === 0 ? (
          <>
            <NoTopicChannelsStatus hasTopics={library.folders.length > 0} />
            {continueWatchingRow}
          </>
        ) : !feeds.hasReadCache ? (
          <>
            <ListStatus status="loading" />
            {continueWatchingRow}
          </>
        ) : (
          <>
            <DailyPlanCard
              plan={plan}
              topicNames={planTopicNames}
              budgetChoicesMinutes={DAILY_BUDGET_CHOICES_MINUTES}
              budgetMinutes={briefing.budgetMinutes}
              onSelectBudget={briefing.setBudgetMinutes}
              isBudgetLocked={briefing.isBudgetLocked}
            />

            <View style={[styles.sectionHeader, styles.selectionHeader]}>
              <Text style={[styles.sectionTitle, styles.selectionTitle]} accessibilityRole="header">
                {t('home.queue')}
              </Text>
              <PillButton
                label={t('home.reshuffle')}
                iconName="shuffle-variant"
                accessibilityHint={t('home.reshuffleHint')}
                onPress={briefing.createNewPlan}
              />
            </View>
            {briefing.isPlanReady ? (
              <PlanList
                items={plan.items}
                onPressItem={playPlanItem}
                onRemoveItem={removePlanItem}
              />
            ) : (
              <ListStatus status="loading" />
            )}

            {continueWatchingRow}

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

/** Home's one action when no topic has channels: go to Channels, to create or fill one. */
function NoTopicChannelsStatus({ hasTopics }: { hasTopics: boolean }) {
  const { t } = useTranslation();
  return (
    <ListStatus
      status="empty"
      message={hasTopics ? t('home.noTopicChannelsPhone') : t('home.noTopicsPhone')}
      action={{ label: t('home.goToChannels'), onPress: () => router.navigate('/channel-browser') }}
    />
  );
}

function PlanList({
  items,
  onPressItem,
  onRemoveItem,
}: {
  items: readonly PlanItem[];
  onPressItem: (item: PlanItem) => void;
  onRemoveItem: (item: PlanItem) => void;
}) {
  const { t } = useTranslation();
  const { library, subscribedChannels } = useChannelInbox();
  const channelsById = useChannelsById(subscribedChannels);

  if (items.length === 0) {
    return (
      <ListStatus
        status="empty"
        message={t('home.emptyPlanPhone')}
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
      onRemove={onRemoveItem}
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
  const { t } = useTranslation();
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
          {t('home.latestInTopics')}
        </Text>
      </View>
      {topicsWithVideos.length === 0 ? (
        isCheckingForShorts ? (
          <ListStatus status="loading" />
        ) : (
          <ListStatus status="empty" message={t('home.noTopicVideos')} />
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
  const playVideo = usePlayVideo();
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

const VIDBENTO_LOGO = require('../../../../assets/vidbento-logo.png');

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
  trialNotice: {
    marginHorizontal: spacing.medium,
    marginBottom: spacing.medium,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  logo: {
    width: 26,
    height: 26,
  },
  title: {
    flex: 1,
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
  selectionHeader: {
    gap: spacing.medium,
  },
  selectionTitle: {
    flexShrink: 1,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
});
