import { getGoogleIdentityTokens } from '@/features/auth/googleAuthClient';

import { deleteCloudUserData } from './cloudSyncFirestore';
import { ensureFirebaseUser } from './firebaseSession';

/**
 * How long to wait for the server to confirm the deletion. Offline, Firestore keeps the deletion
 * on the device and sends it once back online, so the app goes on after this.
 */
const DELETION_CONFIRMATION_TIMEOUT_MS = 10_000;

/**
 * Deletes the account's cloud copy, so its data leaves every device: the others see their
 * stores empty out. Throws when the device can't reach the account's cloud copy at all, e.g. it
 * never connected and is offline, so the caller can say so rather than leave the copy behind.
 */
export async function deleteCloudDataOfAccount(
  googleUserId: string,
  firebaseUserId: string | null,
): Promise<void> {
  const uid = firebaseUserId ?? (await ensureFirebaseUser(googleUserId, getGoogleIdentityTokens));
  const deletion = deleteCloudUserData(uid);

  await Promise.race([deletion, wait(DELETION_CONFIRMATION_TIMEOUT_MS)]);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
