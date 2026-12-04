import { describe, expect, it } from '@jest/globals';

import {
  findVideoIdsWithoutLength,
  isVideoLengthRecord,
  mergeVideoLengths,
  type VideoLengthRecord,
} from './videoLengthCache';

describe('findVideoIdsWithoutLength', () => {
  it('counts a stored null (a live stream) as known, so it is not asked for again', () => {
    const record: VideoLengthRecord = { known: [300, false], live: [null, null] };

    expect(findVideoIdsWithoutLength(record, ['known', 'live', 'new'])).toEqual(['new']);
  });
});

describe('mergeVideoLengths', () => {
  it('adds fetched lengths and keeps those other screens asked for', () => {
    const merged = mergeVideoLengths(
      { kept: [300, false], otherScreen: [600, false] },
      new Map([['new', { durationSeconds: 45, isVerticalOrSquare: true }]]),
      ['kept', 'new'],
    );

    expect(merged).toEqual({ kept: [300, false], new: [45, true], otherScreen: [600, false] });
  });

  it('puts the videos just asked for first and forgets the oldest when full', () => {
    const merged = mergeVideoLengths(
      { recent: [300, false], older: [600, false], oldest: [900, false] },
      new Map([['new', { durationSeconds: 120, isVerticalOrSquare: false }]]),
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
  it('accepts length and shape pairs, and rejects anything else', () => {
    expect(isVideoLengthRecord({ a: [1, true], b: [null, null] })).toBe(true);
    expect(isVideoLengthRecord({ a: 1 })).toBe(false);
    expect(isVideoLengthRecord({ a: [1, 'yes'] })).toBe(false);
    expect(isVideoLengthRecord([])).toBe(false);
  });
});
