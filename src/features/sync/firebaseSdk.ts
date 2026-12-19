import { getApp } from '@react-native-firebase/app';
import { initializeFirestore, type Firestore } from '@react-native-firebase/firestore';
import { Platform } from 'react-native';

/**
 * The Firebase SDK the sync code uses: React Native Firebase on phones and TVs, and the Firebase
 * JavaScript SDK on the web (firebaseSdk.web.ts). Both offer the same functions, so the sync
 * code imports them from here and runs unchanged on every platform.
 */
export {
  getAuth,
  onAuthStateChanged,
  signInWithCustomToken,
  signOut,
  type User as FirebaseUser,
} from '@react-native-firebase/auth';
export {
  deleteField,
  doc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  waitForPendingWrites,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from '@react-native-firebase/firestore';

/**
 * Firestore's disk cache, kept small on TVs: the Chromecast has about 1.4 GB of memory and the
 * synced library is well under 1 MB. The SDK's smallest allowed size is 1 MB.
 */
const FIRESTORE_CACHE_SIZE_BYTES = Platform.isTV ? 5 * 1024 * 1024 : 20 * 1024 * 1024;

/** The app's Firestore with its on-device cache. The Firebase app is set up by the native SDK. */
export function createSyncFirestore(): Firestore {
  return initializeFirestore(getApp(), {
    persistence: true,
    cacheSizeBytes: FIRESTORE_CACHE_SIZE_BYTES,
  });
}

/** Which kind of device is writing, recorded on the account (see recordAccountSeen). */
export const SYNC_PLATFORM_NAME: string = Platform.isTV ? 'tv' : Platform.OS;
