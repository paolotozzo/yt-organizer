import { systemTiming, type Timing } from '@/utils/timing';

import { feedRequestLimits } from './freshnessPolicy';
import type { FeedAnswer } from './rssFeedClient';

type FeedRequestQueueOptions = {
  requestFeed: (channelId: string) => Promise<FeedAnswer>;
  onAnswer: (channelId: string, answer: FeedAnswer) => void;
  /** YouTube is too busy: every channel still waiting was dropped. */
  onPause: () => void;
  /** Feeds can be requested again. */
  onResume: () => void;
  timing?: Timing;
};

/**
 * Requests channel feeds a few at a time for the whole app. When YouTube keeps answering that it
 * is busy, it stops asking for a while, ever longer until a feed arrives again: asking on would
 * only make the trouble last.
 */
export class FeedRequestQueue {
  private waitingChannelIds: string[] = [];
  private readonly requestedChannelIds = new Set<string>();
  /** Whether each of the last answers was "busy", oldest first. */
  private recentBusyAnswers: boolean[] = [];
  private consecutivePauseCount = 0;
  private cancelResume: (() => void) | null = null;
  private isDisposed = false;
  private readonly timing: Timing;

  constructor(private readonly options: FeedRequestQueueOptions) {
    this.timing = options.timing ?? systemTiming;
  }

  isPaused(): boolean {
    return this.cancelResume !== null;
  }

  /**
   * Requests these feeds before any others still waiting: the screen asking last is the one
   * being looked at. A feed already being requested isn't requested again. Ignored while paused.
   */
  requestFirst(channelIds: readonly string[]): void {
    if (this.isPaused() || this.isDisposed) {
      return;
    }

    const channelIdsToAdd = new Set(
      channelIds.filter((channelId) => !this.requestedChannelIds.has(channelId)),
    );
    this.waitingChannelIds = [
      ...channelIdsToAdd,
      ...this.waitingChannelIds.filter((channelId) => !channelIdsToAdd.has(channelId)),
    ];
    this.startRequests();
  }

  /** Stops for good. Answers still on their way are dropped. */
  dispose(): void {
    this.isDisposed = true;
    this.waitingChannelIds = [];
    this.cancelResume?.();
    this.cancelResume = null;
  }

  private startRequests(): void {
    while (
      !this.isPaused() &&
      !this.isDisposed &&
      this.requestedChannelIds.size < feedRequestLimits.concurrentRequests
    ) {
      const channelId = this.waitingChannelIds.shift();

      if (channelId === undefined) {
        return;
      }

      this.requestedChannelIds.add(channelId);
      this.requestFeed(channelId);
    }
  }

  private async requestFeed(channelId: string): Promise<void> {
    const answer = await this.options.requestFeed(channelId);
    this.requestedChannelIds.delete(channelId);

    if (this.isDisposed) {
      return;
    }

    this.options.onAnswer(channelId, answer);
    this.pauseIfTooBusy(answer);
    this.startRequests();
  }

  private pauseIfTooBusy(answer: FeedAnswer): void {
    if (answer.kind === 'feed') {
      this.consecutivePauseCount = 0;
    }

    // Answers to requests sent before the pause say nothing new.
    if (this.isPaused()) {
      return;
    }

    this.recentBusyAnswers = [...this.recentBusyAnswers, answer.kind === 'busy'].slice(
      -feedRequestLimits.recentAnswerCount,
    );
    const busyAnswerCount = this.recentBusyAnswers.filter(Boolean).length;

    if (answer.kind === 'busy' && busyAnswerCount >= feedRequestLimits.busyAnswersBeforePause) {
      this.pause(answer.retryAfterMilliseconds);
    }
  }

  private pause(retryAfterMilliseconds: number | null): void {
    const delay =
      retryAfterMilliseconds === null
        ? this.nextPauseMilliseconds()
        : Math.min(retryAfterMilliseconds, feedRequestLimits.longestRequestedPauseMilliseconds);
    this.consecutivePauseCount += 1;
    this.recentBusyAnswers = [];
    this.waitingChannelIds = [];
    this.cancelResume = this.timing.schedule(() => {
      this.cancelResume = null;
      this.options.onResume();
    }, delay);
    this.options.onPause();
  }

  private nextPauseMilliseconds(): number {
    return Math.min(
      feedRequestLimits.firstPauseMilliseconds * 2 ** this.consecutivePauseCount,
      feedRequestLimits.longestPauseMilliseconds,
    );
  }
}
