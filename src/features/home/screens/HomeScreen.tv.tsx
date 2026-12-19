import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvButton } from '@/components/tv/TvButton';
import { type TvChoice, TvChoiceDialog } from '@/components/tv/TvChoiceDialog';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { describeDataStatus } from '@/features/dataStatus/describeDataStatus';
import { useContinueWatching } from '@/features/home/useContinueWatching';
import { useTvScreenFirstFocus } from '@/features/navigation/tvMainTabsFocus';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { usePlayVideo, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { useTrialNotice } from '@/features/pro/useTrialNotice';
import { TvHideShortsChip } from '@/features/shorts/components/tv/TvHideShortsChip';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { TopicVideo } from '@/features/topics/topicFeed';
import type { DailyPlan } from '@/features/today/dailyPlan';
import {
  describeBriefing,
  DAILY_BUDGET_CHOICES_MINUTES,
  useTodayBriefing,
} from '@/features/today/useTodayBriefing';
import {
  TvVideoRowList,
  type TvVideoRowData,
} from '@/features/videos/components/tv/TvVideoRowList';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

/** Enough of each topic to browse; the Topics section has the rest. */
const LATEST_VIDEOS_PER_TOPIC = 10;

/**
 * Home on Google TV, where the app opens, with the same content as the phone's: videos to
 * continue, the random viewing plan sized to the time picked with the time selector, as a row to
 * play through, then the newest videos of each topic. The app starts on Home's menu item, beside
 * it, and Right from there goes to the first video.
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return <StatusView status="loading" message={t('home.preparing')} />;
  }

  if (inbox.subscriptionsState.status === 'failed') {
    return (
      <StatusView
        status="failed"
        errorMessage={inbox.subscriptionsState.errorMessage}
        onRetry={inbox.refreshSubscriptions}
      />
    );
  }

  return <HomeBriefingView />;
}

function HomeBriefingView() {
  const { t } = useTranslation();
  const briefing = useTodayBriefing();
  const { subscribedChannels } = useChannelInbox();
  const playVideo = usePlayVideo();
  const unfinishedVideos = useContinueWatching();
  const { notice: trialNotice } = useTrialNotice();
  const [firstCardView, setFirstCardView] = useState<TvFocusableView | null>(null);
  useTvScreenFirstFocus(firstCardView);
  const now = useCurrentTime();
  const { feeds, isPlanReady } = briefing;
  const channelsById = useMemo(
    () => new Map(subscribedChannels.map((channel) => [channel.channelId, channel])),
    [subscribedChannels],
  );

  const planVideos = useMemo(
    () => toPlanQueue(briefing.plan, channelsById),
    [briefing.plan, channelsById],
  );
  const topicRows = useMemo(
    () =>
      briefing.topicFeeds
        .filter((topicFeed) => topicFeed.videos.length > 0)
        .map(({ folder, videos }) => ({
          key: folder.id,
          title: t('home.latestIn', { topic: folder.name }),
          videos: videos
            .slice(0, LATEST_VIDEOS_PER_TOPIC)
            .map((video) => toQueuedVideo(video, channelsById.get(video.channelId))),
        })),
    [briefing.topicFeeds, channelsById, t],
  );

  const rows = useMemo<TvVideoRowData[]>(
    () => [
      // The queue comes right under Reshuffle, so a new queue shows where the user is looking.
      ...(isPlanReady && planVideos.length > 0
        ? [
            {
              key: 'queue',
              title: t('home.queueWithTime', { time: describePlanTime(briefing.plan) }),
              videos: planVideos,
            },
          ]
        : []),
      ...(unfinishedVideos.length > 0
        ? [
            {
              key: 'continueWatching',
              title: t('yourList.continueWatching'),
              videos: unfinishedVideos.map(({ video }) => video),
            },
          ]
        : []),
      ...(feeds.hasReadCache ? topicRows : []),
    ],
    [briefing.plan, feeds.hasReadCache, isPlanReady, planVideos, t, topicRows, unfinishedVideos],
  );

  const firstUnwatchedItem = briefing.plan.items.find((item) => !item.isWatched);
  const playAll = useCallback(() => {
    if (firstUnwatchedItem) {
      playVideo(firstUnwatchedItem.video.videoId, planVideos);
    }
  }, [firstUnwatchedItem, planVideos, playVideo]);

  const queueMessage = describeMissingQueue({
    isPlanReady,
    hasPlanVideos: planVideos.length > 0,
    hasRows: rows.length > 0,
  });

  const header = (
    <View style={styles.headerSections}>
      <View style={styles.header}>
        <View style={styles.headerTexts}>
          <Text style={styles.title} accessibilityRole="header">
            {t('home.title')}
          </Text>
          <Text style={styles.subtitle}>
            {describeDataStatus({
              feeds,
              isCheckingForShorts: briefing.isCheckingForShorts,
              usualText: describeBriefing(),
              now,
            })}
          </Text>
        </View>
        <TvHideShortsChip />
      </View>

      {trialNotice ? (
        <Text style={styles.message}>{t(`pro.trialNotice.${trialNotice}.tv`)}</Text>
      ) : null}

      {briefing.channelCount === 0 ? (
        <Text style={styles.message}>{t('home.noTopicChannelsTv')}</Text>
      ) : !feeds.hasReadCache ? (
        <Text style={styles.message}>{t('home.preparing')}</Text>
      ) : (
        <>
          <TvFocusRow style={styles.controls}>
            <TvDailyTimePicker
              budgetMinutes={briefing.budgetMinutes}
              onPick={briefing.setBudgetMinutes}
            />
            {firstUnwatchedItem ? (
              <TvButton label={t('home.playAll')} iconName="play" onPress={playAll} />
            ) : null}
            <TvButton
              label={t('home.reshuffle')}
              iconName="shuffle-variant"
              onPress={briefing.createNewPlan}
            />
          </TvFocusRow>

          {queueMessage ? <Text style={styles.message}>{queueMessage}</Text> : null}
        </>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <TvVideoRowList
        rows={rows}
        now={now}
        onPlay={playVideo}
        header={header}
        onFirstCardView={setFirstCardView}
      />
    </View>
  );
}

/** The plan's videos in order, showing the length the plan counted when YouTube reported it. */
function toPlanQueue(
  plan: DailyPlan,
  channelsById: ReadonlyMap<string, SubscribedChannel>,
): QueuedVideo[] {
  return plan.items.map((item) => ({
    ...toQueuedVideo(item.video, channelsById.get(item.video.channelId)),
    durationSeconds: item.isDurationEstimated ? item.video.durationSeconds : item.durationSeconds,
  }));
}

function toQueuedVideo(video: TopicVideo, channel: SubscribedChannel | undefined): QueuedVideo {
  return {
    ...video,
    channelTitle: channel?.title ?? '',
    channelThumbnailUrl: channel?.thumbnailUrl ?? null,
  };
}

/**
 * Why there is no queue to show, if that is worth a line. While it is being prepared with other
 * rows on screen it isn't: the line would push them down and back up.
 */
function describeMissingQueue({
  isPlanReady,
  hasPlanVideos,
  hasRows,
}: {
  isPlanReady: boolean;
  hasPlanVideos: boolean;
  hasRows: boolean;
}): string | null {
  if (!isPlanReady) {
    return hasRows ? null : i18n.t('home.preparingQueue');
  }

  return hasPlanVideos
    ? null
    : i18n.t('home.emptyPlanTv');
}

/** "45 min, 15 min watched", with "about" when some lengths are guesses. */
function describePlanTime(plan: DailyPlan): string {
  const plannedTime = formatMinutes(plan.plannedSeconds);
  const planned = plan.hasEstimatedDurations
    ? i18n.t('home.aboutTime', { time: plannedTime })
    : plannedTime;
  return plan.watchedSeconds > 0
    ? i18n.t('home.plannedAndWatched', { planned, watched: formatMinutes(plan.watchedSeconds) })
    : planned;
}

/** Labels are read when the dialog shows, so they are in the app's current language. */
const DAILY_TIME_CHOICES: readonly TvChoice<number>[] = DAILY_BUDGET_CHOICES_MINUTES.map(
  (minutes) => ({
    value: minutes,
    get label() {
      return formatMinutes(minutes * 60);
    },
  }),
);

/** The time for today's plan: a button showing the current time that opens the choices. */
function TvDailyTimePicker({
  budgetMinutes,
  onPick,
}: {
  budgetMinutes: number;
  onPick: (minutes: number) => void;
}) {
  const { t } = useTranslation();
  const [isDialogVisible, setIsDialogVisible] = useState(false);

  return (
    <>
      <TvButton
        label={t('home.timeTodayValue', { time: formatMinutes(budgetMinutes * 60) })}
        iconName="clock-outline"
        onPress={() => setIsDialogVisible(true)}
      />
      <TvChoiceDialog
        isVisible={isDialogVisible}
        title={t('home.timeToday')}
        choices={DAILY_TIME_CHOICES}
        selectedValue={budgetMinutes}
        onPick={(minutes) => {
          onPick(minutes);
          setIsDialogVisible(false);
        }}
        onClose={() => setIsDialogVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerSections: {
    gap: tvSpacing.large,
    paddingBottom: tvSpacing.large,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
    paddingHorizontal: tvSpacing.large,
  },
  headerTexts: {
    flex: 1,
    gap: 2,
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
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.small,
    paddingHorizontal: tvSpacing.large,
  },
  message: {
    paddingHorizontal: tvSpacing.large,
    color: colors.textSecondary,
    fontSize: tvFontSizes.title,
  },
});
