import type { WatchProgress } from '@/features/player/watchProgress';
import { isVideoWatched } from '@/features/player/watchProgress';
import type { TopicVideo } from '@/features/topics/topicFeed';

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

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/** The queue looks back this far, so a few days away still leave older unwatched uploads. */
export const QUEUE_UPLOAD_MAX_AGE_MILLISECONDS = 14 * DAY_MILLISECONDS;
/** An upload this old is half as likely to be picked as one from today. */
export const RECENCY_HALF_LIFE_MILLISECONDS = 4 * DAY_MILLISECONDS;
/** No channel fills more of a queue than this, however often it uploads. */
export const MAX_VIDEOS_PER_CHANNEL = 2;
/** A channel already in the queue is this much less likely to get a second video. */
const REPEATED_CHANNEL_WEIGHT = 0.3;
/** On Reshuffle, videos of the replaced queue are this much less likely to come back. */
const PREVIOUS_QUEUE_WEIGHT = 0.1;
/** No video takes more than this share of the budget, so a queue is a mix, not one long video. */
export const MAX_VIDEO_BUDGET_SHARE = 0.4;
/** The share limit never shuts out videos up to this long, so short budgets keep typical uploads. */
export const MIN_VIDEO_LENGTH_LIMIT_SECONDS = 15 * 60;
/** How often a queue is built around one long main video, so long uploads still get their turn. */
export const MAIN_VIDEO_CHANCE = 0.25;
/** The main video of such a queue takes up to this share of the budget; shorter ones fill the rest. */
export const MAX_MAIN_VIDEO_BUDGET_SHARE = 0.7;
/**
 * A video that ends the queue near the budget is preferred only once this little of the budget is
 * left; earlier, a single video as long as the whole budget would end the queue at its first pick.
 */
const QUEUE_CLOSING_BUDGET_SHARE = 0.4;

export type PlanPickContext = {
  now: number;
  budgetSeconds: number;
  getProgress: (videoId: string) => WatchProgress | undefined;
  durationSecondsByVideoId: DurationLookup;
  /** The topics of each channel; the queue takes turns between topics. */
  topicIdsByChannelId: ReadonlyMap<string, readonly string[]>;
  /** Videos the user took out or kept passing over, left out for now (see queueHistory.ts). */
  isHeldBack: (videoId: string) => boolean;
  /** The queue being replaced by a Reshuffle, whose videos should rarely come back. */
  previousPlanVideoIds: ReadonlySet<string>;
  /** A number from 0 (inclusive) to 1 (exclusive), like Math.random; tests pass their own. */
  random: () => number;
};

type PlanCandidate = {
  video: TopicVideo;
  durationSeconds: number;
  /** How likely it is to be picked before channel balance: newer is likelier. */
  weight: number;
  topicIds: readonly string[];
};

/**
 * A new queue from the last two weeks' uploads that were never played. Topics take turns, in a
 * random order, and no channel gets more than two videos, so busy channels and big topics don't
 * crowd out the rest. Within a topic newer uploads are likelier, and on Reshuffle the replaced
 * queue's videos rarely come back. No video takes more than a share of the budget, so the queue
 * is a mix of several, except that now and then one long main video opens it. Once most of the
 * budget is used, a video that can close the queue within a few minutes of it is preferred,
 * whatever its topic, so the queue ends close to the time chosen (the last one may run a little
 * over). Started videos are left out; they live in "Continue watching" instead.
 */
export function pickPlanVideoIds(
  videos: readonly TopicVideo[],
  context: PlanPickContext,
): string[] {
  const candidates = videos
    .filter((video) => isPlanCandidate(video, context))
    .map((video) => toPlanCandidate(video, context));
  const { budgetSeconds } = context;
  const videoLengthLimitSeconds = Math.max(
    MIN_VIDEO_LENGTH_LIMIT_SECONDS,
    budgetSeconds * MAX_VIDEO_BUDGET_SHARE,
  );
  const pickedVideoIds: string[] = [];
  const pickedCountByChannelId = new Map<string, number>();
  let remainingSeconds = budgetSeconds;
  const getChannelBalancedWeight = (candidate: PlanCandidate) =>
    candidate.weight *
    ((pickedCountByChannelId.get(candidate.video.channelId) ?? 0) > 0
      ? REPEATED_CHANNEL_WEIGHT
      : 1);
  const addToQueue = (picked: PlanCandidate) => {
    const { channelId } = picked.video;

    pickedVideoIds.push(picked.video.videoId);
    pickedCountByChannelId.set(channelId, (pickedCountByChannelId.get(channelId) ?? 0) + 1);
    remainingSeconds -= picked.durationSeconds;
  };
  const mainVideo =
    context.random() < MAIN_VIDEO_CHANCE
      ? pickMainVideo(candidates, budgetSeconds, videoLengthLimitSeconds, context.random)
      : undefined;

  if (mainVideo) {
    addToQueue(mainVideo);
  }

  const topicTurns = shuffle(collectTopicIds(candidates), context.random);
  let turn = 0;

  while (
    remainingSeconds >= MINIMUM_REMAINING_SECONDS &&
    pickedVideoIds.length < MAX_PLAN_ITEM_COUNT &&
    topicTurns.length > 0
  ) {
    const fittingCandidates = candidates.filter(
      (candidate) =>
        !pickedVideoIds.includes(candidate.video.videoId) &&
        candidate.durationSeconds <=
          Math.min(remainingSeconds, videoLengthLimitSeconds) + ALLOWED_OVERRUN_SECONDS &&
        (pickedCountByChannelId.get(candidate.video.channelId) ?? 0) < MAX_VIDEOS_PER_CHANNEL,
    );
    const queueClosers =
      remainingSeconds <= budgetSeconds * QUEUE_CLOSING_BUDGET_SHARE
        ? findQueueClosers(fittingCandidates, remainingSeconds)
        : [];
    const topicIndex = turn % topicTurns.length;
    const topicId = topicTurns[topicIndex];
    const topicOptions = fittingCandidates.filter((candidate) =>
      candidate.topicIds.includes(topicId),
    );

    if (queueClosers.length === 0 && topicOptions.length === 0) {
      // Nothing left in this topic fits; the next topic takes its place in the turns.
      topicTurns.splice(topicIndex, 1);
      continue;
    }

    // A video that ends the queue close to the budget wins over the topic's turn: it is the
    // last one, and the queue then lasts about the time chosen.
    addToQueue(
      pickWeighted(
        queueClosers.length > 0 ? queueClosers : topicOptions,
        getChannelBalancedWeight,
        context.random,
      ),
    );
    turn += 1;
  }

  return pickedVideoIds;
}

/**
 * One video longer than a queue usually allows, to open a queue built around it, or undefined
 * when none fits. Newer uploads are likelier, as in the rest of the queue.
 */
function pickMainVideo(
  candidates: readonly PlanCandidate[],
  budgetSeconds: number,
  videoLengthLimitSeconds: number,
  random: () => number,
): PlanCandidate | undefined {
  const longCandidates = candidates.filter(
    (candidate) =>
      candidate.durationSeconds > videoLengthLimitSeconds &&
      candidate.durationSeconds <= budgetSeconds * MAX_MAIN_VIDEO_BUDGET_SHARE,
  );

  return longCandidates.length > 0
    ? pickWeighted(longCandidates, (candidate) => candidate.weight, random)
    : undefined;
}

function isPlanCandidate(video: TopicVideo, context: PlanPickContext): boolean {
  const progress = context.getProgress(video.videoId);
  const { durationSeconds } = resolveDuration(video, progress, context.durationSecondsByVideoId);

  return (
    video.liveStatus === 'none' &&
    context.now - video.publishedAt <= QUEUE_UPLOAD_MAX_AGE_MILLISECONDS &&
    (progress?.positionSeconds ?? 0) === 0 &&
    !isVideoWatched(progress) &&
    !context.isHeldBack(video.videoId) &&
    durationSeconds >= MINIMUM_PLAN_VIDEO_SECONDS
  );
}

function toPlanCandidate(video: TopicVideo, context: PlanPickContext): PlanCandidate {
  const { durationSeconds } = resolveDuration(
    video,
    context.getProgress(video.videoId),
    context.durationSecondsByVideoId,
  );
  const ageMilliseconds = Math.max(0, context.now - video.publishedAt);
  const recencyWeight = 0.5 ** (ageMilliseconds / RECENCY_HALF_LIFE_MILLISECONDS);
  const previousQueueWeight = context.previousPlanVideoIds.has(video.videoId)
    ? PREVIOUS_QUEUE_WEIGHT
    : 1;
  const topicIds = context.topicIdsByChannelId.get(video.channelId) ?? [];

  return {
    video,
    durationSeconds,
    weight: recencyWeight * previousQueueWeight,
    // A channel outside every topic still takes part, as a topic of its own.
    topicIds: topicIds.length > 0 ? topicIds : [`channel:${video.channelId}`],
  };
}

/** Every topic with a candidate, in the order first seen. */
function collectTopicIds(candidates: readonly PlanCandidate[]): string[] {
  return [...new Set(candidates.flatMap((candidate) => candidate.topicIds))];
}

/** The candidates that would end the queue within a few minutes of the budget. */
function findQueueClosers(
  candidates: readonly PlanCandidate[],
  remainingSeconds: number,
): PlanCandidate[] {
  return candidates.filter(
    (candidate) => remainingSeconds - candidate.durationSeconds < MINIMUM_REMAINING_SECONDS,
  );
}

/** One item, each as likely as its share of the total weight. */
function pickWeighted<Item>(
  items: readonly Item[],
  getWeight: (item: Item) => number,
  random: () => number,
): Item {
  const weights = items.map(getWeight);
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);
  let target = random() * totalWeight;

  for (let index = 0; index < items.length; index += 1) {
    target -= weights[index];

    if (target < 0) {
      return items[index];
    }
  }

  return items[items.length - 1];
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
