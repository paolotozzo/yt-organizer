import { describe, expect, it } from '@jest/globals';

import { DEFAULT_ACCOUNT_PREFERENCES } from './accountPreferences';
import { accountPreferencesCloudAdapter } from './accountPreferencesCloud';

const adapter = accountPreferencesCloudAdapter;

describe('accountPreferencesCloudAdapter', () => {
  it('lets the cloud values win on a first sync, keeping local ones it lacks', () => {
    const local = adapter.toDocument({ ...DEFAULT_ACCOUNT_PREFERENCES, hideShorts: true });
    const cloud = adapter.readDocument({ dailyBudgetMinutes: 60, hideWatched: 'yes' });

    expect(
      adapter.fromDocument(adapter.mergeForFirstSync(local, cloud), DEFAULT_ACCOUNT_PREFERENCES),
    ).toEqual({
      hideShorts: true,
      dailyBudgetMinutes: 60,
      hideWatched: false,
      channelSortOrder: 'relevance',
    });
  });

  it('reads a missing document as having no values', () => {
    expect(adapter.readDocument(undefined)).toEqual({});
  });
});
