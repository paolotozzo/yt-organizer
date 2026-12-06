import type { WatchProgress } from '@/features/player/watchProgress';
import { isVideoWatched } from '@/features/player/watchProgress';
import { RECENT_UPLOAD_AGE_MILLISECONDS, type TopicVideo } from '@/features/topics/topicFeed';

/** Unplayed videos without a known length count as this long, a typical upload. */
export const ESTIMATED_DURATION_SECONDS = 15 * 60;
/** Shorts and teasers don't belong in a viewing plan. */
export const MINIMUM_PLAN_VIDEO_SECONDS = 60;
/** Room for the longest budget, 3 h, even with short videos; it only guards a runaway plan. */
export const MAX_PLAN_ITEM_COUNT = 30;
/** Less time than this left in the budget is not worth another video. */
const MINIMUM_REMAINING_SECONDS = 3 * 60;
/**
 * The last video may run this far past the budget, so a 15 minute plan can end with a 17
 * minute video instead of leaving most of the time unused.
 */
export const ALLOWED_OVERRUN_SECONDS = 5 * 60;

/** Lengths fetched from YouTube; null for videos with no fixed length or gone from YouTube. */
export type DurationLookup = ReadonlyMap<string, number | null>;

export type PlanItem = {
  video: TopicVideo;
  durationSeconds: number;
  /** True when the length is a guess because neither YouTube nor the player reported it. */
  isDurationEstimated: boolean;
  isWatched: boolean;
};

export type DailyPlan = {
  items: PlanItem[];
  plannedSeconds: number;
  /** The planned time of the videos already watched. */
  watchedSeconds: number;
  hasEstimatedDurations: boolean;
};

export type RandomPlanContext = {
  now: number;
  budgetSeconds: number;
  getProgress: (videoId: string) => WatchProgress | undefined;
  durationSecondsByVideoId: DurationLookup;
  /** A number from 0 (inclusive) to 1 (exclusive), like Math.random; tests pass their own. */
  random: () => number;
};

/**
 * A new random plan: the ids of this week's uploads, never played, taken in random order
 * while they fit the budget (the last one may run a little over). Started videos are left
 * out; they live in "Continue watching" instead.
 */
export function pickRandomPlanVideoIds(
  videos: readonly TopicVideo[],
  context: RandomPlanContext,
): string[] {
  const candidates = videos.filter((video) => isRandomPlanCandidate(video, context));
  const pickedVideoIds: string[] = [];
  let remainingSeconds = context.budgetSeconds;

  for (const video of shuffle(candidates, context.random)) {
    if (
      remainingSeconds < MINIMUM_REMAINING_SECONDS ||
      pickedVideoIds.length >= MAX_PLAN_ITEM_COUNT
    ) {
      break;
    }

    const { durationSeconds } = resolveDuration(
      video,
      context.getProgress(video.videoId),
      context.durationSecondsByVideoId,
    );

    if (durationSeconds <= remainingSeconds + ALLOWED_OVERRUN_SECONDS) {
      pickedVideoIds.push(video.videoId);
      remainingSeconds -= durationSeconds;
    }
  }

  return pickedVideoIds;
}

function isRandomPlanCandidate(video: TopicVideo, context: RandomPlanContext): boolean {
  const progress = context.getProgress(video.videoId);
  const { durationSeconds } = resolveDuration(video, progress, context.durationSecondsByVideoId);

  return (
    video.liveStatus === 'none' &&
    context.now - video.publishedAt <= RECENT_UPLOAD_AGE_MILLISECONDS &&
    (progress?.positionSeconds ?? 0) === 0 &&
    !isVideoWatched(progress) &&
    durationSeconds >= MINIMUM_PLAN_VIDEO_SECONDS
  );
}

/**
 * Shows a saved plan with what is known now: lengths that arrived since, and which videos
 * were watched. Videos no longer in any feed are dropped.
 */
export function describePlan(
  plannedVideoIds: readonly string[],
  videosById: ReadonlyMap<string, TopicVideo>,
  getProgress: (videoId: string) => WatchProgress | undefined,
  durationSecondsByVideoId: DurationLookup,
): DailyPlan {
  const items = plannedVideoIds
    .map((videoId) => videosById.get(videoId))
    .filter((video): video is TopicVideo => video !== undefined)
    .map((video): PlanItem => {
      const progress = getProgress(video.videoId);

      return {
        video,
        ...resolveDuration(video, progress, durationSecondsByVideoId),
        isWatched: isVideoWatched(progress),
      };
    });

  return {
    items,
    plannedSeconds: sumDurations(items),
    watchedSeconds: sumDurations(items.filter((item) => item.isWatched)),
    hasEstimatedDurations: items.some((item) => item.isDurationEstimated && !item.isWatched),
  };
}

/** YouTube's length when fetched, else what the player reported, else a typical length. */
export function resolveDuration(
  video: TopicVideo,
  progress: WatchProgress | undefined,
  durationSecondsByVideoId: DurationLookup,
): { durationSeconds: number; isDurationEstimated: boolean } {
  const fetchedDuration = durationSecondsByVideoId.get(video.videoId);

  // No fixed length: zero keeps it out of a new plan, which skips anything this short.
  if (fetchedDuration === null) {
    return { durationSeconds: 0, isDurationEstimated: false };
  }

  const knownDuration =
    video.durationSeconds ??
    fetchedDuration ??
    (progress && progress.durationSeconds > 0 ? progress.durationSeconds : null);

  return knownDuration === null
    ? { durationSeconds: ESTIMATED_DURATION_SECONDS, isDurationEstimated: true }
    : { durationSeconds: knownDuration, isDurationEstimated: false };
}

/** A shuffled copy (Fisher-Yates), so every order is equally likely. */
function shuffle<Item>(items: readonly Item[], random: () => number): Item[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}

function sumDurations(items: readonly PlanItem[]): number {
  return items.reduce((total, item) => total + item.durationSeconds, 0);
}
