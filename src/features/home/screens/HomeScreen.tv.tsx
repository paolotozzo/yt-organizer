import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvButton } from '@/components/tv/TvButton';
import { type TvChoice, TvChoiceDialog } from '@/components/tv/TvChoiceDialog';
import type { TvFocusableView } from '@/components/tv/TvFocusGuide';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { describeDataStatus } from '@/features/dataStatus/describeDataStatus';
import { useContinueWatching } from '@/features/home/useContinueWatching';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useTvStartFocus } from '@/features/navigation/tvMainTabsFocus';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TvHideShortsChip } from '@/features/shorts/components/tv/TvHideShortsChip';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { TopicVideo } from '@/features/topics/topicFeed';
import type { DailyPlan } from '@/features/today/dailyPlan';
import {
  BRIEFING_DESCRIPTION,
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

/** Enough of each topic to browse; the Topics section has the rest. */
const LATEST_VIDEOS_PER_TOPIC = 10;

/**
 * Home on Google TV, where the app opens, with the same content as the phone's: videos to
 * continue, the random viewing plan sized to the time picked with the time selector, as a row to
 * play through, then the newest videos of each topic. The app starts with the focus on the first
 * video.
 */
export function HomeScreen() {
  const inbox = useChannelInbox();
  const hasFailed = inbox.subscriptionsState.status === 'failed';
  useTvStartFocus({ target: null, hasNothingToFocus: hasFailed });

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return <StatusView status="loading" message="Preparing your day…" />;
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
  const briefing = useTodayBriefing();
  const { subscribedChannels } = useChannelInbox();
  const { playVideo } = useWatchQueue();
  const { isLoaded: isWatchProgressLoaded } = useWatchProgress();
  const unfinishedVideos = useContinueWatching();
  const [firstCardView, setFirstCardView] = useState<TvFocusableView | null>(null);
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
          title: `Latest in ${folder.name}`,
          videos: videos
            .slice(0, LATEST_VIDEOS_PER_TOPIC)
            .map((video) => toQueuedVideo(video, channelsById.get(video.channelId))),
        })),
    [briefing.topicFeeds, channelsById],
  );

  const rows = useMemo<TvVideoRowData[]>(
    () => [
      // The queue comes right under Reshuffle, so a new queue shows where the user is looking.
      ...(isPlanReady && planVideos.length > 0
        ? [
            {
              key: 'queue',
              title: `Your queue · ${describePlanTime(briefing.plan)}`,
              videos: planVideos,
            },
          ]
        : []),
      ...(unfinishedVideos.length > 0
        ? [
            {
              key: 'continueWatching',
              title: 'Continue watching',
              videos: unfinishedVideos.map(({ video }) => video),
            },
          ]
        : []),
      ...(feeds.hasReadCache ? topicRows : []),
    ],
    [briefing.plan, feeds.hasReadCache, isPlanReady, planVideos, topicRows, unfinishedVideos],
  );
  const hasCheckedForVideos =
    feeds.hasReadCache && feeds.checkProgress === null && !briefing.isCheckingForShorts;

  useTvStartFocus({
    // The queue comes first, then Continue watching, so the start waits until both are known.
    target:
      isWatchProgressLoaded && (isPlanReady || briefing.channelCount === 0)
        ? firstCardView
        : null,
    hasNothingToFocus:
      isWatchProgressLoaded &&
      rows.length === 0 &&
      (briefing.channelCount === 0 || hasCheckedForVideos),
  });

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
            Home
          </Text>
          <Text style={styles.subtitle}>
            {describeDataStatus({
              feeds,
              isCheckingForShorts: briefing.isCheckingForShorts,
              usualText: BRIEFING_DESCRIPTION,
              now,
            })}
          </Text>
        </View>
        <TvHideShortsChip />
      </View>

      {briefing.channelCount === 0 ? (
        <Text style={styles.message}>
          Your queue is made from the channels in your topics. Create one with Manage topics in
          Topics, or open a channel and choose Topics.
        </Text>
      ) : !feeds.hasReadCache ? (
        <Text style={styles.message}>Preparing your day…</Text>
      ) : (
        <>
          <TvFocusRow style={styles.controls}>
            <TvDailyTimePicker
              budgetMinutes={briefing.budgetMinutes}
              onPick={briefing.setBudgetMinutes}
            />
            {firstUnwatchedItem ? (
              <TvButton label="Play all" iconName="play" onPress={playAll} />
            ) : null}
            <TvButton
              label="Reshuffle"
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
    return hasRows ? null : 'Preparing your queue…';
  }

  return hasPlanVideos
    ? null
    : 'No unplayed videos from the last two weeks fit your time. Pick a longer time.';
}

/** "45 min, 15 min watched", with "about" when some lengths are guesses. */
function describePlanTime(plan: DailyPlan): string {
  const planned = `${plan.hasEstimatedDurations ? 'about ' : ''}${formatMinutes(plan.plannedSeconds)}`;
  return plan.watchedSeconds > 0
    ? `${planned}, ${formatMinutes(plan.watchedSeconds)} watched`
    : planned;
}

const DAILY_TIME_CHOICES: readonly TvChoice<number>[] = DAILY_BUDGET_CHOICES_MINUTES.map(
  (minutes) => ({ value: minutes, label: formatMinutes(minutes * 60) }),
);

/** The time for today's plan: a button showing the current time that opens the choices. */
function TvDailyTimePicker({
  budgetMinutes,
  onPick,
}: {
  budgetMinutes: number;
  onPick: (minutes: number) => void;
}) {
  const [isDialogVisible, setIsDialogVisible] = useState(false);

  return (
    <>
      <TvButton
        label={`Time today: ${formatMinutes(budgetMinutes * 60)}`}
        iconName="clock-outline"
        onPress={() => setIsDialogVisible(true)}
      />
      <TvChoiceDialog
        isVisible={isDialogVisible}
        title="Time today"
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
