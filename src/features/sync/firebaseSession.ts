import { getApp } from '@react-native-firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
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

/** Which Google token Firebase accepted, so the TV sign-in test can report it. */
export type FirebaseSignInRoute = 'idToken' | 'accessToken';

export type FirebaseSignInResult = {
  uid: string;
  route: FirebaseSignInRoute;
};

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
 * account gets the same Firebase user on the phone and the TV. The ID token is tried first; the
 * TV's sign-in may not provide one, and then the access token alone is used.
 */
export async function signInToFirebase(
  tokens: GoogleIdentityTokens,
): Promise<FirebaseSignInResult> {
  const route: FirebaseSignInRoute = tokens.idToken ? 'idToken' : 'accessToken';
  const credential = GoogleAuthProvider.credential(tokens.idToken, tokens.accessToken);
  const { user } = await signInWithCredential(getAuth(), credential);

  return { uid: user.uid, route };
}

export async function signOutOfFirebase(): Promise<void> {
  await signOut(getAuth());
}

const GOOGLE_PROVIDER_ID = 'google.com';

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

  if (currentUser && isUserOfGoogleAccount(currentUser, googleUserId)) {
    return currentUser.uid;
  }

  if (currentUser) {
    await signOutOfFirebase();
  }

  const { uid } = await signInToFirebase(await getTokens());
  return uid;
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

function isUserOfGoogleAccount(user: FirebaseUser, googleUserId: string): boolean {
  return user.providerData.some(
    (provider) => provider.providerId === GOOGLE_PROVIDER_ID && provider.uid === googleUserId,
  );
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
