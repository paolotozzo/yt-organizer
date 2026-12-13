import {
  keepSubscribedChannels,
  type LatestUploadCache,
  type LatestUploadCheck,
} from '@/features/sorting/latestUploadCache';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { FeedRequestQueue } from '@/features/youtube/feedRequestQueue';
import {
  FAILED_FEED_RETRY_DELAYS_MILLISECONDS,
  FEED_PUBLISH_INTERVAL_MILLISECONDS,
  LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS,
  MANUAL_REFRESH_MINIMUM_AGE_MILLISECONDS,
  RECHECK_MINIMUM_INTERVAL_MILLISECONDS,
  youtubeCacheMaxAge,
} from '@/features/youtube/freshnessPolicy';
import type { FeedAnswer } from '@/features/youtube/rssFeedClient';
import { isCacheEntryFresh, type CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';
import { systemTiming, type Timing } from '@/utils/timing';

export type ChannelVideosByChannelId = ReadonlyMap<string, ChannelVideo[]>;

export type CachedChannelFeeds = ReadonlyMap<string, CachedEntry<ChannelVideo[]>>;

export type ChannelFeedSnapshot = {
  videosByChannelId: ChannelVideosByChannelId;
  /**
   * When each channel last uploaded, null when it has no videos. Also known for channels whose
   * videos aren't kept, because they are only watched for the sort by latest upload.
   */
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
  /** False until the upload times saved on the device were looked up, see watchLatestUploads. */
  hasReadLatestUploads: boolean;
  /** When each channel's videos arrived from YouTube. */
  updatedAtByChannelId: ReadonlyMap<string, number>;
  /** Channels whose cached feed has been looked up, whether or not there was one. */
  readChannelIds: ReadonlySet<string>;
  /** Channels whose last check failed. Their older videos, if any, are still listed. */
  failedChannelIds: ReadonlySet<string>;
  /** Channels in the checks going on now, except quiet retries, and those already answered. */
  checkingChannelIds: ReadonlySet<string>;
  checkedChannelIds: ReadonlySet<string>;
};

export type ChannelFeedSources = {
  readCachedFeeds: (channelIds: readonly string[]) => Promise<CachedChannelFeeds>;
  /** One try, without retries of its own. */
  requestFeed: (channelId: string) => Promise<FeedAnswer>;
  saveFeed: (channelId: string, feed: CachedEntry<ChannelVideo[]>) => Promise<void>;
  readLatestUploads: () => Promise<LatestUploadCache>;
  saveLatestUploads: (latestUploads: LatestUploadCache) => Promise<void>;
};

/** Channels asked for together. */
type FeedCheck = {
  channelIds: ReadonlySet<string>;
  waitingChannelIds: Set<string>;
  /** Retries run without showing progress. */
  isQuiet: boolean;
  finish: () => void;
};

const EMPTY_SNAPSHOT: ChannelFeedSnapshot = {
  videosByChannelId: new Map(),
  latestUploadAtByChannelId: new Map(),
  hasReadLatestUploads: false,
  updatedAtByChannelId: new Map(),
  readChannelIds: new Set(),
  failedChannelIds: new Set(),
  checkingChannelIds: new Set(),
  checkedChannelIds: new Set(),
};

/**
 * The recent uploads of channels, from their free RSS feeds (no API quota), shared by every
 * screen: a feed read for one of them updates them all, and is never requested twice at once.
 *
 * Cached feeds show first, only those past their maximum age are requested, and new ones show
 * as they arrive. Feeds that fail keep their older videos, are reported as failed, and are tried
 * again later for as long as a screen watches their channels.
 *
 * Sorting by latest upload watches every subscription. Of channels watched only for that, just
 * the time of the newest upload is kept: a TV has no room for the videos of hundreds of them.
 */
export class ChannelFeedStore {
  private snapshot = EMPTY_SNAPSHOT;
  private readonly listeners = new Set<() => void>();
  private readonly feeds = new Map<string, CachedEntry<ChannelVideo[]>>();
  private readonly readChannelIds = new Set<string>();
  private readonly failedAtByChannelId = new Map<string, number>();
  /** Channels YouTube last answered it doesn't know, which says nothing about their videos. */
  private readonly missingAtByChannelId = new Map<string, number>();
  /** The newest upload of every channel ever checked, whether or not its feed is kept. */
  private readonly latestUploads = new Map<string, LatestUploadCheck>();
  private hasReadLatestUploads = false;
  private readonly watchedChannelLists = new Set<readonly string[]>();
  private readonly watchedLatestUploadLists = new Set<readonly string[]>();
  private readonly checks = new Set<FeedCheck>();
  private readonly queue: FeedRequestQueue;
  private lastCacheRead: Promise<void> = Promise.resolve();
  private cancelScheduledRetry: (() => void) | null = null;
  private retryCount = 0;
  private lastPublishedAt = 0;
  private cancelScheduledPublish: (() => void) | null = null;
  private cancelScheduledSave: (() => void) | null = null;
  /** Set while cached feeds were read but not shown yet. */
  private hasUnpublishedReads = false;
  /** Screens only merge the videos again when this says any feed changed. */
  private hasUnpublishedVideos = false;
  private hasUnpublishedUploads = false;
  private isDisposed = false;

  constructor(
    private readonly sources: ChannelFeedSources,
    private readonly timing: Timing = systemTiming,
  ) {
    this.queue = new FeedRequestQueue({
      requestFeed: sources.requestFeed,
      onAnswer: (channelId, answer) => this.recordAnswer(channelId, answer),
      onPause: () => this.giveUpOnWaitingFeeds(),
      onResume: () => this.retryFailedFeeds(),
      timing,
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): ChannelFeedSnapshot => this.snapshot;

  /** Stops its requests and retries for good, when the account's screens go away. */
  dispose(): void {
    this.isDisposed = true;
    this.cancelRetry();
    this.cancelPublish();
    this.cancelScheduledSave?.();
    this.queue.dispose();
    this.finishChecks([...this.checks]);
  }

  /** Loads these channels' feeds and keeps retrying failed ones until the result is called. */
  watch(channelIds: readonly string[]): () => void {
    this.watchedChannelLists.add(channelIds);
    this.checkStaleFeeds(channelIds);
    return () => this.watchedChannelLists.delete(channelIds);
  }

  /** Like `watch`, but keeps only when each channel last uploaded, not its videos. */
  watchLatestUploads(channelIds: readonly string[]): () => void {
    this.watchedLatestUploadLists.add(channelIds);
    this.checkStaleLatestUploads(channelIds);
    return () => this.watchedLatestUploadLists.delete(channelIds);
  }

  private checkStaleLatestUploads(channelIds: readonly string[]): Promise<void> {
    return this.readLatestUploadsThenRequest(channelIds, youtubeCacheMaxAge.latestUploads);
  }

  /** Pull to refresh: a lower maximum age than usual, since there can be hundreds of channels. */
  refreshLatestUploads(channelIds: readonly string[]): Promise<void> {
    return this.readLatestUploadsThenRequest(channelIds, youtubeCacheMaxAge.latestUploadsOnRefresh);
  }

  /**
   * One channel's videos: those in memory while they are recent and `areUsable`, otherwise asked
   * from YouTube before any other feed. Null when the feed can't tell right now.
   */
  async getFeedNow(
    channelId: string,
    areUsable: (videos: ChannelVideo[]) => boolean = () => true,
  ): Promise<ChannelVideo[] | null> {
    const knownVideos = this.findCurrentVideos(channelId);

    if (knownVideos && areUsable(knownVideos)) {
      return knownVideos;
    }

    const channelIds = [channelId];
    // Watched meanwhile, so its videos are kept when they arrive.
    this.watchedChannelLists.add(channelIds);

    try {
      await this.requestFeeds(channelIds, { isQuiet: true });
    } finally {
      this.watchedChannelLists.delete(channelIds);
    }

    return this.failedAtByChannelId.has(channelId) ? null : this.findCurrentVideos(channelId);
  }

  /** Requests the feeds past their maximum age. Costs nothing while all are recent. */
  checkStaleFeeds(channelIds: readonly string[]): Promise<void> {
    return this.readThenRequest(
      channelIds,
      () => this.readCachedFeedsOnce(channelIds),
      (channelId) => this.needsCheck(channelId),
    );
  }

  /**
   * Requests every given feed, however recent, except those read moments ago. Resolves once each
   * was answered or failed.
   */
  refresh(channelIds: readonly string[]): Promise<void> {
    return this.readThenRequest(
      channelIds,
      () => this.readCachedFeedsOnce(channelIds),
      (channelId) => !this.wasReadJustNow(channelId),
    );
  }

  /** Looks for newer videos wherever the screens show some past their maximum age. */
  recheckWatched(): void {
    this.checkStaleFeeds([...new Set([...this.watchedChannelLists].flat())]);
    this.checkStaleLatestUploads([...new Set([...this.watchedLatestUploadLists].flat())]);
  }

  /** Tries the failed feeds again now, e.g. once the device is back online. */
  retryFailedFeeds(): void {
    this.cancelRetry();
    this.requestFeeds(this.findWatchedFailedChannelIds(), { isQuiet: true });
  }

  /** Forgets every feed, after the cache was cleared, and loads the watched ones again. */
  async reload(): Promise<void> {
    this.feeds.clear();
    this.latestUploads.clear();
    this.hasUnpublishedVideos = true;
    this.hasUnpublishedUploads = true;
    this.failedAtByChannelId.clear();
    this.missingAtByChannelId.clear();
    this.publish();
    await this.requestFeeds(this.listWatchedChannelIds(), { isQuiet: false });
  }

  /**
   * A feed just tried without getting one is left to the retries, so moving quickly between
   * sections doesn't ask for every failed feed again each time.
   */
  private needsCheck(channelId: string): boolean {
    return !this.wasTriedInVainJustNow(channelId) && !this.hasFreshFeed(channelId);
  }

  private wasTriedInVainJustNow(channelId: string): boolean {
    const lastTriedInVainAt = Math.max(
      this.failedAtByChannelId.get(channelId) ?? 0,
      this.missingAtByChannelId.get(channelId) ?? 0,
    );
    return this.timing.now() - lastTriedInVainAt < RECHECK_MINIMUM_INTERVAL_MILLISECONDS;
  }

  private hasFreshFeed(channelId: string): boolean {
    const feed = this.feeds.get(channelId);
    return (
      feed !== undefined &&
      isCacheEntryFresh(feed, this.timing.now(), youtubeCacheMaxAge.channelFeedVideos)
    );
  }

  /** The channel's videos if they are recent; null when YouTube said it doesn't know them. */
  private findCurrentVideos(channelId: string): ChannelVideo[] | null {
    return this.hasFreshFeed(channelId) && !this.missingAtByChannelId.has(channelId)
      ? (this.feeds.get(channelId)?.value ?? null)
      : null;
  }

  private wasReadJustNow(channelId: string): boolean {
    const lastReadAt = Math.max(
      this.feeds.get(channelId)?.storedAt ?? 0,
      this.missingAtByChannelId.get(channelId) ?? 0,
    );
    return this.timing.now() - lastReadAt < MANUAL_REFRESH_MINIMUM_AGE_MILLISECONDS;
  }

  private readLatestUploadsThenRequest(
    channelIds: readonly string[],
    maxAgeMilliseconds: number,
  ): Promise<void> {
    return this.readThenRequest(
      channelIds,
      () => this.readCachedLatestUploadsOnce(),
      (channelId) => {
        const upload = this.latestUploads.get(channelId);
        const isRecent =
          upload !== undefined &&
          isCacheEntryFresh(
            { storedAt: upload.checkedAt, value: upload },
            this.timing.now(),
            maxAgeMilliseconds,
          );
        return !isRecent && !this.wasTriedInVainJustNow(channelId);
      },
    );
  }

  /**
   * Reads what is cached on the device, then requests the feeds that need it. Both are published
   * together, so a screen never takes stale feeds for checked ones. Reads run one after another,
   * so two screens opening together don't read a feed twice.
   */
  private async readThenRequest(
    channelIds: readonly string[],
    readCache: () => Promise<void>,
    shouldRequest: (channelId: string) => boolean,
  ): Promise<void> {
    const readAndRequest = this.lastCacheRead.then(async () => {
      await readCache();

      // Wrapped, so the next read waits for this one but not for its requests.
      const request = {
        finished: this.requestFeeds(channelIds.filter(shouldRequest), { isQuiet: false }),
      };

      if (this.hasUnpublishedReads) {
        this.publish();
      }

      if (this.checks.size === 0 && !this.cancelScheduledRetry) {
        this.scheduleRetry();
      }

      return request;
    });
    // Whatever goes wrong in one of them, the later ones still run.
    this.lastCacheRead = readAndRequest.then(
      () => undefined,
      () => undefined,
    );

    await (
      await readAndRequest
    ).finished;
  }

  private async readCachedFeedsOnce(channelIds: readonly string[]): Promise<void> {
    const unreadChannelIds = channelIds.filter((channelId) => !this.readChannelIds.has(channelId));

    if (unreadChannelIds.length === 0) {
      return;
    }

    try {
      const cachedFeeds = await this.sources.readCachedFeeds(unreadChannelIds);
      cachedFeeds.forEach((feed, channelId) => {
        if (!this.feeds.has(channelId)) {
          this.setFeed(channelId, feed);
        }
      });
    } catch (error) {
      console.warn('Could not read the cached uploads feeds; they are requested instead', error);
    }

    unreadChannelIds.forEach((channelId) => this.readChannelIds.add(channelId));
    this.hasUnpublishedReads = true;
  }

  private async readCachedLatestUploadsOnce(): Promise<void> {
    if (this.hasReadLatestUploads) {
      return;
    }

    try {
      const cachedUploads = await this.sources.readLatestUploads();
      Object.entries(cachedUploads).forEach(([channelId, upload]) =>
        this.rememberLatestUpload(channelId, upload),
      );
    } catch (error) {
      console.warn('Could not read the cached latest uploads; they are checked instead', error);
    }

    this.hasReadLatestUploads = true;
    this.hasUnpublishedReads = true;
  }

  private requestFeeds(
    channelIds: readonly string[],
    { isQuiet }: { isQuiet: boolean },
  ): Promise<void> {
    if (channelIds.length === 0 || this.isDisposed) {
      return Promise.resolve();
    }

    if (!isQuiet) {
      this.cancelRetry();
      this.retryCount = 0;
    }

    if (this.queue.isPaused()) {
      this.markAsFailed(channelIds);
      this.publish();
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.checks.add({
        channelIds: new Set(channelIds),
        waitingChannelIds: new Set(channelIds),
        isQuiet,
        finish: resolve,
      });
      this.publish();
      this.queue.requestFirst(channelIds);
    });
  }

  private recordAnswer(channelId: string, answer: FeedAnswer): void {
    this.applyAnswer(channelId, answer);
    this.checks.forEach((check) => check.waitingChannelIds.delete(channelId));
    const answeredChecks = [...this.checks].filter((check) => check.waitingChannelIds.size === 0);

    if (answeredChecks.length > 0) {
      this.finishChecks(answeredChecks);
    } else {
      this.publishSoon();
    }

    if (this.checks.size === 0) {
      this.scheduleRetry();
    }
  }

  /** Only a real feed replaces videos; any other answer leaves the ones already there. */
  private applyAnswer(channelId: string, answer: FeedAnswer): void {
    const now = this.timing.now();

    switch (answer.kind) {
      case 'feed': {
        const feed = { storedAt: now, value: answer.videos };
        this.failedAtByChannelId.delete(channelId);
        this.missingAtByChannelId.delete(channelId);

        if (this.areVideosNeeded(channelId)) {
          this.setFeed(channelId, feed);
          this.sources
            .saveFeed(channelId, feed)
            .catch((error: unknown) => console.warn('Could not save an uploads feed', error));
        } else {
          this.rememberLatestUpload(channelId, toLatestUploadCheck(feed));
        }

        this.saveLatestUploadsSoon();
        return;
      }
      case 'missing':
        this.failedAtByChannelId.delete(channelId);
        this.missingAtByChannelId.set(channelId, now);

        // Not saved on the device: YouTube gives this answer for existing channels too.
        if (this.areVideosNeeded(channelId) && !this.feeds.has(channelId)) {
          this.feeds.set(channelId, { storedAt: now, value: [] });
          this.hasUnpublishedVideos = true;
        }
        return;
      case 'invalid':
      case 'busy':
      case 'unreachable':
        console.warn(`Could not read the uploads feed of channel ${channelId}: ${answer.kind}`);
        this.markAsFailed([channelId]);
    }
  }

  private setFeed(channelId: string, feed: CachedEntry<ChannelVideo[]>): void {
    this.feeds.set(channelId, feed);
    this.hasUnpublishedVideos = true;
    this.rememberLatestUpload(channelId, toLatestUploadCheck(feed));
  }

  private rememberLatestUpload(channelId: string, upload: LatestUploadCheck): void {
    const knownUpload = this.latestUploads.get(channelId);

    if (!knownUpload || upload.checkedAt > knownUpload.checkedAt) {
      this.latestUploads.set(channelId, upload);
      this.hasUnpublishedUploads = true;
    }
  }

  private areVideosNeeded(channelId: string): boolean {
    return (
      this.feeds.has(channelId) ||
      [...this.watchedChannelLists].some((channelIds) => channelIds.includes(channelId))
    );
  }

  /** Hundreds of channels are checked in a row, so their times are saved together. */
  private saveLatestUploadsSoon(): void {
    this.cancelScheduledSave ??= this.timing.schedule(() => {
      this.cancelScheduledSave = null;
      this.saveLatestUploads();
    }, LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS);
  }

  /**
   * Only the sort by latest upload uses the saved times, and only it knows every subscription.
   * Saving at any other time would lose those of the channels not read here.
   */
  private saveLatestUploads(): void {
    if (!this.hasReadLatestUploads || this.watchedLatestUploadLists.size === 0) {
      return;
    }

    const subscribedChannelIds = new Set([...this.watchedLatestUploadLists].flat());
    this.sources
      .saveLatestUploads(
        keepSubscribedChannels(Object.fromEntries(this.latestUploads), subscribedChannelIds),
      )
      .catch((error: unknown) => console.warn('Could not save the latest uploads', error));
  }

  private markAsFailed(channelIds: Iterable<string>): void {
    const now = this.timing.now();

    for (const channelId of channelIds) {
      this.failedAtByChannelId.set(channelId, now);
    }
  }

  /** YouTube is too busy: the checks end here, and what they miss is retried after the pause. */
  private giveUpOnWaitingFeeds(): void {
    this.cancelRetry();
    this.checks.forEach((check) => this.markAsFailed(check.waitingChannelIds));
    this.finishChecks([...this.checks]);
  }

  private finishChecks(checks: readonly FeedCheck[]): void {
    checks.forEach((check) => this.checks.delete(check));

    if (!this.isDisposed) {
      this.publish();
    }

    checks.forEach((check) => check.finish());
  }

  private scheduleRetry(): void {
    this.cancelRetry();

    // After a pause every failed feed is retried anyway.
    if (this.isDisposed || this.queue.isPaused()) {
      return;
    }

    if (this.findWatchedFailedChannelIds().length === 0) {
      this.retryCount = 0;
      return;
    }

    const delayIndex = Math.min(this.retryCount, FAILED_FEED_RETRY_DELAYS_MILLISECONDS.length - 1);
    this.retryCount += 1;
    this.cancelScheduledRetry = this.timing.schedule(
      () => this.retryFailedFeeds(),
      FAILED_FEED_RETRY_DELAYS_MILLISECONDS[delayIndex],
    );
  }

  private cancelRetry(): void {
    this.cancelScheduledRetry?.();
    this.cancelScheduledRetry = null;
  }

  /**
   * The channels the screens watch, those watched last first: after a pause they are asked for
   * in this order, so the screen being looked at, such as an open channel, fills in first.
   */
  private listWatchedChannelIds(): string[] {
    const newestFirst = <Item>(items: Set<Item>) => [...items].reverse();
    return [
      ...new Set(
        [
          ...newestFirst(this.watchedChannelLists),
          ...newestFirst(this.watchedLatestUploadLists),
        ].flat(),
      ),
    ];
  }

  private findWatchedFailedChannelIds(): string[] {
    return this.listWatchedChannelIds().filter((channelId) =>
      this.failedAtByChannelId.has(channelId),
    );
  }

  private publishSoon(): void {
    const elapsed = this.timing.now() - this.lastPublishedAt;
    this.cancelScheduledPublish ??= this.timing.schedule(
      () => this.publish(),
      Math.max(0, FEED_PUBLISH_INTERVAL_MILLISECONDS - elapsed),
    );
  }

  private cancelPublish(): void {
    this.cancelScheduledPublish?.();
    this.cancelScheduledPublish = null;
  }

  private publish(): void {
    this.cancelPublish();
    this.lastPublishedAt = this.timing.now();
    this.hasUnpublishedReads = false;
    this.snapshot = {
      videosByChannelId: this.hasUnpublishedVideos
        ? new Map([...this.feeds].map(([channelId, feed]) => [channelId, feed.value]))
        : this.snapshot.videosByChannelId,
      updatedAtByChannelId: this.hasUnpublishedVideos
        ? new Map([...this.feeds].map(([channelId, feed]) => [channelId, feed.storedAt]))
        : this.snapshot.updatedAtByChannelId,
      latestUploadAtByChannelId: this.hasUnpublishedUploads
        ? new Map(
            [...this.latestUploads].map(([channelId, upload]) => [
              channelId,
              upload.latestUploadAt,
            ]),
          )
        : this.snapshot.latestUploadAtByChannelId,
      hasReadLatestUploads: this.hasReadLatestUploads,
      readChannelIds: new Set(this.readChannelIds),
      failedChannelIds: new Set(this.failedAtByChannelId.keys()),
      ...this.describeVisibleChecks(),
    };
    this.hasUnpublishedVideos = false;
    this.hasUnpublishedUploads = false;
    this.listeners.forEach((listener) => listener());
  }

  private describeVisibleChecks(): Pick<
    ChannelFeedSnapshot,
    'checkingChannelIds' | 'checkedChannelIds'
  > {
    const visibleChecks = [...this.checks].filter((check) => !check.isQuiet);
    const checkingChannelIds = new Set(visibleChecks.flatMap((check) => [...check.channelIds]));
    const checkedChannelIds = new Set(
      [...checkingChannelIds].filter((channelId) =>
        visibleChecks.every((check) => !check.waitingChannelIds.has(channelId)),
      ),
    );

    return { checkingChannelIds, checkedChannelIds };
  }
}

/** Feeds list their videos newest first. */
function toLatestUploadCheck(feed: CachedEntry<ChannelVideo[]>): LatestUploadCheck {
  return { checkedAt: feed.storedAt, latestUploadAt: feed.value[0]?.publishedAt ?? null };
}
