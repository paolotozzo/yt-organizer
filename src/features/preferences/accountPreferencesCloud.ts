import type { CloudDocument } from '@/features/sync/cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';

import {
  DEFAULT_ACCOUNT_PREFERENCES,
  parseAccountPreferences,
  type AccountPreferences,
  type AccountPreferencesAction,
} from './accountPreferences';

/**
 * The account's preferences in the cloud, one field each. On a device's first sync the cloud's
 * values win, so a new device takes the choices already made on the others.
 *
 *   { hideShorts, dailyBudgetMinutes, hideWatched, channelSortOrder }
 */
export const accountPreferencesCloudAdapter: CloudSyncAdapter<
  AccountPreferences,
  AccountPreferencesAction
> = {
  documentId: CLOUD_DOCUMENT_IDS.preferences,
  toDocument: (preferences) => ({ ...preferences }),
  readDocument: readStoredPreferences,
  fromDocument: (document) => parseAccountPreferences(document, DEFAULT_ACCOUNT_PREFERENCES),
  mergeForFirstSync: (localDocument, cloudDocument) => ({ ...localDocument, ...cloudDocument }),
};

/** Only the well-formed values the document has; a missing document has none. */
function readStoredPreferences(data: unknown): CloudDocument {
  if (typeof data !== 'object' || data === null) {
    return {};
  }

  const parsed = parseAccountPreferences(data);
  return Object.fromEntries(
    (Object.keys(parsed) as (keyof AccountPreferences)[])
      .filter((key) => key in data && parsed[key] === (data as Record<string, unknown>)[key])
      .map((key) => [key, parsed[key]]),
  );
}
