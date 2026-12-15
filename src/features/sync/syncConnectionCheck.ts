import {
  collection,
  doc,
  getDocsFromServer,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import { Platform } from 'react-native';

import { getGoogleIdentityTokens } from '@/features/auth/googleAuthClient';

import { getSyncFirestore, signInToFirebase, type FirebaseSignInRoute } from './firebaseSession';

/**
 * A one-off check that this device can sign in to Firebase and reach Firestore, written for
 * Phase 0 of sync: the TV signs in with Google's device flow, which may not give Firebase what it
 * needs. Each device writes a small record of itself, then reads every device's record from the
 * server, so running it on the phone and the TV shows both.
 */

export type SyncConnectionReport = {
  signInRoute: FirebaseSignInRoute;
  signInMilliseconds: number;
  roundTripMilliseconds: number;
  /** The devices that have passed the check for this account, this one included. */
  checkedDeviceNames: string[];
};

const DEVICE_CHECKS_COLLECTION = 'deviceChecks';

export async function runSyncConnectionCheck(): Promise<SyncConnectionReport> {
  const signInStartedAt = Date.now();
  const { uid, route } = await signInToFirebase(await getGoogleIdentityTokens());
  const signInMilliseconds = Date.now() - signInStartedAt;

  const roundTripStartedAt = Date.now();
  const deviceChecks = collection(getSyncFirestore(), 'users', uid, DEVICE_CHECKS_COLLECTION);
  const deviceName = describeThisDevice();
  await setDoc(doc(deviceChecks, deviceName), {
    deviceName,
    signInRoute: route,
    checkedAt: serverTimestamp(),
  });
  const storedChecks = await getDocsFromServer(deviceChecks);
  const roundTripMilliseconds = Date.now() - roundTripStartedAt;

  return {
    signInRoute: route,
    signInMilliseconds,
    roundTripMilliseconds,
    checkedDeviceNames: storedChecks.docs.map((check) => check.id).sort(),
  };
}

export function describeSyncConnectionReport(report: SyncConnectionReport): string {
  return [
    `Signed in with the ${report.signInRoute === 'idToken' ? 'ID token' : 'access token'} in ${report.signInMilliseconds} ms.`,
    `Saved and read back in ${report.roundTripMilliseconds} ms.`,
    `Devices checked: ${report.checkedDeviceNames.join(', ')}.`,
  ].join(' ');
}

function describeThisDevice(): string {
  return Platform.isTV ? 'tv' : Platform.OS;
}
