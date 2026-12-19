import { DELETED_FIELD, isCloudMap, type CloudPatch, type CloudPatchValue } from './cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudDocumentId } from './cloudSyncAdapter';
import {
  deleteField,
  doc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  SYNC_PLATFORM_NAME,
  waitForPendingWrites,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
} from './firebaseSdk';
import { getSyncFirestore } from './firebaseSession';

/** Where the synced stores of one Firebase user live. */
const USERS_COLLECTION = 'users';
const LIBRARY_COLLECTION = 'library';
/** Left by the Phase 0 sign-in check; erased with the rest. */
const DEVICE_CHECKS_COLLECTION = 'deviceChecks';

export type CloudDocumentSnapshot = {
  exists: boolean;
  data: unknown;
  /** True while the snapshot comes from the device's cache and the server hasn't confirmed it. */
  isFromCache: boolean;
};

function getLibraryDocument(
  firebaseUserId: string,
  documentId: CloudDocumentId,
): DocumentReference {
  return doc(getSyncFirestore(), USERS_COLLECTION, firebaseUserId, LIBRARY_COLLECTION, documentId);
}

/** Calls `onChange` with the document now and after every change, from any device. */
export function listenToCloudDocument(
  firebaseUserId: string,
  documentId: CloudDocumentId,
  onChange: (snapshot: CloudDocumentSnapshot) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    getLibraryDocument(firebaseUserId, documentId),
    { includeMetadataChanges: true },
    (snapshot: DocumentSnapshot) =>
      onChange({
        exists: snapshot.exists(),
        data: snapshot.data(),
        isFromCache: snapshot.metadata.fromCache,
      }),
    onError,
  );
}

/**
 * Merges the patch into the cloud document. Offline, Firestore keeps it on the device and sends
 * it once back online; the promise settles when the server has it.
 */
export function writeCloudPatch(
  firebaseUserId: string,
  documentId: CloudDocumentId,
  patch: CloudPatch,
): Promise<void> {
  return setDoc(getLibraryDocument(firebaseUserId, documentId), toFirestoreData(patch), {
    merge: true,
  });
}

function toFirestoreData(patch: CloudPatch): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(patch).map(([key, value]) => [key, toFirestoreValue(value)]),
  );
}

function toFirestoreValue(value: CloudPatchValue): unknown {
  if (value === DELETED_FIELD) {
    return deleteField();
  }

  return isCloudMap(value) ? toFirestoreData(value as CloudPatch) : value;
}

/**
 * Records that the account used the app today, on its own record. A daily job deletes the cloud
 * data of accounts not seen for a year (see firebase/functions/src/index.ts).
 */
export function recordAccountSeen(firebaseUserId: string, googleUserId: string): Promise<void> {
  return setDoc(
    doc(getSyncFirestore(), USERS_COLLECTION, firebaseUserId),
    {
      googleUserId,
      lastSeenAt: serverTimestamp(),
      lastSeenPlatform: SYNC_PLATFORM_NAME,
    },
    { merge: true },
  );
}

/** Device kinds the Phase 0 sign-in check wrote a record for. */
const CHECKED_DEVICE_KINDS = ['android', 'ios', 'tv'];

/**
 * Deletes everything the account keeps in the cloud, in one batch. Every signed-in device sees
 * its stores empty out and clears them too. Offline, Firestore keeps the deletion on the device
 * and sends it once back online; the promise settles when the server has it.
 */
export function deleteCloudUserData(firebaseUserId: string): Promise<void> {
  const firestore = getSyncFirestore();
  const batch = writeBatch(firestore);

  for (const documentId of Object.values(CLOUD_DOCUMENT_IDS)) {
    batch.delete(getLibraryDocument(firebaseUserId, documentId));
  }

  for (const deviceKind of CHECKED_DEVICE_KINDS) {
    batch.delete(
      doc(firestore, USERS_COLLECTION, firebaseUserId, DEVICE_CHECKS_COLLECTION, deviceKind),
    );
  }

  // The account's record stays, marked, so devices that find their stores gone can tell this
  // deletion from the cleanup of inactive accounts, which removes the record too.
  batch.set(
    doc(firestore, USERS_COLLECTION, firebaseUserId),
    { dataDeletedAt: serverTimestamp() },
    { merge: true },
  );
  return batch.commit();
}

/**
 * Whether the account's cloud data was deleted on purpose: Delete my data or Disconnect on some
 * device, or access removed from the Google Account (see firebase/functions). When a store's document is gone otherwise, the daily cleanup removed it after a year
 * without use, and the device's own copy should be uploaded again rather than erased.
 *
 * A deletion made on this device, or in another tab of the same browser, shows up here before
 * the server has it. The account's record must be read after that, or it would still lack the
 * mark and the data just deleted would be uploaded again.
 */
export async function wasCloudDataDeletedByPerson(firebaseUserId: string): Promise<boolean> {
  const firestore = getSyncFirestore();
  await waitForPendingWrites(firestore);
  const record = await getDocFromServer(doc(firestore, USERS_COLLECTION, firebaseUserId));
  return record.exists() && record.data()?.dataDeletedAt != null;
}
