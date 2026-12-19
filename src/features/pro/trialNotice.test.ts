import { describe, expect, it } from '@jest/globals';

import type { ProAccess } from './proAccess';
import { findTrialNotice } from './trialNotice';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 19, 12);

function trialEndingIn(milliseconds: number): ProAccess {
  return {
    tier: 'trial',
    hasFullAccess: true,
    trialEndsAt: NOW + milliseconds,
    isConfirmed: true,
  };
}

const FREE: ProAccess = {
  tier: 'free',
  hasFullAccess: false,
  trialEndsAt: null,
  isConfirmed: true,
};

describe('findTrialNotice', () => {
  it('stays quiet until two days before the end', () => {
    expect(findTrialNotice(trialEndingIn(49 * HOUR), [], NOW)).toBeNull();
    expect(findTrialNotice(trialEndingIn(48 * HOUR), [], NOW)).toBe('endsSoon');
    expect(findTrialNotice(trialEndingIn(25 * HOUR), [], NOW)).toBe('endsSoon');
  });

  it('says so again on the last day and once it is over, after the earlier one was closed', () => {
    expect(findTrialNotice(trialEndingIn(25 * HOUR), ['endsSoon'], NOW)).toBeNull();
    expect(findTrialNotice(trialEndingIn(24 * HOUR), ['endsSoon'], NOW)).toBe('endsToday');
    expect(findTrialNotice(FREE, ['endsSoon', 'endsToday'], NOW)).toBe('ended');
    expect(findTrialNotice(FREE, ['ended'], NOW)).toBeNull();
  });

  it('says nothing with Pro, with the paywall off or before the server has answered', () => {
    const pro: ProAccess = { ...FREE, tier: 'pro', hasFullAccess: true };
    expect(findTrialNotice(pro, [], NOW)).toBeNull();
    expect(findTrialNotice({ ...pro, tier: 'open' }, [], NOW)).toBeNull();
    expect(findTrialNotice({ ...FREE, isConfirmed: false }, [], NOW)).toBeNull();
  });
});
