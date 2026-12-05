import { describe, expect, it } from '@jest/globals';

import { API_DATA_MAX_AGE_MILLISECONDS } from '@/features/youtube/apiDataRetention';

import { parseSavedPlan } from './savedPlanSerialization';

const NOW = 1_900_000_000_000;

describe('parseSavedPlan', () => {
  it('reads a plan younger than 30 days', () => {
    const plan = { videoIds: ['a', 'b'], budgetMinutes: 60, createdAt: NOW - 1000 };

    expect(parseSavedPlan(JSON.stringify(plan), NOW)).toEqual(plan);
  });

  it('drops a plan older than 30 days, as its video ids are YouTube data', () => {
    const plan = {
      videoIds: ['a'],
      budgetMinutes: 60,
      createdAt: NOW - API_DATA_MAX_AGE_MILLISECONDS - 1,
    };

    expect(parseSavedPlan(JSON.stringify(plan), NOW)).toBeNull();
  });

  it('dates a plan stored before createdAt existed to now', () => {
    const plan = { videoIds: ['a'], budgetMinutes: 30, excludesShorts: true };

    expect(parseSavedPlan(JSON.stringify(plan), NOW)).toEqual({ ...plan, createdAt: NOW });
  });

  it('rejects malformed plans', () => {
    expect(parseSavedPlan('{not json', NOW)).toBeNull();
    expect(parseSavedPlan('{"videoIds":[1],"budgetMinutes":60}', NOW)).toBeNull();
    expect(parseSavedPlan('{"videoIds":[],"budgetMinutes":60,"createdAt":"x"}', NOW)).toBeNull();
  });
});
