import { describe, expect, it } from '@jest/globals';

import { addUsage, hasBudgetFor, parseQuotaUsage, quotaDayAt, usageForToday } from './quotaBudget';

const MORNING_IN_CALIFORNIA = Date.parse('2026-12-05T17:00:00Z');
const JUST_BEFORE_PACIFIC_MIDNIGHT = Date.parse('2026-12-06T07:59:00Z');
const JUST_AFTER_PACIFIC_MIDNIGHT = Date.parse('2026-12-06T08:01:00Z');

describe('quotaDayAt', () => {
  it('changes day at midnight Pacific time, like YouTube quota', () => {
    expect(quotaDayAt(MORNING_IN_CALIFORNIA)).toBe('2026-12-05');
    expect(quotaDayAt(JUST_BEFORE_PACIFIC_MIDNIGHT)).toBe('2026-12-05');
    expect(quotaDayAt(JUST_AFTER_PACIFIC_MIDNIGHT)).toBe('2026-12-06');
  });
});

describe('daily quota budget', () => {
  it('adds every call to the day total', () => {
    const afterReads = addUsage(addUsage(null, 1, MORNING_IN_CALIFORNIA), 1, MORNING_IN_CALIFORNIA);
    const afterWrite = addUsage(afterReads, 50, MORNING_IN_CALIFORNIA);

    expect(afterWrite).toEqual({ day: '2026-12-05', unitsUsed: 52 });
  });

  it('allows calls up to the budget and refuses the one that would go past it', () => {
    const usage = { day: '2026-12-05', unitsUsed: 990 };

    expect(hasBudgetFor(usage, 10, MORNING_IN_CALIFORNIA, 1000)).toBe(true);
    expect(hasBudgetFor(usage, 11, MORNING_IN_CALIFORNIA, 1000)).toBe(false);
  });

  it('starts every quota day from zero', () => {
    const spentYesterday = { day: '2026-12-05', unitsUsed: 1000 };

    expect(hasBudgetFor(spentYesterday, 1, JUST_AFTER_PACIFIC_MIDNIGHT, 1000)).toBe(true);
    expect(usageForToday(spentYesterday, JUST_AFTER_PACIFIC_MIDNIGHT)).toEqual({
      day: '2026-12-06',
      unitsUsed: 0,
    });
  });

  it('reads stored usage back and ignores anything malformed', () => {
    expect(parseQuotaUsage('{"day":"2026-12-05","unitsUsed":12}')).toEqual({
      day: '2026-12-05',
      unitsUsed: 12,
    });
    expect(parseQuotaUsage('{"day":5}')).toBeNull();
    expect(parseQuotaUsage('not json')).toBeNull();
    expect(parseQuotaUsage(null)).toBeNull();
  });
});
