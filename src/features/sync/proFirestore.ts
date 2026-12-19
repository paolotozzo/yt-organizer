import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentSnapshot,
} from './firebaseSdk';
import { getSyncFirestore } from './firebaseSession';

/**
 * The account's paywall documents (see firebase/firestore.rules): the settings everyone shares,
 * its entitlement, written by the server, and its choice of active topics on Free.
 */
const PAYWALL_CONFIG_PATH = ['config', 'paywall'] as const;
const ENTITLEMENTS_COLLECTION = 'entitlements';
const ACTIVE_TOPICS_COLLECTION = 'activeTopics';

export type PaywallDocumentSnapshot = {
  exists: boolean;
  /** Pending server timestamps read as null. */
  data: Record<string, unknown> | undefined;
  /** True while the snapshot comes from the device's cache and the server hasn't confirmed it. */
  isFromCache: boolean;
};

function listen(
  path: readonly [string, string],
  onChange: (snapshot: PaywallDocumentSnapshot) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(getSyncFirestore(), path[0], path[1]),
    { includeMetadataChanges: true },
    (snapshot: DocumentSnapshot) =>
      onChange({
        exists: snapshot.exists(),
        data: snapshot.data() as Record<string, unknown> | undefined,
        isFromCache: snapshot.metadata.fromCache,
      }),
    onError,
  );
}

export function listenToPaywallConfig(
  onChange: (snapshot: PaywallDocumentSnapshot) => void,
  onError: (error: Error) => void,
): () => void {
  return listen(PAYWALL_CONFIG_PATH, onChange, onError);
}

export function listenToEntitlement(
  firebaseUserId: string,
  onChange: (snapshot: PaywallDocumentSnapshot) => void,
  onError: (error: Error) => void,
): () => void {
  return listen([ENTITLEMENTS_COLLECTION, firebaseUserId], onChange, onError);
}

/**
 * Starts the trial of an account that has none: accounts signed in on a device before the
 * paywall existed never went through the server's first sign-in, which starts it. The rules
 * accept only the server's time and refuse it once the document exists.
 */
export function startTrial(firebaseUserId: string): Promise<void> {
  return setDoc(doc(getSyncFirestore(), ENTITLEMENTS_COLLECTION, firebaseUserId), {
    trialStartedAt: serverTimestamp(),
  });
}

export function listenToActiveTopics(
  firebaseUserId: string,
  onChange: (snapshot: PaywallDocumentSnapshot) => void,
  onError: (error: Error) => void,
): () => void {
  return listen([ACTIVE_TOPICS_COLLECTION, firebaseUserId], onChange, onError);
}

/** Saves the Free account's active topics; the rules refuse a change made too soon. */
export function saveActiveTopics(
  firebaseUserId: string,
  folderIds: string[],
  chosenByPerson: boolean,
): Promise<void> {
  return setDoc(doc(getSyncFirestore(), ACTIVE_TOPICS_COLLECTION, firebaseUserId), {
    folderIds,
    chosenByPerson,
    changedAt: serverTimestamp(),
  });
}
