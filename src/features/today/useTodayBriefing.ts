import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { openProScreen } from '@/features/pro/openProScreen';
import { isSelectionBudgetAllowed } from '@/features/pro/proAccess';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useWatchProgress } from '@/features/player/WatchProgressProvider';
import { useAccountPreference } from '@/features/preferences/AccountPreferencesProvider';
import { getFolderIdsOfChannel, type TopicFolder } from '@/features/folders/folderLibrary';
import { useHideShortsSetting } from '@/features/shorts/HideShortsProvider';
import { useShortsFilter } from '@/features/shorts/useShortsFilter';
import { useWithLongVideoFeeds } from '@/features/shorts/useWithLongVideoFeeds';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';
import { mergeChannelVideos, type TopicVideo } from '@/features/topics/topicFeed';
import {
  useChannelFeedVideos,
  type ChannelFeedVideos,
} from '@/features/topics/useChannelFeedVideos';
import { useVideoLengths } from '@/features/videos/useVideoLengths';
import { useCurrentTime } from '@/utils/useCurrentTime';

import {
  describePlan,
  pickPlanVideoIds,
  QUEUE_UPLOAD_MAX_AGE_MILLISECONDS,
  type DailyPlan,
} from './dailyPlan';
import { isHeldBackFromQueue } from './queueHistory';
import { useQueueHistory } from './useQueueHistory';
import { useSavedPlan, type SavedPlan } from './useSavedPlan';
import { i18n } from '@/i18n/i18n';

/** Home's subtitle while there is nothing to report. */
export function describeBriefing(): string {
  return i18n.t('today.briefingDescription');
}

/**
 * How long a device waits for the plan of the device where the time budget or Hide Shorts was
 * changed, before it picks one itself (that device may have been closed before it could).
 */
const SYNCED_PLAN_WAIT_MS = 5000;

/** The budgets offered on the plan card, in minutes. */
export const DAILY_BUDGET_CHOICES_MINUTES = [15, 30, 60, 90, 120, 150, 180] as const;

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
  /** Lengths that need Pro; choosing one opens the Pro screen. */
  isBudgetLocked: (minutes: number) => boolean;
  /**
   * Replaces the plan with another pick. Videos of the replaced plan rarely come back, and one
   * passed over this way several times is held back for a few days.
   */
  createNewPlan: () => void;
  /** Takes a video out of the plan for good ("Not for me"). */
  removeFromPlan: (videoId: string) => void;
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
  const budget = useAccountPreference('dailyBudgetMinutes');
  const userId = session?.user.id ?? '';
  const { savedPlan, isLoaded: isSavedPlanLoaded, savePlan } = useSavedPlan(userId);
  const queueHistory = useQueueHistory(userId);

  const channelIds = useMemo(
    () => getChannelIdsInAnyTopic(library, subscribedChannels),
    [library, subscribedChannels],
  );
  const feeds = useChannelFeedVideos(channelIds);
  const videosByChannelId = useWithLongVideoFeeds(channelIds, feeds.videosByChannelId);

  const allVideos = useMemo(
    () => mergeChannelVideos(channelIds, videosByChannelId),
    [channelIds, videosByChannelId],
  );
  // Only uploads young enough for the plan need a length.
  const recentVideoIds = useMemo(
    () =>
      allVideos
        .filter((video) => now - video.publishedAt <= QUEUE_UPLOAD_MAX_AGE_MILLISECONDS)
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
          videos: withoutShorts(mergeChannelVideos(topicChannelIds, videosByChannelId)),
        };
      }),
    [library, subscribedChannels, videosByChannelId, withoutShorts],
  );

  const topicIdsByChannelId = useMemo(
    () =>
      new Map(
        channelIds.map((channelId) => [channelId, getFolderIdsOfChannel(library, channelId)]),
      ),
    [channelIds, library],
  );

  const { access, config, syncUserId } = useProAccess();
  const hideShortsSetting = useHideShortsSetting();
  const isBudgetLocked = useCallback(
    (minutes: number) => !isSelectionBudgetAllowed(minutes, config, access.hasFullAccess),
    [access.hasFullAccess, config],
  );
  // On Free, a length chosen during the trial falls back to the plan's own.
  const budgetMinutes = isBudgetLocked(budget.value)
    ? config.freeSelectionBudgets[0]
    : budget.value;
  const { history, recordPassedOver, recordRemoved } = queueHistory;
  const pickPlan = useCallback(
    (planBudgetMinutes: number, previousPlanVideoIds: readonly string[] = []) => {
      const now = Date.now();
      return pickPlanVideoIds(videosToShow, {
        now,
        budgetSeconds: planBudgetMinutes * 60,
        getProgress,
        durationSecondsByVideoId,
        topicIdsByChannelId,
        isHeldBack: (videoId) => isHeldBackFromQueue(history, videoId, now),
        previousPlanVideoIds: new Set(previousPlanVideoIds),
        random: Math.random,
      });
    },
    [durationSecondsByVideoId, getProgress, history, topicIdsByChannelId, videosToShow],
  );
  const createNewPlan = useCallback(() => {
    const previousVideoIds = savedPlan?.videoIds ?? [];
    const neverPlayedVideoIds = previousVideoIds.filter((videoId) => !getProgress(videoId));

    recordPassedOver(neverPlayedVideoIds);
    savePlan({
      videoIds: pickPlan(budgetMinutes, previousVideoIds),
      budgetMinutes,
      excludesShorts: isHidingShorts,
    });
  }, [budgetMinutes, getProgress, isHidingShorts, pickPlan, recordPassedOver, savePlan, savedPlan]);
  const removeFromPlan = useCallback(
    (videoId: string) => {
      recordRemoved(videoId);

      if (savedPlan) {
        savePlan({
          videoIds: savedPlan.videoIds.filter((plannedVideoId) => plannedVideoId !== videoId),
          budgetMinutes: savedPlan.budgetMinutes,
          excludesShorts: savedPlan.excludesShorts,
        });
      }
    },
    [recordRemoved, savePlan, savedPlan],
  );

  // Picking waits for the stored plan, the feeds and the lengths, so a plan is never made
  // from half the data. A plan is kept until the budget or Hide Shorts changes or the user asks
  // for another; an empty one is retried whenever there may be new videos to pick from.
  const isDataReady =
    isSavedPlanLoaded &&
    queueHistory.isLoaded &&
    budget.isLoaded &&
    feeds.hasReadCache &&
    feeds.checkProgress === null &&
    areDurationsSettled &&
    shortsFilter.isSettled;
  const isSavedPlanCurrent =
    savedPlan !== null && isPlanMadeFor(savedPlan, budgetMinutes, isHidingShorts);

  const { setValue: saveBudgetMinutes } = budget;
  // The new plan is saved with the new budget, so the old plan never shows as out of date and
  // the account's other devices get both together instead of each picking a plan of their own.
  const setBudgetMinutes = useCallback(
    (minutes: number) => {
      if (isBudgetLocked(minutes)) {
        openProScreen();
        return;
      }

      saveBudgetMinutes(minutes);

      if (isDataReady && minutes !== budgetMinutes) {
        savePlan({
          videoIds: pickPlan(minutes),
          budgetMinutes: minutes,
          excludesShorts: isHidingShorts,
        });
      }
    },
    [
      budgetMinutes,
      isBudgetLocked,
      isDataReady,
      isHidingShorts,
      pickPlan,
      saveBudgetMinutes,
      savePlan,
    ],
  );

  const isAwaitingPlanFromOtherDevice = useAwaitedPlanFromOtherDevice({
    isSyncOn: syncUserId !== null,
    savedPlan,
    budgetMinutes,
    isHidingShorts,
    isBudgetSetOnThisDevice: budget.isSetOnThisDevice,
    isHideShortsSetOnThisDevice: hideShortsSetting.isSetOnThisDevice,
  });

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

    if (isAwaitingPlanFromOtherDevice) {
      return;
    }

    const videoIds = pickPlan(budgetMinutes);

    if (!isSavedPlanCurrent || videoIds.length > 0) {
      savePlan({ videoIds, budgetMinutes, excludesShorts: isHidingShorts });
    }
  }, [
    budgetMinutes,
    isAwaitingPlanFromOtherDevice,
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
    setBudgetMinutes,
    isBudgetLocked,
    createNewPlan: access.hasFullAccess ? createNewPlan : openProScreen,
    removeFromPlan,
    isCheckingForShorts: shortsFilter.isCheckingLengths,
    isPlanReady: hasDataBeenReady && isSavedPlanCurrent,
  };
}

/** Whether a stored plan was picked with the current budget and Hide Shorts choice. */
function isPlanMadeFor(plan: SavedPlan, budgetMinutes: number, isHidingShorts: boolean): boolean {
  return plan.budgetMinutes === budgetMinutes && (plan.excludesShorts ?? false) === isHidingShorts;
}

type AwaitedPlanOptions = {
  isSyncOn: boolean;
  savedPlan: SavedPlan | null;
  budgetMinutes: number;
  isHidingShorts: boolean;
  isBudgetSetOnThisDevice: boolean;
  isHideShortsSetOnThisDevice: boolean;
};

/**
 * True while the stored plan was made for another time budget or Hide Shorts choice that some
 * other device changed: that device picks the new plan and syncs it, so this one waits for it
 * rather than picking its own, which would replace that plan and be replaced in turn, flashing
 * different videos on every screen. After SYNCED_PLAN_WAIT_MS this device picks one itself.
 */
function useAwaitedPlanFromOtherDevice({
  isSyncOn,
  savedPlan,
  budgetMinutes,
  isHidingShorts,
  isBudgetSetOnThisDevice,
  isHideShortsSetOnThisDevice,
}: AwaitedPlanOptions): boolean {
  const isBudgetChangedElsewhere =
    savedPlan !== null && savedPlan.budgetMinutes !== budgetMinutes && !isBudgetSetOnThisDevice;
  const isHideShortsChangedElsewhere =
    savedPlan !== null &&
    (savedPlan.excludesShorts ?? false) !== isHidingShorts &&
    !isHideShortsSetOnThisDevice;
  const awaitedSettings =
    isSyncOn &&
    savedPlan !== null &&
    savedPlan.videoIds.length > 0 &&
    (isBudgetChangedElsewhere || isHideShortsChangedElsewhere)
      ? `${budgetMinutes}:${isHidingShorts}`
      : null;
  const [settingsNoLongerAwaited, setSettingsNoLongerAwaited] = useState<string | null>(null);

  useEffect(() => {
    if (awaitedSettings === null) {
      return;
    }

    const timer = setTimeout(
      () => setSettingsNoLongerAwaited(awaitedSettings),
      SYNCED_PLAN_WAIT_MS,
    );
    return () => clearTimeout(timer);
  }, [awaitedSettings]);

  return awaitedSettings !== null && awaitedSettings !== settingsNoLongerAwaited;
}
