import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteUserData } from './userDataStorage';

/**
 * When Google stops accepting an account's sign-in, the app can't tell an expired sign-in (e.g.
 * Google's 7-day limit for apps in testing) from the person removing VidBento's access. So the
 * account is signed out but its data stays on the device, and is erased only if it doesn't sign
 * in again within the grace period, which keeps within the 7 days YouTube's policies allow for
 * deleting the data of an account whose access was revoked.
 */
export const ENDED_ACCESS_GRACE_PERIOD_MS = 6 * 24 * 60 * 60 * 1000;

const ENDED_ACCESS_KEY = 'account:endedAccessAt';

/** When each signed-out account's access ended, in epoch milliseconds, by account id. */
type EndedAccessTimes = Record<string, number>;

/** Records that the account's access ended, keeping the earliest time if it was already known. */
export async function recordEndedAccess(userId: string, now: number = Date.now()): Promise<void> {
  try {
    const endedAccessTimes = await readEndedAccessTimes();
    endedAccessTimes[userId] = Math.min(endedAccessTimes[userId] ?? now, now);
    await AsyncStorage.setItem(ENDED_ACCESS_KEY, JSON.stringify(endedAccessTimes));
  } catch (error) {
    console.warn('Could not record that the account was signed out', error);
  }
}

/** The account signed in again, so its data is no longer due for erasure. */
export async function clearEndedAccess(userId: string): Promise<void> {
  try {
    const endedAccessTimes = await readEndedAccessTimes();

    if (userId in endedAccessTimes) {
      delete endedAccessTimes[userId];
      await AsyncStorage.setItem(ENDED_ACCESS_KEY, JSON.stringify(endedAccessTimes));
    }
  } catch (error) {
    console.warn('Could not clear the signed-out record of the account', error);
  }
}

/** The accounts whose grace period has run out, other than the one signed in now. */
export function findAccountsDueForErasure(
  endedAccessTimes: EndedAccessTimes,
  signedInUserId: string | null,
  now: number,
): string[] {
  return Object.entries(endedAccessTimes)
    .filter(([userId, endedAt]) => {
      return userId !== signedInUserId && now - endedAt >= ENDED_ACCESS_GRACE_PERIOD_MS;
    })
    .map(([userId]) => userId);
}

/**
 * Erases the data of every account that stayed signed out past its grace period. Run once per
 * start, before any screen shows account data. Never throws.
 */
export async function eraseDataOfAccountsDueForErasure({
  signedInUserId,
  now = Date.now(),
}: {
  signedInUserId: string | null;
  now?: number;
}): Promise<void> {
  try {
    const endedAccessTimes = await readEndedAccessTimes();

    for (const userId of findAccountsDueForErasure(endedAccessTimes, signedInUserId, now)) {
      await deleteUserData(userId, 'accessEnded');
      await clearEndedAccess(userId);
    }
  } catch (error) {
    console.warn('Could not erase the data of signed-out accounts', error);
  }
}

async function readEndedAccessTimes(): Promise<EndedAccessTimes> {
  const serialized = await AsyncStorage.getItem(ENDED_ACCESS_KEY);

  if (!serialized) {
    return {};
  }

  try {
    const value: unknown = JSON.parse(serialized);
    return typeof value === 'object' && value !== null ? (value as EndedAccessTimes) : {};
  } catch {
    return {};
  }
}
