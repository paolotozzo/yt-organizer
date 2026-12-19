import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CardGrid } from '@/components/CardGrid';
import { ListStatus } from '@/components/ListStatus';
import { PillButton } from '@/components/PillButton';
import { getFolderNamesOfChannel, type FolderLibrary } from '@/features/folders/folderLibrary';
import { AccountMenuButton } from '@/features/home/components/AccountMenuButton';
import {
  DESKTOP_PAGE_PADDING,
  DesktopPageHeader,
  RefreshButton,
} from '@/features/layout/DesktopPageHeader';
import { describeUnfinishedVideo } from '@/features/player/describeUnfinishedVideo';
import { usePlayVideo } from '@/features/player/WatchQueueProvider';
import type { UnfinishedVideo } from '@/features/player/watchProgress';
import { HideShortsToggle } from '@/features/shorts/components/HideShortsToggle';
import { formatTimeAgo } from '@/features/sorting/formatRelativeTime';
import { BudgetPicker } from '@/features/today/components/BudgetPicker';
import { usePlanSummary } from '@/features/today/components/DailyPlanCard';
import type { PlanItem } from '@/features/today/dailyPlan';
import {
  DAILY_BUDGET_CHOICES_MINUTES,
  type TodayBriefing,
  type TopicFeed,
} from '@/features/today/useTodayBriefing';
import type { TopicVideo } from '@/features/topics/topicFeed';
import { VIDEO_TILE_TARGET_WIDTH, VideoTile } from '@/features/videos/components/VideoTile';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

type HomeDesktopViewProps = {
  briefing: TodayBriefing;
  /** The line under the title: what Home shows, or how its data is doing. */
  statusText: string;
  library: FolderLibrary;
  planTopicNames: readonly string[];
  unfinishedVideos: readonly UnfinishedVideo[];
  getChannelTitle: (channelId: string) => string;
  now: number;
  onPlayPlanItem: (item: PlanItem) => void;
  onRemovePlanItem: (item: PlanItem) => void;
  onPlayFromList: (videoId: string, videos: readonly TopicVideo[]) => void;
};

/**
 * Home in the web app's desktop layout: today's plan with its videos in one panel, then the
 * videos to continue and each topic's newest, all as rows of video cards across the window.
 */
export function HomeDesktopView({
  briefing,
  statusText,
  library,
  planTopicNames,
  unfinishedVideos,
  getChannelTitle,
  now,
  onPlayPlanItem,
  onRemovePlanItem,
  onPlayFromList,
}: HomeDesktopViewProps) {
  const { t } = useTranslation();
  const { feeds } = briefing;
  const continueWatching =
    unfinishedVideos.length > 0 ? (
      <ContinueWatchingSection unfinishedVideos={unfinishedVideos} />
    ) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <DesktopPageHeader
        title={t('home.title')}
        subtitle={statusText}
        leading={
          <Image source={VIDBENTO_LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
        }
      >
        {briefing.channelCount > 0 ? (
          <>
            <HideShortsToggle />
            <RefreshButton isRefreshing={feeds.isRefreshing} onRefresh={feeds.refresh} />
          </>
        ) : null}
        <AccountMenuButton />
      </DesktopPageHeader>

      {briefing.channelCount === 0 ? (
        <>
          <ListStatus
            status="empty"
            message={
              library.folders.length > 0 ? t('home.noTopicChannelsPhone') : t('home.noTopicsPhone')
            }
            action={{
              label: t('home.goToChannels'),
              onPress: () => router.navigate('/channel-browser'),
            }}
          />
          {continueWatching}
        </>
      ) : !feeds.hasReadCache ? (
        <>
          <ListStatus status="loading" />
          {continueWatching}
        </>
      ) : (
        <>
          <PlanPanel
            briefing={briefing}
            library={library}
            planTopicNames={planTopicNames}
            getChannelTitle={getChannelTitle}
            onPlayPlanItem={onPlayPlanItem}
            onRemovePlanItem={onRemovePlanItem}
          />

          {continueWatching}

          <LatestByTopic
            topicFeeds={briefing.topicFeeds}
            isCheckingForShorts={briefing.isCheckingForShorts}
            getChannelTitle={getChannelTitle}
            now={now}
            onPlay={onPlayFromList}
          />
        </>
      )}
    </ScrollView>
  );
}

/**
 * Today's plan as one panel: how long it is and how much of it was watched, the time budget
 * and "New selection" that change it, and the planned videos themselves.
 */
function PlanPanel({
  briefing,
  library,
  planTopicNames,
  getChannelTitle,
  onPlayPlanItem,
  onRemovePlanItem,
}: Pick<
  HomeDesktopViewProps,
  | 'briefing'
  | 'library'
  | 'planTopicNames'
  | 'getChannelTitle'
  | 'onPlayPlanItem'
  | 'onRemovePlanItem'
>) {
  const { t } = useTranslation();
  const { plan } = briefing;
  const { plannedLabel, watchedFraction, videoSummary, progressText } = usePlanSummary(
    plan,
    planTopicNames,
  );

  return (
    <View style={styles.planPanel}>
      <View style={styles.planHeader}>
        <Text style={styles.sectionTitle} numberOfLines={1} accessibilityRole="header">
          {t('today.yourPlan')}
        </Text>
        <View style={styles.planActions}>
          <BudgetPicker
            choicesMinutes={DAILY_BUDGET_CHOICES_MINUTES}
            selectedMinutes={briefing.budgetMinutes}
            onSelect={briefing.setBudgetMinutes}
          />
          <PillButton
            label={t('home.reshuffle')}
            iconName="shuffle-variant"
            accessibilityHint={t('home.reshuffleHint')}
            onPress={briefing.createNewPlan}
          />
        </View>
      </View>

      <View style={styles.planStats}>
        <Text style={styles.planTotal}>{plannedLabel}</Text>
        <View style={styles.planDetails}>
          <Text style={styles.planSummary} numberOfLines={2}>
            {videoSummary}
          </Text>
          <View style={styles.planProgress}>
            <View
              style={styles.planTrack}
              accessible
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(watchedFraction * 100) }}
            >
              <View style={[styles.planFill, { width: `${watchedFraction * 100}%` }]} />
            </View>
            <Text style={styles.planProgressText}>{progressText}</Text>
          </View>
        </View>
      </View>
      {plan.hasEstimatedDurations ? (
        <Text style={styles.planNote}>{t('today.estimateNote')}</Text>
      ) : null}

      <View style={styles.planVideos}>
        {!briefing.isPlanReady ? (
          <ListStatus status="loading" />
        ) : plan.items.length === 0 ? (
          <ListStatus status="empty" message={t('home.emptyPlanPhone')} />
        ) : (
          <CardGrid
            items={plan.items}
            keyExtractor={(item) => item.video.videoId}
            targetCardWidth={VIDEO_TILE_TARGET_WIDTH}
            renderCard={(item) => (
              <PlanTile
                item={item}
                rank={plan.items.indexOf(item) + 1}
                channelTitle={getChannelTitle(item.video.channelId)}
                topicName={getFolderNamesOfChannel(library, item.video.channelId)[0] ?? null}
                onPress={onPlayPlanItem}
                onRemove={onRemovePlanItem}
              />
            )}
          />
        )}
      </View>
    </View>
  );
}

function SectionHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** "See all" at the end of a section's header. */
function SeeAllLink({
  accessibilityLabel,
  onPress,
}: {
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={(state) => [
        styles.seeAll,
        isHovered(state) && styles.hoveredSeeAll,
        state.pressed && styles.pressedSeeAll,
      ]}
    >
      <Text style={styles.seeAllText}>{t('today.seeAll')}</Text>
    </Pressable>
  );
}

function PlanTile({
  item,
  rank,
  channelTitle,
  topicName,
  onPress,
  onRemove,
}: {
  item: PlanItem;
  /** Position in the plan, from 1. */
  rank: number;
  channelTitle: string;
  topicName: string | null;
  onPress: (item: PlanItem) => void;
  onRemove: (item: PlanItem) => void;
}) {
  const { t } = useTranslation();
  const { video } = item;
  const lengthLabel = `${item.isDurationEstimated ? '~' : ''}${formatMinutes(item.durationSeconds)}`;

  return (
    <VideoTile
      videoId={video.videoId}
      thumbnailUrl={video.thumbnailUrl}
      title={video.title}
      details={[channelTitle, lengthLabel].filter(Boolean).join(' · ')}
      eyebrow={[String(rank).padStart(2, '0'), topicName?.toUpperCase()].filter(Boolean).join(' · ')}
      isWatched={item.isWatched}
      accessibilityHint={t('videos.playHint')}
      onPress={() => onPress(item)}
      action={{
        iconName: 'close',
        accessibilityLabel: t('today.notForMe', { title: video.title }),
        onPress: () => onRemove(item),
      }}
    />
  );
}

/** The videos played last, as many as fit one row; "See all" opens the rest. */
function ContinueWatchingSection({
  unfinishedVideos,
}: {
  unfinishedVideos: readonly UnfinishedVideo[];
}) {
  const { t } = useTranslation();
  const playVideo = usePlayVideo();

  return (
    <View style={styles.section}>
      <SectionHeader title={t('yourList.continueWatching')}>
        <SeeAllLink
          accessibilityLabel={t('today.seeAllOf', { topic: t('yourList.continueWatching') })}
          onPress={() => router.push('/continue-watching')}
        />
      </SectionHeader>
      <CardGrid
        items={unfinishedVideos}
        keyExtractor={({ video }) => video.videoId}
        targetCardWidth={VIDEO_TILE_TARGET_WIDTH}
        maxRows={1}
        renderCard={(unfinishedVideo) => (
          <VideoTile
            videoId={unfinishedVideo.video.videoId}
            thumbnailUrl={unfinishedVideo.video.thumbnailUrl}
            title={unfinishedVideo.video.title}
            details={describeUnfinishedVideo(unfinishedVideo)}
            accessibilityHint={t('home.continueHint')}
            onPress={() =>
              playVideo(
                unfinishedVideo.video.videoId,
                unfinishedVideos.map(({ video }) => video),
              )
            }
          />
        )}
      />
    </View>
  );
}

/** Each topic's newest videos, as many as fit one row; "See all" opens the topic. */
function LatestByTopic({
  topicFeeds,
  isCheckingForShorts,
  getChannelTitle,
  now,
  onPlay,
}: {
  topicFeeds: readonly TopicFeed[];
  /** New videos are held back until Hide Shorts can tell them apart, so none may show yet. */
  isCheckingForShorts: boolean;
  getChannelTitle: (channelId: string) => string;
  now: number;
  onPlay: (videoId: string, videos: readonly TopicVideo[]) => void;
}) {
  const { t } = useTranslation();
  const topicsWithVideos = topicFeeds.filter((topicFeed) => topicFeed.videos.length > 0);

  if (topicsWithVideos.length === 0) {
    return (
      <View style={styles.section}>
        <SectionHeader title={t('home.latestInTopics')} />
        {isCheckingForShorts ? (
          <ListStatus status="loading" />
        ) : (
          <ListStatus status="empty" message={t('home.noTopicVideos')} />
        )}
      </View>
    );
  }

  return topicsWithVideos.map(({ folder, videos }) => (
    <View key={folder.id} style={styles.section}>
      <SectionHeader title={folder.name}>
        <SeeAllLink
          accessibilityLabel={t('today.seeAllOf', { topic: folder.name })}
          onPress={() =>
            router.push({ pathname: '/topic/[folderId]', params: { folderId: folder.id } })
          }
        />
      </SectionHeader>
      <CardGrid
        items={videos}
        keyExtractor={(video) => video.videoId}
        targetCardWidth={VIDEO_TILE_TARGET_WIDTH}
        maxRows={1}
        renderCard={(video) => (
          <VideoTile
            videoId={video.videoId}
            thumbnailUrl={video.thumbnailUrl}
            title={video.title}
            details={[getChannelTitle(video.channelId), formatTimeAgo(video.publishedAt, now)]
              .filter(Boolean)
              .join(' · ')}
            accessibilityHint={t('videos.playHint')}
            onPress={() => onPlay(video.videoId, videos)}
          />
        )}
      />
    </View>
  ));
}

const VIDBENTO_LOGO = require('../../../../assets/vidbento-logo.png');

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: DESKTOP_PAGE_PADDING,
    paddingBottom: DESKTOP_PAGE_PADDING * 2,
  },
  logo: {
    width: 30,
    height: 30,
  },
  planPanel: {
    padding: spacing.large,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  planHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
  },
  planActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  planStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.large,
    rowGap: spacing.small,
    marginTop: spacing.small,
  },
  planTotal: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: '800',
  },
  planDetails: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 280,
    gap: spacing.small,
  },
  planSummary: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  planProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  // No wider than a bar reads well: across a wide window it would be a line, not a bar.
  planTrack: {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: 360,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.surfaceBorder,
  },
  planFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  planProgressText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  planNote: {
    marginTop: spacing.small,
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  planVideos: {
    marginTop: spacing.large,
  },
  section: {
    marginTop: DESKTOP_PAGE_PADDING,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
    minHeight: 40,
    marginBottom: spacing.small,
  },
  sectionTitle: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  seeAll: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  hoveredSeeAll: {
    backgroundColor: colors.surfaceHovered,
  },
  pressedSeeAll: {
    opacity: 0.7,
  },
  seeAllText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
});
