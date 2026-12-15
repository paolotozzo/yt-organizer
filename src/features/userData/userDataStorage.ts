import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';

import { allowCacheWrites, blockCacheWrites } from '@/features/youtube/youtubeDataCache';

import { removeUserDocuments } from './userDataDocuments';
import { findUserDataKeys, listUserDocumentKeys, SIGNED_IN_USER_ID_KEY } from './userDataKeys';

/**
 * Why the data goes. `accessEnded`: the person disconnected or Google revoked access, so the
 * account is signed out; late YouTube answers stay uncached until it signs in again.
 * `requestedByUser`: Delete my data, and the person stays signed in.
 */
export type UserDataDeletionReason = 'accessEnded' | 'requestedByUser';

/**
 * Erases everything the app stored on this device for one Google account: topics, saved lists,
 * watch progress, its preferences, today's plan and cached YouTube data, plus the cached
 * thumbnails. Data on YouTube itself is never touched; the account's cloud copy is deleted
 * separately (see cloudDataDeletion.ts).
 *
 * Device-wide values that hold no account data (the gesture hints, and the preferences older
 * versions kept for the whole device) are kept.
 *
 * Unmount every screen that shows the account's data first, so none saves it back.
 */
export async function deleteUserData(
  userId: string,
  reason: UserDataDeletionReason,
): Promise<void> {
  // Requests still running for this account must not cache their answers once it is erased.
  blockCacheWrites(userId);

  try {
    const userDataKeys = findUserDataKeys(await AsyncStorage.getAllKeys(), userId);
    await AsyncStorage.multiRemove(userDataKeys);
    await removeUserDocuments(listUserDocumentKeys(userId));
    await clearCachedThumbnails();

    if (reason === 'accessEnded') {
      await forgetSignedInUser(userId);
    }
  } finally {
    if (reason === 'requestedByUser') {
      allowCacheWrites(userId);
    }
  }
}

/** Records whose data is on the device, so it can be erased if access is revoked later. */
export async function rememberSignedInUser(userId: string): Promise<void> {
  allowCacheWrites(userId);

  try {
    await AsyncStorage.setItem(SIGNED_IN_USER_ID_KEY, userId);
  } catch (error) {
    console.warn('Could not remember the signed-in account', error);
  }
}

export async function readRememberedSignedInUser(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(SIGNED_IN_USER_ID_KEY);
  } catch (error) {
    console.warn('Could not read the signed-in account', error);
    return null;
  }
}

async function forgetSignedInUser(userId: string): Promise<void> {
  if ((await AsyncStorage.getItem(SIGNED_IN_USER_ID_KEY)) === userId) {
    await AsyncStorage.removeItem(SIGNED_IN_USER_ID_KEY);
  }
}

/** Thumbnails aren't stored per account, so every cached image goes. */
async function clearCachedThumbnails(): Promise<void> {
  try {
    await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
  } catch (error) {
    console.warn('Could not clear the cached thumbnails', error);
  }
}
