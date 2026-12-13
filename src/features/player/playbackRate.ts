import type { TvPlayerStatusSnapshot } from './tvPlayerStatusStore';

export const NORMAL_PLAYBACK_RATE = 1;

/** The speeds offered, slowest first; YouTube's player supports each of them. */
export const PLAYBACK_RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function formatPlaybackRate(rate: number): string {
  return `${rate}x`;
}

/** For useTvPlayerStatus. Normal until the player reports otherwise. */
export function getPlaybackRate({ status }: TvPlayerStatusSnapshot): number {
  return status?.playbackRate ?? NORMAL_PLAYBACK_RATE;
}
