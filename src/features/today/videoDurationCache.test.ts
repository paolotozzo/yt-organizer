import { describe, expect, it } from '@jest/globals';

import {
  findVideoIdsWithoutDuration,
  isVideoDurationRecord,
  mergeVideoDurations,
} from './videoDurationCache';

describe('findVideoIdsWithoutDuration', () => {
  it('counts a stored null (a live stream) as known, so it is not asked for again', () => {
    const record = { known: 300, live: null };

    expect(findVideoIdsWithoutDuration(record, ['known', 'live', 'new'])).toEqual(['new']);
  });
});

describe('mergeVideoDurations', () => {
  it('adds fetched lengths and forgets videos no longer asked for', () => {
    const merged = mergeVideoDurations(
      { kept: 300, aged: 600 },
      new Map([['new', 120]]),
      ['kept', 'new'],
    );

    expect(merged).toEqual({ kept: 300, new: 120 });
  });
});

describe('isVideoDurationRecord', () => {
  it('accepts lengths and nulls, and rejects anything else', () => {
    expect(isVideoDurationRecord({ a: 1, b: null })).toBe(true);
    expect(isVideoDurationRecord({ a: '1' })).toBe(false);
    expect(isVideoDurationRecord([])).toBe(false);
  });
});
