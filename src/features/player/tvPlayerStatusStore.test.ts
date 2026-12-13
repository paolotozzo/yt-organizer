import { describe, expect, it, jest } from '@jest/globals';

import type { PlayerStatus } from './components/EmbeddedYoutubePlayer';
import { getShownSeconds, TvPlayerStatusStore } from './tvPlayerStatusStore';

const PLAYING: PlayerStatus = {
  videoId: 'video-1',
  positionSeconds: 42,
  durationSeconds: 600,
  isPlaying: true,
  playbackRate: 1,
};

describe('TvPlayerStatusStore', () => {
  it('starts without a status or a seek target', () => {
    expect(new TvPlayerStatusStore().getSnapshot()).toEqual({
      status: null,
      scrubTargetSeconds: null,
    });
  });

  it('tells its listeners about a new status until they unsubscribe', () => {
    const store = new TvPlayerStatusStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    store.setStatus(PLAYING);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().status).toBe(PLAYING);

    unsubscribe();
    store.setStatus({ ...PLAYING, positionSeconds: 43 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the same snapshot when the seek target does not change', () => {
    const store = new TvPlayerStatusStore();
    store.setScrubTarget(90);
    const snapshot = store.getSnapshot();
    const listener = jest.fn();
    store.subscribe(listener);

    store.setScrubTarget(90);

    expect(store.getSnapshot()).toBe(snapshot);
    expect(listener).not.toHaveBeenCalled();
  });

  it('forgets the status and the seek target on reset', () => {
    const store = new TvPlayerStatusStore();
    store.setStatus(PLAYING);
    store.setScrubTarget(90);

    store.reset();

    expect(store.getSnapshot()).toEqual({ status: null, scrubTargetSeconds: null });
  });
});

describe('getShownSeconds', () => {
  it('is 0 before the player reports', () => {
    expect(getShownSeconds(new TvPlayerStatusStore().getSnapshot())).toBe(0);
  });

  it('is the reported position, or the seek target while seeking', () => {
    const store = new TvPlayerStatusStore();
    store.setStatus(PLAYING);
    expect(getShownSeconds(store.getSnapshot())).toBe(42);

    store.setScrubTarget(90);
    expect(getShownSeconds(store.getSnapshot())).toBe(90);
  });
});
