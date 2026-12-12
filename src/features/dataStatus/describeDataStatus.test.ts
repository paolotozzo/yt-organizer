import { describe, expect, it } from '@jest/globals';

import { describeDataStatus, describeResourceProblem } from './describeDataStatus';

const NOW = new Date(2026, 11, 12, 14, 5).getTime();
const THIS_MORNING = new Date(2026, 11, 12, 10, 42).getTime();
const LAST_WEEK = new Date(2026, 11, 5, 9, 7).getTime();

const usualFeeds = {
  checkProgress: null,
  channelCount: 5,
  uncheckedChannelCount: 0,
  videosUpdatedAt: THIS_MORNING,
};

function describeStatus(
  feeds: Partial<Parameters<typeof describeDataStatus>[0]['feeds']>,
  isCheckingForShorts = false,
) {
  return describeDataStatus({
    feeds: { ...usualFeeds, ...feeds },
    isCheckingForShorts,
    usualText: 'The newest videos',
    now: NOW,
  });
}

describe('describeDataStatus', () => {
  it('says the usual when there is nothing to report', () => {
    expect(describeStatus({})).toBe('The newest videos');
  });

  it('puts progress before the Shorts check, and that before failures', () => {
    const checkProgress = { checkedCount: 2, totalCount: 5 };

    expect(describeStatus({ checkProgress, uncheckedChannelCount: 5 }, true)).toBe(
      'Checking new uploads… 2 of 5 channels',
    );
    expect(describeStatus({ uncheckedChannelCount: 5 }, true)).toBe(
      'Checking new videos for Shorts…',
    );
  });

  it('says from when the videos are once no channel could be checked', () => {
    expect(describeStatus({ uncheckedChannelCount: 5 })).toBe(
      "Couldn't refresh. Showing videos from 10:42.",
    );
    expect(describeStatus({ uncheckedChannelCount: 5, videosUpdatedAt: LAST_WEEK })).toBe(
      "Couldn't refresh. Showing videos from 5 Dec, 9:07.",
    );
  });

  it('counts the channels when only some failed, or when there are no videos to date', () => {
    expect(describeStatus({ uncheckedChannelCount: 1 })).toBe(
      "1 channel couldn't be checked, trying again soon",
    );
    expect(describeStatus({ uncheckedChannelCount: 5, videosUpdatedAt: null })).toBe(
      "5 channels couldn't be checked, trying again soon",
    );
  });
});

describe('describeResourceProblem', () => {
  it('speaks up only when an older list is shown', () => {
    const errorMessage = 'Could not reach YouTube.';

    expect(describeResourceProblem(null, 'playlists', NOW)).toBeNull();
    expect(
      describeResourceProblem({ errorMessage, shownValueUpdatedAt: null }, 'playlists', NOW),
    ).toBeNull();
    expect(
      describeResourceProblem({ errorMessage, shownValueUpdatedAt: THIS_MORNING }, 'playlists', NOW),
    ).toBe("Couldn't refresh. Showing playlists from 10:42.");
  });
});
