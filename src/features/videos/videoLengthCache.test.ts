import { describe, expect, it } from '@jest/globals';

import {
  dropExpiredVideoLengths,
  findVideoIdsWithoutLength,
  isVideoLengthRecord,
  mergeVideoLengths,
  type VideoLengthRecord,
} from './videoLengthCache';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_900_000_000_000;

describe('findVideoIdsWithoutLength', () => {
  it('counts a stored null (a live stream) as known, so it is not asked for again', () => {
    const record: VideoLengthRecord = {
      known: [300, false, false, NOW],
      live: [null, null, false, NOW],
    };

    expect(findVideoIdsWithoutLength(record, ['known', 'live', 'new'])).toEqual(['new']);
  });
});

describe('mergeVideoLengths', () => {
  it('adds fetched lengths, dated now, and keeps those other screens asked for', () => {
    const merged = mergeVideoLengths(
      { kept: [300, false, false, NOW - DAY], otherScreen: [600, false, false, NOW - DAY] },
      new Map([['new', { durationSeconds: 45, isVerticalOrSquare: true, isMadeForKids: false }]]),
      ['kept', 'new'],
      NOW,
    );

    expect(merged).toEqual({
      kept: [300, false, false, NOW - DAY],
      new: [45, true, false, NOW],
      otherScreen: [600, false, false, NOW - DAY],
    });
  });

  it('puts the videos just asked for first and forgets the oldest when full', () => {
    const merged = mergeVideoLengths(
      {
        recent: [300, false, false, NOW],
        older: [600, false, false, NOW],
        oldest: [900, false, false, NOW],
      },
      new Map([['new', { durationSeconds: 120, isVerticalOrSquare: false, isMadeForKids: false }]]),
      ['new'],
      NOW,
      3,
    );

    expect(Object.keys(merged)).toEqual(['new', 'recent', 'older']);
  });

  it('never stores a video YouTube was not asked about', () => {
    expect(mergeVideoLengths({}, new Map(), ['unknown'], NOW)).toEqual({});
  });
});

describe('dropExpiredVideoLengths', () => {
  it('drops entries older than 30 days, which are then fetched again when needed', () => {
    const record: VideoLengthRecord = {
      expired: [300, false, false, NOW - 31 * DAY],
      current: [600, false, false, NOW - 30 * DAY],
    };

    const currentRecord = dropExpiredVideoLengths(record, NOW);

    expect(currentRecord).toEqual({ current: [600, false, false, NOW - 30 * DAY] });
    expect(findVideoIdsWithoutLength(currentRecord, ['expired', 'current'])).toEqual(['expired']);
  });

  it('returns the same record when nothing expired', () => {
    const record: VideoLengthRecord = { current: [600, false, false, NOW] };

    expect(dropExpiredVideoLengths(record, NOW)).toBe(record);
  });
});

describe('isVideoLengthRecord', () => {
  it('accepts dated length, shape and Made for Kids entries, and rejects anything else', () => {
    expect(isVideoLengthRecord({ a: [1, true, false, NOW], b: [null, null, null, NOW] })).toBe(
      true,
    );
    // Stored before the fetch time was added, so fetched again.
    expect(isVideoLengthRecord({ a: [1, true, false] })).toBe(false);
    expect(isVideoLengthRecord({ a: 1 })).toBe(false);
    expect(isVideoLengthRecord({ a: [1, true, 'yes', NOW] })).toBe(false);
    expect(isVideoLengthRecord([])).toBe(false);
  });
});
