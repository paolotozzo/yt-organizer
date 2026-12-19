import { buildVidbentoApiUrl } from '@/config/vidbentoApi';
import type { GoogleIdentityTokens } from '@/features/auth/authSession';

import {
  createSyncFirestore,
  getAuth,
  onAuthStateChanged,
  signInWithCustomToken,
  signOut,
  type Firestore,
  type FirebaseUser,
} from './firebaseSdk';

/**
 * VidBento's sign-in exchange (firebase/functions/src/index.ts): it checks the Google tokens and
 * answers with a Firebase token. The app doesn't use Firebase's own Google provider, so that
 * Google sends its revocation events to VidBento, which then deletes the account's cloud copy.
 */
const SIGN_IN_URL = buildVidbentoApiUrl('/sign-in');

let firestore: Firestore | null = null;

/** The app's Firestore, set up with its on-device cache on first use. */
export function getSyncFirestore(): Firestore {
  firestore ??= createSyncFirestore();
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

/** A fresh Firebase ID token of the signed-in user, which VidBento's server checks. */
export async function getFirebaseIdToken(): Promise<string> {
  const user = getAuth().currentUser;

  if (!user) {
    throw new Error('Not signed in to Firebase');
  }

  return user.getIdToken();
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
