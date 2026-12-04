import { describe, expect, it } from '@jest/globals';

import { estimateCurrentPosition, moveScrubTarget, scrubStepSeconds } from './tvScrubbing';

describe('scrubStepSeconds', () => {
  it('moves 10 seconds per press, then faster the longer the button is held', () => {
    expect(scrubStepSeconds(0)).toBe(10);
    expect(scrubStepSeconds(3)).toBe(10);
    expect(scrubStepSeconds(4)).toBe(30);
    expect(scrubStepSeconds(11)).toBe(30);
    expect(scrubStepSeconds(12)).toBe(60);
  });
});

describe('moveScrubTarget', () => {
  it('moves forward and back from the target', () => {
    expect(moveScrubTarget(100, 1, 0, 600)).toBe(110);
    expect(moveScrubTarget(100, -1, 4, 600)).toBe(70);
  });

  it('stays within the video', () => {
    expect(moveScrubTarget(5, -1, 0, 600)).toBe(0);
    expect(moveScrubTarget(595, 1, 0, 600)).toBe(600);
  });

  it('only limits the start while the length is unknown', () => {
    expect(moveScrubTarget(595, 1, 0, 0)).toBe(605);
  });
});

describe('estimateCurrentPosition', () => {
  it('adds the time since the report while playing, at the playback speed', () => {
    expect(estimateCurrentPosition(100, 1_000, 4_000, true, 1)).toBe(103);
    expect(estimateCurrentPosition(100, 1_000, 3_000, true, 1.5)).toBe(103);
  });

  it('keeps the reported position while paused', () => {
    expect(estimateCurrentPosition(100, 1_000, 60_000, false, 1)).toBe(100);
  });
});
