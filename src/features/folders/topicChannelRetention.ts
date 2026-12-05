import { isApiDataExpired } from '@/features/youtube/apiDataRetention';
import {
  listStoredDocumentKeys,
  readUserDocument,
  writeUserDocument,
} from '@/features/userData/userDataDocuments';
import { USER_DATA_STORES } from '@/features/userData/userDataKeys';

import { forgetUnsubscribedChannels, type FolderLibrary } from './folderLibrary';
import { loadFolderLibrary, saveFolderLibrary } from './folderLibraryStorage';

/**
 * Topics hold YouTube channel ids, which YouTube's policies (III.E.4) let the app keep for at
 * most 30 days without checking them again. Every time the subscription list arrives from
 * YouTube, the topics drop the channels the user no longer follows (see
 * `forgetUnsubscribedChannels`) and the time of that list is recorded here.
 *
 * An account that goes 30 days without such a check, because it was signed out or the app wasn't
 * opened, loses its channel ids at the next start: its topics are kept, empty. The account that
 * is signed in when the app starts is checked again right away instead, since its cached
 * subscription list is never used past 30 days and a fresh one is fetched before any topic
 * shows its channels.
 */

const FOLDER_LIBRARY_KEY_PREFIX = `${USER_DATA_STORES.folderLibrary}:`;

/** Records that the account's topic channels were checked against a list fetched at `checkedAt`. */
export async function recordTopicChannelsChecked(userId: string, checkedAt: number): Promise<void> {
  try {
    const previousCheckedAt = await readCheckedAt(userId);

    if (previousCheckedAt === null || checkedAt > previousCheckedAt) {
      await writeUserDocument('topicChannelsCheckedAt', userId, String(checkedAt));
    }
  } catch (error) {
    console.warn('Could not record when the topic channels were checked', error);
  }
}

type ForgetUncheckedTopicChannelsOptions = {
  /** The account signed in now, whose topics are checked against YouTube instead. */
  signedInUserId: string | null;
  now?: number;
};

/**
 * Empties the topics of every other account on the device whose channels went unchecked for
 * more than 30 days. Run once per start, before any topic screen mounts. Never throws.
 */
export async function forgetUncheckedTopicChannels({
  signedInUserId,
  now = Date.now(),
}: ForgetUncheckedTopicChannelsOptions): Promise<void> {
  try {
    for (const userId of await listUserIdsWithTopics()) {
      if (userId !== signedInUserId) {
        await forgetChannelsIfUnchecked(userId, now);
      }
    }
  } catch (error) {
    console.warn('Could not delete unchecked topic channels', error);
  }
}

async function forgetChannelsIfUnchecked(userId: string, now: number): Promise<void> {
  const checkedAt = await readCheckedAt(userId);

  if (checkedAt !== null && !isApiDataExpired(checkedAt, now)) {
    return;
  }

  // Topics saved before this check existed have no record yet; their 30 days start now.
  if (checkedAt !== null) {
    const library = await loadFolderLibrary(userId);

    if (hasChannels(library)) {
      await saveFolderLibrary(userId, forgetUnsubscribedChannels(library, new Set()));
    }
  }

  // No unchecked channel is left, so the next 30 days start now.
  await writeUserDocument('topicChannelsCheckedAt', userId, String(now));
}

function hasChannels(library: FolderLibrary): boolean {
  return (
    Object.keys(library.folderIdsByChannelId).length > 0 ||
    library.folders.some((folder) => folder.pinnedChannelIds.length > 0)
  );
}

async function readCheckedAt(userId: string): Promise<number | null> {
  const storedValue = await readUserDocument('topicChannelsCheckedAt', userId);
  const checkedAt = storedValue === null ? Number.NaN : Number(storedValue);
  return Number.isFinite(checkedAt) ? checkedAt : null;
}

/** Accounts with topics in the user data database or, from older versions, in AsyncStorage. */
async function listUserIdsWithTopics(): Promise<string[]> {
  return (await listStoredDocumentKeys())
    .filter((key) => key.startsWith(FOLDER_LIBRARY_KEY_PREFIX))
    .map((key) => key.slice(FOLDER_LIBRARY_KEY_PREFIX.length));
}
