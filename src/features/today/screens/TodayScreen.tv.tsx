import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { TvButton } from '@/components/tv/TvButton';
import { type TvChoice, TvChoiceDialog } from '@/components/tv/TvChoiceDialog';
import { TvFocusRow } from '@/components/tv/TvFocusRow';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useWatchQueue, type QueuedVideo } from '@/features/player/WatchQueueProvider';
import { TvHideShortsChip } from '@/features/shorts/components/tv/TvHideShortsChip';
import { SHORTS_CHECK_MESSAGE } from '@/features/shorts/useShortsFilter';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import {
  describeCheckProgress,
  describeUncheckedChannels,
} from '@/features/topics/feedCheckMessages';
import type { TopicVideo } from '@/features/topics/topicFeed';
import type { DailyPlan } from '@/features/today/dailyPlan';
import {
  DAILY_BUDGET_CHOICES_MINUTES,
  useTodayBriefing,
  type TodayBriefing,
} from '@/features/today/useTodayBriefing';
import { TvVideoRow } from '@/features/videos/components/tv/TvVideoRow';
import { TvVideoRowList } from '@/features/videos/components/tv/TvVideoRowList';
import { formatMinutes } from '@/features/videos/videoFormatting';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';
import { useCurrentTime } from '@/utils/useCurrentTime';

/** Enough of each topic to browse; the Topics section has the rest. */
const LATEST_VIDEOS_PER_TOPIC = 10;

/**
 * Today on Google TV: the same random viewing plan as the phone, sized to the time picked with
 * the time selector, as a row to play through; then the newest videos of each topic.
 */
export function TodayScreen() {
  const inbox = useChannelInbox();

  if (!inbox.isLibraryLoaded || inbox.subscriptionsState.status === 'loading') {
    return <StatusView status="loading" message="Preparing your day…" />;
  }

  return <TodayBriefingView />;
}

function TodayBriefingView() {
  const briefing = useTodayBriefing();
  const { subscribedChannels } = useChannelInbox();
  const { playVideo } = useWatchQueue();
  const now = useCurrentTime();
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

  const firstUnwatchedItem = briefing.plan.items.find((item) => !item.isWatched);
  const playAll = useCallback(() => {
    if (firstUnwatchedItem) {
      playVideo(firstUnwatchedItem.video.videoId, planVideos);
    }
  }, [firstUnwatchedItem, planVideos, playVideo]);

  const header = (
    <View style={styles.headerSections}>
      <View style={styles.header}>
        <View style={styles.headerTexts}>
          <Text style={styles.title} accessibilityRole="header">
            Today
          </Text>
          <Text style={styles.subtitle}>{describeBriefingStatus(briefing)}</Text>
        </View>
        <TvHideShortsChip />
      </View>

      {briefing.channelCount === 0 ? (
        <Text style={styles.message}>
          Your plan is built from the channels in your topics. File some channels into topics on
          your phone to get started.
        </Text>
      ) : !briefing.feeds.hasReadCache ? (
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

          {briefing.isPlanReady && planVideos.length > 0 ? (
            <TvVideoRow
              title={`Your queue · ${describePlanTime(briefing.plan)}`}
              videos={planVideos}
              now={now}
              onPlay={playVideo}
            />
          ) : (
            <Text style={styles.message}>
              {briefing.isPlanReady
                ? 'No unplayed videos from this week fit your time. Pick a longer time.'
                : 'Preparing your queue…'}
            </Text>
          )}
        </>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <TvVideoRowList
        rows={briefing.feeds.hasReadCache ? topicRows : []}
        now={now}
        onPlay={playVideo}
        header={header}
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

/** "45 min, 15 min watched", with "about" when some lengths are guesses. */
function describePlanTime(plan: DailyPlan): string {
  const planned = `${plan.hasEstimatedDurations ? 'about ' : ''}${formatMinutes(plan.plannedSeconds)}`;
  return plan.watchedSeconds > 0
    ? `${planned}, ${formatMinutes(plan.watchedSeconds)} watched`
    : planned;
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
