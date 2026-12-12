import type { ChannelVideo } from '@/features/videos/channelVideo';
import { youtubeCacheMaxAge } from '@/features/youtube/youtubeCachePolicy';
import { isCacheEntryFresh, type CachedEntry } from '@/features/youtube/youtubeDataCacheKeys';

export type ChannelVideosByChannelId = ReadonlyMap<string, ChannelVideo[]>;

export type CachedChannelFeeds = ReadonlyMap<string, CachedEntry<ChannelVideo[]>>;

/** Parallel feed requests. Kept low because YouTube's feeds answer 503 when asked in bursts. */
const CONCURRENT_REQUEST_LIMIT = 4;

/**
 * Pauses before each new try of the feeds that failed; the last one repeats. The feeds fail for
 * seconds to minutes at a time, so a few quick tries are followed by ever rarer ones.
 */
export const FAILED_FEED_RETRY_DELAYS_MILLISECONDS: readonly number[] = [
  15_000, 45_000, 120_000, 300_000, 900_000,
];

/**
 * A feed that failed this recently is left to the retries above, so moving quickly between
 * sections doesn't ask for every failed feed again each time.
 */
const FAILED_FEED_REST_MILLISECONDS = 60_000;

/** Progress is reported at most this often, so a check doesn't redraw screens per channel. */
const PROGRESS_INTERVAL_MILLISECONDS = 250;

export type ChannelFeedSnapshot = {
  videosByChannelId: ChannelVideosByChannelId;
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
  fetchFeed: (channelId: string) => Promise<ChannelVideo[]>;
  saveFeed: (channelId: string, feed: CachedEntry<ChannelVideo[]>) => Promise<void>;
};

/** Channels asked for together. Their new videos show at once when the last one is answered. */
type FeedCheck = {
  channelIds: ReadonlySet<string>;
  waitingChannelIds: Set<string>;
  /** Retries run without showing progress. */
  isQuiet: boolean;
  finish: () => void;
};

const EMPTY_SNAPSHOT: ChannelFeedSnapshot = {
  videosByChannelId: new Map(),
  readChannelIds: new Set(),
  failedChannelIds: new Set(),
  checkingChannelIds: new Set(),
  checkedChannelIds: new Set(),
};

/**
 * The recent uploads of channels, from their free RSS feeds (no API quota), shared by every
 * screen: a feed read for one of them updates them all, and is never requested twice at once.
 *
 * Cached feeds show first and only those past their maximum age are requested. Feeds that fail
 * keep their older videos, are reported as failed, and are tried again later for as long as a
 * screen watches their channels.
 */
export class ChannelFeedStore {
  private snapshot = EMPTY_SNAPSHOT;
  private readonly listeners = new Set<() => void>();
  private readonly feeds = new Map<string, CachedEntry<ChannelVideo[]>>();
  private readonly readChannelIds = new Set<string>();
  private readonly failedAtByChannelId = new Map<string, number>();
  private readonly watchedChannelLists = new Set<readonly string[]>();
  private readonly checks = new Set<FeedCheck>();
  private waitingChannelIds: string[] = [];
  private readonly requestedChannelIds = new Set<string>();
  private lastCacheRead: Promise<void> = Promise.resolve();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private lastProgressAt = 0;
  /** Set while feeds were read or answered but not shown yet. */
  private hasUnpublishedFeeds = false;
  private isDisposed = false;

  constructor(private readonly sources: ChannelFeedSources) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): ChannelFeedSnapshot => this.snapshot;

  /** Stops its requests and retries for good, when the account's screens go away. */
  dispose(): void {
    this.isDisposed = true;
    this.cancelRetry();
    this.waitingChannelIds = [];
    this.checks.forEach((check) => check.finish());
    this.checks.clear();
  }

  /** Loads these channels' feeds and keeps retrying failed ones until the result is called. */
  watch(channelIds: readonly string[]): () => void {
    this.watchedChannelLists.add(channelIds);
    this.checkStaleFeeds(channelIds);
    return () => this.watchedChannelLists.delete(channelIds);
  }

  /** Requests the feeds past their maximum age. Costs nothing while all are recent. */
  checkStaleFeeds(channelIds: readonly string[]): Promise<void> {
    return this.readCacheThenRequest(channelIds, () => {
      const now = Date.now();
      return channelIds.filter((channelId) => this.needsCheck(channelId, now));
    });
  }

  /** Requests every given feed, however recent. Resolves once each was answered or failed. */
  refresh(channelIds: readonly string[]): Promise<void> {
    return this.readCacheThenRequest(channelIds, () => channelIds);
  }

  /** Tries the failed feeds again now, e.g. once the device is back online. */
  retryFailedFeeds(): void {
    this.cancelRetry();
    this.requestFeeds(this.findWatchedFailedChannelIds(), { isQuiet: true });
  }

  /** Forgets every feed, after the cache was cleared, and loads the watched ones again. */
  async reload(): Promise<void> {
    this.feeds.clear();
    this.failedAtByChannelId.clear();
    this.publishFeeds();
    await this.requestFeeds(this.listWatchedChannelIds(), { isQuiet: false });
  }

  private needsCheck(channelId: string, now: number): boolean {
    const failedAt = this.failedAtByChannelId.get(channelId);

    if (failedAt !== undefined && now - failedAt < FAILED_FEED_REST_MILLISECONDS) {
      return false;
    }

    const feed = this.feeds.get(channelId);
    return !feed || !isCacheEntryFresh(feed, now, youtubeCacheMaxAge.channelFeedVideos);
  }

  /**
   * Reads the cached feeds not read yet, then requests the picked ones. Both are published
   * together, so a screen never takes stale feeds for checked ones. Reads run one after another,
   * so two screens opening together don't read a feed twice.
   */
  private async readCacheThenRequest(
    channelIds: readonly string[],
    pickChannelIdsToRequest: () => readonly string[],
  ): Promise<void> {
    const readAndRequest = this.lastCacheRead.then(async () => {
      const unreadChannelIds = channelIds.filter(
        (channelId) => !this.readChannelIds.has(channelId),
      );

      if (unreadChannelIds.length > 0) {
        this.addCachedFeeds(unreadChannelIds, await this.sources.readCachedFeeds(unreadChannelIds));
      }

      // Wrapped, so the next read waits for this one but not for its requests.
      const request = {
        finished: this.requestFeeds(pickChannelIdsToRequest(), { isQuiet: false }),
      };

      if (this.hasUnpublishedFeeds) {
        this.publishFeeds();
      }

      if (this.checks.size === 0 && !this.retryTimer) {
        this.scheduleRetry();
      }

      return request;
    });
    this.lastCacheRead = readAndRequest.then(() => undefined);

    await (
      await readAndRequest
    ).finished;
  }

  private addCachedFeeds(channelIds: readonly string[], cachedFeeds: CachedChannelFeeds): void {
    channelIds.forEach((channelId) => this.readChannelIds.add(channelId));
    cachedFeeds.forEach((feed, channelId) => {
      if (!this.feeds.has(channelId)) {
        this.feeds.set(channelId, feed);
      }
    });
    this.hasUnpublishedFeeds = true;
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

    return new Promise((resolve) => {
      const requestedNow = new Set(channelIds);
      this.checks.add({
        channelIds: requestedNow,
        waitingChannelIds: new Set(requestedNow),
        isQuiet,
        finish: resolve,
      });
      // The screen asking last is the one being looked at, so its channels go first.
      this.waitingChannelIds = [
        ...[...requestedNow].filter((channelId) => !this.requestedChannelIds.has(channelId)),
        ...this.waitingChannelIds.filter((channelId) => !requestedNow.has(channelId)),
      ];
      this.publishProgress();
      this.startRequests();
    });
  }

  private startRequests(): void {
    while (this.requestedChannelIds.size < CONCURRENT_REQUEST_LIMIT) {
      const channelId = this.waitingChannelIds.shift();

      if (channelId === undefined) {
        return;
      }

      this.requestedChannelIds.add(channelId);
      this.requestFeed(channelId);
    }
  }

  private async requestFeed(channelId: string): Promise<void> {
    try {
      const feed = { storedAt: Date.now(), value: await this.sources.fetchFeed(channelId) };

      if (!this.isDisposed) {
        this.feeds.set(channelId, feed);
        this.failedAtByChannelId.delete(channelId);
        this.hasUnpublishedFeeds = true;
        await this.sources.saveFeed(channelId, feed);
      }
    } catch (error) {
      this.failedAtByChannelId.set(channelId, Date.now());
      console.warn(`Could not read the uploads feed of channel ${channelId}`, error);
    }

    this.requestedChannelIds.delete(channelId);

    if (!this.isDisposed) {
      this.recordAnswer(channelId);
      this.startRequests();
    }
  }

  private recordAnswer(channelId: string): void {
    const finishedChecks: FeedCheck[] = [];

    for (const check of this.checks) {
      check.waitingChannelIds.delete(channelId);

      if (check.waitingChannelIds.size === 0) {
        finishedChecks.push(check);
        this.checks.delete(check);
      }
    }

    if (finishedChecks.length > 0) {
      this.publishFeeds();
      finishedChecks.forEach((check) => check.finish());
    } else if (Date.now() - this.lastProgressAt >= PROGRESS_INTERVAL_MILLISECONDS) {
      this.publishProgress();
    }

    if (this.checks.size === 0) {
      this.scheduleRetry();
    }
  }

  private scheduleRetry(): void {
    this.cancelRetry();

    if (this.findWatchedFailedChannelIds().length === 0) {
      this.retryCount = 0;
      return;
    }

    const delayIndex = Math.min(this.retryCount, FAILED_FEED_RETRY_DELAYS_MILLISECONDS.length - 1);
    this.retryCount += 1;
    this.retryTimer = setTimeout(
      () => this.retryFailedFeeds(),
      FAILED_FEED_RETRY_DELAYS_MILLISECONDS[delayIndex],
    );
  }

  private cancelRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private listWatchedChannelIds(): string[] {
    return [...new Set([...this.watchedChannelLists].flat())];
  }

  private findWatchedFailedChannelIds(): string[] {
    return this.listWatchedChannelIds().filter((channelId) =>
      this.failedAtByChannelId.has(channelId),
    );
  }

  private publishFeeds(): void {
    this.hasUnpublishedFeeds = false;
    this.snapshot = {
      ...this.snapshot,
      videosByChannelId: new Map(
        [...this.feeds].map(([channelId, feed]) => [channelId, feed.value]),
      ),
      readChannelIds: new Set(this.readChannelIds),
      failedChannelIds: new Set(this.failedAtByChannelId.keys()),
    };
    this.publishProgress();
  }

  private publishProgress(): void {
    const checkingChannelIds = new Set<string>();
    const checkedChannelIds = new Set<string>();

    const visibleChecks = [...this.checks].filter((check) => !check.isQuiet);

    for (const check of visibleChecks) {
      check.channelIds.forEach((channelId) => {
        checkingChannelIds.add(channelId);

        if (visibleChecks.every((other) => !other.waitingChannelIds.has(channelId))) {
          checkedChannelIds.add(channelId);
        }
      });
    }

    this.lastProgressAt = Date.now();
    this.snapshot = { ...this.snapshot, checkingChannelIds, checkedChannelIds };
    this.listeners.forEach((listener) => listener());
  }
}
