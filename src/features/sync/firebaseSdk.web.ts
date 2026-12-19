import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth as getFirebaseAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

/** The web version of firebaseSdk.ts: the same functions, from the Firebase JavaScript SDK. */
export { onAuthStateChanged, signInWithCustomToken, signOut } from 'firebase/auth';
export {
  deleteField,
  doc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore';

/**
 * Firebase app "VidBento Web" of the project ty-organizer. These values are public identifiers
 * that every web client of Firebase ships; access is guarded by the Firestore rules.
 */
const FIREBASE_WEB_CONFIG = {
  apiKey: 'AIzaSyDP_f3KVmEeKfaghE_wdl18Y_xS57Wmoaw',
  authDomain: 'ty-organizer.firebaseapp.com',
  projectId: 'ty-organizer',
  storageBucket: 'ty-organizer.firebasestorage.app',
  messagingSenderId: '1036670238058',
  appId: '1:1036670238058:web:67910a8492d443234cb913',
};

function getFirebaseApp(): FirebaseApp {
  return getApps()[0] ?? initializeApp(FIREBASE_WEB_CONFIG);
}

/** Firebase Auth of the app, set up on first use like the native SDK's. */
export function getAuth(): Auth {
  return getFirebaseAuth(getFirebaseApp());
}

/**
 * The app's Firestore. Its cache lives in IndexedDB and is shared by every open tab, so the
 * library shows offline and a second tab doesn't fail to start.
 */
export function createSyncFirestore(): Firestore {
  return initializeFirestore(getFirebaseApp(), {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
}

/** Which kind of device is writing, recorded on the account (see recordAccountSeen). */
export const SYNC_PLATFORM_NAME = 'web';
