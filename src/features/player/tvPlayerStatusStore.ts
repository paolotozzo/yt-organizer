import { useSyncExternalStore } from 'react';

import type { PlayerStatus } from '@/features/player/components/EmbeddedYoutubePlayer';
import { findCurrentChapterIndex, type VideoChapter } from '@/features/player/videoChapters';

export type TvPlayerStatusSnapshot = {
  /** Null until the player first reports its position. */
  status: PlayerStatus | null;
  /** While left or right moves a target position, the position the video will jump to. */
  scrubTargetSeconds: number | null;
};

const EMPTY_SNAPSHOT: TvPlayerStatusSnapshot = { status: null, scrubTargetSeconds: null };

/**
 * What the TV player's control strip shows about playback, kept outside React state. The
 * position arrives every second while the strip shows; as state of the player screen it rendered
 * the whole screen each time (about 107 components, 30 to 90 ms on the Chromecast, taken from
 * the video). Here each part of the strip follows only the value it shows (see
 * useTvPlayerStatus), so a new position renders the progress bar and nothing else.
 */
export class TvPlayerStatusStore {
  private snapshot = EMPTY_SNAPSHOT;
  private readonly listeners = new Set<() => void>();

  readonly getSnapshot = (): TvPlayerStatusSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  setStatus(status: PlayerStatus): void {
    this.publish({ ...this.snapshot, status });
  }

  setScrubTarget(scrubTargetSeconds: number | null): void {
    if (scrubTargetSeconds !== this.snapshot.scrubTargetSeconds) {
      this.publish({ ...this.snapshot, scrubTargetSeconds });
    }
  }

  /** Forgets the previous video's playback when another video starts. */
  reset(): void {
    if (this.snapshot !== EMPTY_SNAPSHOT) {
      this.publish(EMPTY_SNAPSHOT);
    }
  }

  private publish(snapshot: TvPlayerStatusSnapshot): void {
    this.snapshot = snapshot;
    this.listeners.forEach((listener) => listener());
  }
}

/** The position the strip shows: the seek target while seeking, else where playback is. */
export function getShownSeconds(snapshot: TvPlayerStatusSnapshot): number {
  return snapshot.scrubTargetSeconds ?? snapshot.status?.positionSeconds ?? 0;
}

/**
 * One value read from the player's status. The component renders again only when that value
 * changes, so `select` must return a primitive or an object the store already holds.
 */
export function useTvPlayerStatus<Selected>(
  store: TvPlayerStatusStore,
  select: (snapshot: TvPlayerStatusSnapshot) => Selected,
): Selected {
  return useSyncExternalStore(store.subscribe, () => select(store.getSnapshot()));
}

/** The index of the chapter at the shown position, or -1 without chapters. */
export function useCurrentChapterIndex(
  store: TvPlayerStatusStore,
  chapters: readonly VideoChapter[],
): number {
  return useTvPlayerStatus(store, (snapshot) =>
    findCurrentChapterIndex(chapters, getShownSeconds(snapshot)),
  );
}
