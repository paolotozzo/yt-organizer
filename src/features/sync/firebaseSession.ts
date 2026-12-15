import { getApp } from '@react-native-firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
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
