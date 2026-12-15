import { getApp } from '@react-native-firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInWithCustomToken,
  signOut,
  type User as FirebaseUser,
} from '@react-native-firebase/auth';
import { initializeFirestore, type Firestore } from '@react-native-firebase/firestore';
import { Platform } from 'react-native';

import type { GoogleIdentityTokens } from '@/features/auth/authSession';

/**
 * Firestore's disk cache, kept small on TVs: the Chromecast has about 1.4 GB of memory and the
 * synced library is well under 1 MB. The SDK's smallest allowed size is 1 MB.
 */
const FIRESTORE_CACHE_SIZE_BYTES = Platform.isTV ? 5 * 1024 * 1024 : 20 * 1024 * 1024;

/**
 * VidBento's sign-in exchange (firebase/functions/src/index.ts): it checks the Google tokens and
 * answers with a Firebase token. The app doesn't use Firebase's own Google provider, so that
 * Google sends its revocation events to VidBento, which then deletes the account's cloud copy.
 */
const SIGN_IN_URL = 'https://api.vidbento.com/sign-in';

let firestore: Firestore | null = null;

/** The app's Firestore, set up with the cache size above on first use. */
export function getSyncFirestore(): Firestore {
  firestore ??= initializeFirestore(getApp(), {
    persistence: true,
    cacheSizeBytes: FIRESTORE_CACHE_SIZE_BYTES,
  });
  return firestore;
}

/**
 * Signs the Google account in to Firebase with the tokens of its YouTube sign-in, so the same
 * account gets the same Firebase user on the phone and the TV.
 */
async function signInToFirebase(tokens: GoogleIdentityTokens): Promise<string> {
  const response = await fetch(SIGN_IN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tokens),
  });

  if (!response.ok) {
    throw new Error(`Cloud sync sign-in failed: ${response.status}`);
  }

  const { customToken } = (await response.json()) as { customToken: string };
  const { user } = await signInWithCustomToken(getAuth(), customToken);
  return user.uid;
}

/** The Firebase user of a Google account; the sign-in exchange derives it the same way. */
function firebaseUserIdOfGoogleAccount(googleUserId: string): string {
  return `google-${googleUserId}`;
}

export async function signOutOfFirebase(): Promise<void> {
  await signOut(getAuth());
}

/**
 * The Firebase user of this Google account, signing in when the device has none yet or has
 * another account's. Firebase keeps the user on the device, so after the first sign-in this
 * works offline and needs no token.
 */
export async function ensureFirebaseUser(
  googleUserId: string,
  getTokens: () => Promise<GoogleIdentityTokens>,
): Promise<string> {
  const currentUser = await readRestoredFirebaseUser();

  if (currentUser?.uid === firebaseUserIdOfGoogleAccount(googleUserId)) {
    return currentUser.uid;
  }

  if (currentUser) {
    await signOutOfFirebase();
  }

  return signInToFirebase(await getTokens());
}

/** Firebase restores the previous user asynchronously; this waits for that first answer. */
function readRestoredFirebaseUser(): Promise<FirebaseUser | null> {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(getAuth(), (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

/** Signs out of Firebase if signed in; never throws, as the app's own sign-out must go on. */
export async function signOutOfFirebaseQuietly(): Promise<void> {
  try {
    if (getAuth().currentUser) {
      await signOutOfFirebase();
    }
  } catch (error) {
    console.warn('Could not sign out of cloud sync', error);
  }
}
