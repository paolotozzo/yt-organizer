import {
  RECHECK_MINIMUM_INTERVAL_MILLISECONDS,
  BLOCKED_RESOURCE_RECHECK_INTERVAL_MILLISECONDS,
  VIDEO_LENGTH_LOOKUP_INTERVAL_MILLISECONDS,
} from '@/features/youtube/freshnessPolicy';
import { isBlockingProblem } from '@/features/youtube/youtubeApiClient';
import { systemTiming, type Timing } from '@/utils/timing';

import {
  dropExpiredVideoLengths,
  findVideoIdsWithoutLength,
  fromStoredVideoLength,
  keepNewestVideoLengths,
  mergeVideoLengths,
  type VideoLengthRecord,
} from './videoLengthCache';
import { VIDEO_IDS_PER_REQUEST, type VideoLengthAndShape } from './videoLengthsApi';

export type VideoLengthSources = {
  /** The lengths stored on the device. */
  readRecord: () => Promise<VideoLengthRecord>;
  saveRecord: (record: VideoLengthRecord) => Promise<void>;
  /** Asks YouTube, at 1 quota unit per 50 videos. */
  fetchLengths: (videoIds: readonly string[]) => Promise<ReadonlyMap<string, VideoLengthAndShape>>;
};

export type VideoLengthSnapshot = {
  lengthsByVideoId: ReadonlyMap<string, VideoLengthAndShape>;
  hasReadRecord: boolean;
  /** Videos whose last lookup failed; they are looked up again later. */
  failedVideoIds: ReadonlySet<string>;
};

const EMPTY_SNAPSHOT: VideoLengthSnapshot = {
  lengthsByVideoId: new Map(),
  hasReadRecord: false,
  failedVideoIds: new Set(),
};

/**
 * The lengths and shapes of videos, which the free RSS feeds leave out, shared by every screen.
 * They are stored on the device and read from it once; only videos never seen before are asked
 * from YouTube, one request at a time, so two screens never pay for the same video twice.
 */
export class VideoLengthStore {
  private snapshot = EMPTY_SNAPSHOT;
  private record: VideoLengthRecord = {};
  private reading: Promise<void> | null = null;
  private readonly failedVideoIds = new Set<string>();
  private readonly watchedVideoLists = new Set<readonly string[]>();
  private readonly listeners = new Set<() => void>();
  private isLookingUp = false;
  private lastLookupAt = Number.NEGATIVE_INFINITY;
  private nextRetryAt = 0;
  private cancelScheduledLookup: (() => void) | null = null;
  private isDisposed = false;

  constructor(
    private readonly sources: VideoLengthSources,
    private readonly timing: Timing = systemTiming,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): VideoLengthSnapshot => this.snapshot;

  /** Looks these videos up, now and after failures, until the returned function is called. */
  watch(videoIds: readonly string[]): () => void {
    this.watchedVideoLists.add(videoIds);
    this.lookUpMissing();
    return () => this.watchedVideoLists.delete(videoIds);
  }

  /** Tries failed lookups again, unless they failed moments ago, and forgets expired lengths. */
  recheckWatched(): void {
    if (!this.snapshot.hasReadRecord) {
      return;
    }

    this.setRecord(dropExpiredVideoLengths(this.record, this.timing.now()));

    if (this.timing.now() >= this.nextRetryAt) {
      this.retryFailed();
    }
  }

  /** Tries failed lookups again now, e.g. once the device is back online. */
  retryFailed(): void {
    this.failedVideoIds.clear();
    this.lookUpMissing();
  }

  /** Looks everything up again, after the cache was cleared. */
  reload(): void {
    this.record = {};
    this.failedVideoIds.clear();
    this.publish();
    this.lookUpMissing();
  }

  dispose(): void {
    this.isDisposed = true;
    this.cancelScheduledLookup?.();
    this.listeners.clear();
  }

  private async lookUpMissing(): Promise<void> {
    await this.readRecordOnce();

    if (this.isDisposed || this.isLookingUp || this.cancelScheduledLookup) {
      return;
    }

    const missingVideoIds = this.findMissingVideoIds();

    if (missingVideoIds.length === 0) {
      return;
    }

    const delay = this.lastLookupAt + VIDEO_LENGTH_LOOKUP_INTERVAL_MILLISECONDS - this.timing.now();

    // New videos trickle in while feeds are checked. A request costs the same for 1 as for 50
    // of them, so one that isn't full waits a little for more.
    if (missingVideoIds.length < VIDEO_IDS_PER_REQUEST && delay > 0) {
      this.cancelScheduledLookup = this.timing.schedule(() => {
        this.cancelScheduledLookup = null;
        this.lookUpMissing();
      }, delay);
      return;
    }

    await this.lookUp(missingVideoIds);
    this.lookUpMissing();
  }

  private async lookUp(videoIds: readonly string[]): Promise<void> {
    this.isLookingUp = true;
    this.lastLookupAt = this.timing.now();

    try {
      const lengths = await this.sources.fetchLengths(videoIds);
      // Nothing is left out in memory: a watched video left out would be asked for endlessly.
      this.setRecord(
        mergeVideoLengths(
          this.record,
          lengths,
          [...new Set([...this.listWatchedVideoIds(), ...videoIds])],
          this.timing.now(),
          Number.POSITIVE_INFINITY,
        ),
      );
      await this.sources.saveRecord(keepNewestVideoLengths(this.record));
    } catch (error) {
      console.warn('Could not fetch video lengths; they stay unknown for now', error);
      videoIds.forEach((videoId) => this.failedVideoIds.add(videoId));
      this.nextRetryAt =
        this.timing.now() +
        (isBlockingProblem(error)
          ? BLOCKED_RESOURCE_RECHECK_INTERVAL_MILLISECONDS
          : RECHECK_MINIMUM_INTERVAL_MILLISECONDS);
      this.publish();
    } finally {
      this.isLookingUp = false;
    }
  }

  private readRecordOnce(): Promise<void> {
    this.reading ??= this.sources.readRecord().then((record) => {
      this.record = dropExpiredVideoLengths(record, this.timing.now());
      this.snapshot = { ...this.snapshot, hasReadRecord: true };
      this.publish();
    });
    return this.reading;
  }

  private listWatchedVideoIds(): string[] {
    return [...new Set([...this.watchedVideoLists].flat())];
  }

  private findMissingVideoIds(): string[] {
    return findVideoIdsWithoutLength(this.record, this.listWatchedVideoIds()).filter(
      (videoId) => !this.failedVideoIds.has(videoId),
    );
  }

  private setRecord(record: VideoLengthRecord): void {
    if (record !== this.record) {
      this.record = record;
      this.publish();
    }
  }

  private publish(): void {
    if (this.isDisposed) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      lengthsByVideoId: new Map(
        Object.entries(this.record).map(([videoId, storedLength]) => [
          videoId,
          fromStoredVideoLength(storedLength),
        ]),
      ),
      failedVideoIds: new Set(this.failedVideoIds),
    };
    this.listeners.forEach((listener) => listener());
  }
}
