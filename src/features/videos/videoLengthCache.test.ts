import { describe, expect, it } from '@jest/globals';

import {
  findVideoIdsWithoutLength,
  isVideoLengthRecord,
  mergeVideoLengths,
  type VideoLengthRecord,
} from './videoLengthCache';

describe('findVideoIdsWithoutLength', () => {
  it('counts a stored null (a live stream) as known, so it is not asked for again', () => {
    const record: VideoLengthRecord = { known: [300, false, false], live: [null, null, false] };

    expect(findVideoIdsWithoutLength(record, ['known', 'live', 'new'])).toEqual(['new']);
  });
});

describe('mergeVideoLengths', () => {
  it('adds fetched lengths and keeps those other screens asked for', () => {
    const merged = mergeVideoLengths(
      { kept: [300, false, false], otherScreen: [600, false, false] },
      new Map([['new', { durationSeconds: 45, isVerticalOrSquare: true, isMadeForKids: false }]]),
      ['kept', 'new'],
    );

    expect(merged).toEqual({ kept: [300, false, false], new: [45, true, false], otherScreen: [600, false, false] });
  });

  it('puts the videos just asked for first and forgets the oldest when full', () => {
    const merged = mergeVideoLengths(
      { recent: [300, false, false], older: [600, false, false], oldest: [900, false, false] },
      new Map([['new', { durationSeconds: 120, isVerticalOrSquare: false, isMadeForKids: false }]]),
      ['new'],
      3,
    );

    expect(Object.keys(merged)).toEqual(['new', 'recent', 'older']);
  });

  it('never stores a video YouTube was not asked about', () => {
    expect(mergeVideoLengths({}, new Map(), ['unknown'])).toEqual({});
  });
});

describe('isVideoLengthRecord', () => {
  it('accepts length, shape and Made for Kids entries, and rejects anything else', () => {
    expect(isVideoLengthRecord({ a: [1, true, false], b: [null, null, null] })).toBe(true);
    // Stored before the Made for Kids status was added, so fetched again.
    expect(isVideoLengthRecord({ a: [1, true] })).toBe(false);
    expect(isVideoLengthRecord({ a: 1 })).toBe(false);
    expect(isVideoLengthRecord({ a: [1, true, 'yes'] })).toBe(false);
    expect(isVideoLengthRecord([])).toBe(false);
  });
});
