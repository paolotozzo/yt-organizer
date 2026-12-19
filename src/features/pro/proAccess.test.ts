import { describe, expect, it } from '@jest/globals';

import { DEFAULT_PAYWALL_CONFIG, readPaywallConfig } from './paywallConfig';
import {
  computeAccess,
  computeUnconfirmedAccess,
  countTrialDaysLeft,
  findEditableListIds,
  findNextTopicChangeAt,
  resolveTopicAccess,
  UNCONFIRMED_ACCESS_MS,
  type ServerAnswer,
} from './proAccess';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 19, 12);

function answer(overrides: Partial<ServerAnswer> = {}): ServerAnswer {
  return {
    config: DEFAULT_PAYWALL_CONFIG,
    entitlement: { trialStartedAt: NOW - 2 * DAY, isPro: false },
    receivedAt: NOW,
    ...overrides,
  };
}

describe('computeAccess', () => {
  it('gives a running trial full access until trialDays after its start', () => {
    const access = computeAccess(answer(), NOW);
    expect(access).toMatchObject({ tier: 'trial', hasFullAccess: true, trialEndsAt: NOW + 5 * DAY });
    expect(computeAccess(answer(), NOW + 5 * DAY).tier).toBe('free');
  });

  it('follows a changed trial length, for trials already running too', () => {
    const config = { ...DEFAULT_PAYWALL_CONFIG, trialDays: 1 };
    expect(computeAccess(answer({ config }), NOW).tier).toBe('free');
  });

  it('treats a missing entitlement as a trial that starts now', () => {
    expect(computeAccess(answer({ entitlement: null }), NOW).tier).toBe('trial');
  });

  it('gives Pro full access, also after the trial', () => {
    const entitlement = { trialStartedAt: NOW - 100 * DAY, isPro: true };
    expect(computeAccess(answer({ entitlement }), NOW).tier).toBe('pro');
  });

  it('opens everything when the paywall is switched off', () => {
    const config = { ...DEFAULT_PAYWALL_CONFIG, paywallEnabled: false };
    const entitlement = { trialStartedAt: NOW - 100 * DAY, isPro: false };
    expect(computeAccess(answer({ config, entitlement }), NOW).tier).toBe('open');
  });

  it('stops trusting Pro after the offline grace period', () => {
    const entitlement = { trialStartedAt: NOW - 100 * DAY, isPro: true };
    const receivedAt = NOW - 31 * DAY;
    expect(computeAccess(answer({ entitlement, receivedAt }), NOW).tier).toBe('free');
    expect(computeAccess(answer({ entitlement, receivedAt }), NOW - 2 * DAY).tier).toBe('pro');
  });
});

describe('computeUnconfirmedAccess', () => {
  it('gives full access for a short while only', () => {
    expect(computeUnconfirmedAccess(NOW, NOW).hasFullAccess).toBe(true);
    expect(computeUnconfirmedAccess(NOW, NOW + UNCONFIRMED_ACCESS_MS).hasFullAccess).toBe(false);
    expect(computeUnconfirmedAccess(NOW, NOW).isConfirmed).toBe(false);
  });
});

describe('countTrialDaysLeft', () => {
  it('counts a started day as a whole one', () => {
    expect(countTrialDaysLeft(NOW + 2.5 * DAY, NOW, 7)).toBe(3);
    expect(countTrialDaysLeft(NOW + 1000, NOW, 7)).toBe(1);
  });

  it('never exceeds the trial length when the device clock is behind the server', () => {
    expect(countTrialDaysLeft(NOW + 7 * DAY + 5000, NOW, 7)).toBe(7);
  });
});

describe('resolveTopicAccess', () => {
  const folders = ['a', 'b', 'c', 'd'];

  it('keeps every topic active with full access or within the limit', () => {
    expect(resolveTopicAccess(folders, null, 2, true).lockedFolderIds.size).toBe(0);
    expect(resolveTopicAccess(['a', 'b'], null, 2, false).lockedFolderIds.size).toBe(0);
  });

  it('keeps the chosen topics and locks the others', () => {
    const choice = { folderIds: ['c', 'a'], chosenByPerson: true, changedAt: NOW };
    const access = resolveTopicAccess(folders, choice, 2, false);
    expect([...access.activeFolderIds]).toEqual(['c', 'a']);
    expect([...access.lockedFolderIds]).toEqual(['b', 'd']);
    expect(access.needsFirstPick).toBe(false);
  });

  it('tops up a choice whose topics were deleted, in display order', () => {
    const choice = { folderIds: ['gone', 'c'], chosenByPerson: true, changedAt: NOW };
    expect([...resolveTopicAccess(folders, choice, 2, false).activeFolderIds]).toEqual(['c', 'a']);
  });

  it('asks for a first pick when there is no choice yet', () => {
    const access = resolveTopicAccess(folders, null, 2, false);
    expect([...access.activeFolderIds]).toEqual(['a', 'b']);
    expect(access.needsFirstPick).toBe(true);
  });

  it('never keeps more topics than the limit', () => {
    const choice = { folderIds: ['a', 'b', 'c'], chosenByPerson: true, changedAt: NOW };
    expect(resolveTopicAccess(folders, choice, 2, false).activeFolderIds.size).toBe(2);
  });
});

describe('findNextTopicChangeAt', () => {
  it('lets the app’s own first pick be changed at once', () => {
    expect(findNextTopicChangeAt({ folderIds: [], chosenByPerson: false, changedAt: NOW }, 7, NOW))
      .toBeNull();
  });

  it('waits swapDays after the person’s last change', () => {
    const choice = { folderIds: [], chosenByPerson: true, changedAt: NOW - DAY };
    expect(findNextTopicChangeAt(choice, 7, NOW)).toBe(NOW + 6 * DAY);
    expect(findNextTopicChangeAt(choice, 7, NOW + 6 * DAY)).toBeNull();
  });
});

describe('findEditableListIds', () => {
  it('keeps the first lists editable on Free', () => {
    expect([...findEditableListIds(['x', 'y', 'z'], 1, false)]).toEqual(['x']);
    expect([...findEditableListIds(['x', 'y', 'z'], 1, true)]).toEqual(['x', 'y', 'z']);
  });
});

describe('readPaywallConfig', () => {
  it('fills in defaults for missing or invalid values', () => {
    const config = readPaywallConfig({ trialDays: 14, freeTopicLimit: 'three', freeSelectionBudgets: [] });
    expect(config.trialDays).toBe(14);
    expect(config.freeTopicLimit).toBe(2);
    expect(config.freeSelectionBudgets).toEqual([30]);
    expect(readPaywallConfig(undefined)).toEqual(DEFAULT_PAYWALL_CONFIG);
  });
});
