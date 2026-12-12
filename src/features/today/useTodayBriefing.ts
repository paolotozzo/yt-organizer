import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import type { TopicFolder } from '@/features/folders/folderLibrary';
import { useShortsFilter } from '@/features/shorts/useShortsFilter';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';
import {
  mergeChannelVideos,
  RECENT_UPLOAD_AGE_MILLISECONDS,
  type TopicVideo,
} from '@/features/topics/topicFeed';
import {
  useChannelFeedVideos,
  type ChannelFeedVideos,
} from '@/features/topics/useChannelFeedVideos';
import { useVideoLengths } from '@/features/videos/useVideoLengths';
import { useCurrentTime } from '@/utils/useCurrentTime';
import { usePersistedNumber } from '@/utils/usePersistedNumber';

import { describePlan, pickRandomPlanVideoIds, type DailyPlan } from './dailyPlan';
import { useSavedPlan, type SavedPlan } from './useSavedPlan';

/** Home's subtitle while there is nothing to report. */
export const BRIEFING_DESCRIPTION = 'Made from this week’s uploads in your topics';

/** The budgets offered on the plan card, in minutes. */
export const DAILY_BUDGET_CHOICES_MINUTES = [15, 30, 60, 90, 120, 150, 180] as const;
const DEFAULT_DAILY_BUDGET_MINUTES = 30;
const DAILY_BUDGET_STORAGE_KEY = 'today:budgetMinutes';

export type TopicFeed = {
  folder: TopicFolder;
  videos: TopicVideo[];
};

export type TodayBriefing = {
  feeds: ChannelFeedVideos;
  /** How many channels are filed in at least one topic; the briefing only reads those. */
  channelCount: number;
  /**
   * Each topic with the uploads of all its channels, newest first, in display order, without
   * Shorts while Hide Shorts is on.
   */
  topicFeeds: TopicFeed[];
  plan: DailyPlan;
  budgetMinutes: number;
  setBudgetMinutes: (minutes: number) => void;
  /** Replaces the plan with another random pick; repeats are possible. */
  createNewPlan: () => void;
  /** True while Hide Shorts holds back new videos whose length is still being looked up. */
  isCheckingForShorts: boolean;
  /** False while there is nothing to pick from yet or the plan is being prepared. */
  isPlanReady: boolean;
};

/**
 * The viewing plan and topic feeds Home shows, computed on the device from the free RSS feeds of
 * the channels in the user's topics, the watch progress the player records, and the topics. Only
 * video lengths come from the Data API (1 quota unit per 50 new videos), for the plan and, while
 * Hide Shorts is on, to tell Shorts apart.
 */
export function useTodayBriefing(): TodayBriefing {
  const { session } = useAuth();
  const { library, subscribedChannels } = useChannelInbox();
  const { getProgress } = useWatchProgress();
  const now = useCurrentTime();
  const budget = usePersistedNumber(DAILY_BUDGET_STORAGE_KEY, DEFAULT_DAILY_BUDGET_MINUTES);
  const userId = session?.user.id ?? '';
  const { savedPlan, isLoaded: isSavedPlanLoaded, savePlan } = useSavedPlan(userId);

  const channelIds = useMemo(
    () => getChannelIdsInAnyTopic(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const feeds = useChannelFeedVideos(channelIds);

  const allVideos = useMemo(
    () => mergeChannelVideos(channelIds, feeds.videosByChannelId),
    [channelIds, feeds.videosByChannelId],
  );
  // Only uploads young enough for the plan need a length.
  const recentVideoIds = useMemo(
    () =>
      allVideos
        .filter((video) => now - video.publishedAt <= RECENT_UPLOAD_AGE_MILLISECONDS)
        .map((video) => video.videoId),
    [allVideos, now],
  );
  const { lengthsByVideoId, isSettled: areDurationsSettled } = useVideoLengths(recentVideoIds);
  const durationSecondsByVideoId = useMemo(
    () =>
      new Map(
        [...lengthsByVideoId].map(([videoId, length]) => [videoId, length.durationSeconds]),
      ),
    [lengthsByVideoId],
  );
  const shortsFilter = useShortsFilter(allVideos);
  const { withoutShorts, isHidingShorts } = shortsFilter;
  const videosToShow = useMemo(() => withoutShorts(allVideos), [allVideos, withoutShorts]);

  const topicFeeds = useMemo<TopicFeed[]>(
    () =>
      library.folders.map((folder) => {
        const topicChannelIds = getTopicChannels(library, folder, subscribedChannels).map(
          (channel) => channel.channelId,
        );
        return {
          folder,
          videos: withoutShorts(mergeChannelVideos(topicChannelIds, feeds.videosByChannelId)),
        };
      }),
    [feeds.videosByChannelId, library, subscribedChannels, withoutShorts],
  );

  const budgetMinutes = budget.value;
  const pickPlan = useCallback(
    () =>
      pickRandomPlanVideoIds(videosToShow, {
        now: Date.now(),
        budgetSeconds: budgetMinutes * 60,
        getProgress,
        durationSecondsByVideoId,
        random: Math.random,
      }),
    [budgetMinutes, durationSecondsByVideoId, getProgress, videosToShow],
  );
  const createNewPlan = useCallback(
    () => savePlan({ videoIds: pickPlan(), budgetMinutes, excludesShorts: isHidingShorts }),
    [budgetMinutes, isHidingShorts, pickPlan, savePlan],
  );

  // Picking waits for the stored plan, the feeds and the lengths, so a plan is never made
  // from half the data. A plan is kept until the budget or Hide Shorts changes or the user asks
  // for another; an empty one is retried whenever there may be new videos to pick from.
  const isDataReady =
    isSavedPlanLoaded &&
    budget.isLoaded &&
    feeds.hasReadCache &&
    feeds.checkProgress === null &&
    areDurationsSettled &&
    shortsFilter.isSettled;
  const isSavedPlanCurrent =
    savedPlan !== null && isPlanMadeFor(savedPlan, budgetMinutes, isHidingShorts);

  // Later checks, when coming back to the app, leave the plan on screen.
  const [hasDataBeenReady, setHasDataBeenReady] = useState(false);

  if (isDataReady && !hasDataBeenReady) {
    setHasDataBeenReady(true);
  }

  useEffect(() => {
    if (!isDataReady) {
      return;
    }

    if (isSavedPlanCurrent && savedPlan.videoIds.length > 0) {
      return;
    }

    const videoIds = pickPlan();

    if (!isSavedPlanCurrent || videoIds.length > 0) {
      savePlan({ videoIds, budgetMinutes, excludesShorts: isHidingShorts });
    }
  }, [
    budgetMinutes,
    isDataReady,
    isHidingShorts,
    isSavedPlanCurrent,
    pickPlan,
    savePlan,
    savedPlan,
  ]);

  const videosById = useMemo(
    () => new Map(allVideos.map((video) => [video.videoId, video])),
    [allVideos],
  );
  const plan = useMemo(
    () =>
      describePlan(savedPlan?.videoIds ?? [], videosById, getProgress, durationSecondsByVideoId),
    [durationSecondsByVideoId, getProgress, savedPlan, videosById],
  );

  return {
    feeds,
    channelCount: channelIds.length,
    topicFeeds,
    plan,
    budgetMinutes,
    setBudgetMinutes: budget.setValue,
    createNewPlan,
    isCheckingForShorts: shortsFilter.isCheckingLengths,
    isPlanReady: hasDataBeenReady && isSavedPlanCurrent,
  };
}

/** Whether a stored plan was picked with the current budget and Hide Shorts choice. */
function isPlanMadeFor(plan: SavedPlan, budgetMinutes: number, isHidingShorts: boolean): boolean {
  return plan.budgetMinutes === budgetMinutes && (plan.excludesShorts ?? false) === isHidingShorts;
}
