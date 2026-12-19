import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';

import { getGoogleIdentityTokens } from '@/features/auth/googleAuthClient';
import { useOnBackOnline } from '@/features/network/networkStatus';

import { loadCloudBackend } from './cloudBackend';
import {
  createCloudSyncStatusStore,
  describeSyncError,
  type CloudSyncStatus,
  type CloudSyncStatusStore,
} from './cloudSyncStatus';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

type CloudSyncContextValue = {
  /** The account's Firebase user once this device is signed in to it, otherwise null. */
  firebaseUserId: string | null;
  statusStore: CloudSyncStatusStore;
  /** Tries to connect again after a failure. */
  reconnect: () => void;
};

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

type CloudSyncProviderProps = PropsWithChildren<{
  /** The signed-in Google account; its Firebase user holds the synced data. */
  googleUserId: string;
}>;

/**
 * Connects the signed-in Google account to its cloud copy, so the stores below sync between
 * the phone and the TV. Until it connects, and whenever it can't, they keep working on the
 * device alone and catch up once connected.
 */
export function CloudSyncProvider({ googleUserId, children }: CloudSyncProviderProps) {
  const [firebaseUserId, setFirebaseUserId] = useState<string | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [statusStore] = useState(createCloudSyncStatusStore);

  useEffect(() => {
    let isCurrent = true;
    statusStore.setConnection('connecting');

    loadCloudBackend()
      .then((backend) => backend.ensureFirebaseUser(googleUserId, getGoogleIdentityTokens))
      .then((uid) => {
        if (isCurrent) {
          setFirebaseUserId(uid);
          statusStore.setConnection('connected');
        }
      })
      .catch((error: unknown) => {
        console.warn('Could not connect to cloud sync', error);

        if (isCurrent) {
          statusStore.setConnection('failed', describeSyncError(error));
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [connectionAttempt, googleUserId, statusStore]);

  // The cloud copy of accounts not seen for a year is deleted; a TV may stay on for days.
  useEffect(() => {
    if (!firebaseUserId) {
      return;
    }

    const recordSeen = () =>
      loadCloudBackend()
        .then((backend) => backend.recordAccountSeen(firebaseUserId, googleUserId))
        .catch((error: unknown) =>
        console.warn('Could not record the account as seen', error),
      );

    recordSeen();
    const intervalId = setInterval(recordSeen, DAY_MILLISECONDS);
    return () => clearInterval(intervalId);
  }, [firebaseUserId, googleUserId]);

  // A first sign-in needs the network; try again once it is back.
  useOnBackOnline(() => setConnectionAttempt((attempt) => attempt + 1), firebaseUserId === null);

  const contextValue = useMemo<CloudSyncContextValue>(
    () => ({
      firebaseUserId,
      statusStore,
      reconnect: () => setConnectionAttempt((attempt) => attempt + 1),
    }),
    [firebaseUserId, statusStore],
  );

  return <CloudSyncContext.Provider value={contextValue}>{children}</CloudSyncContext.Provider>;
}

export function useCloudSync(): CloudSyncContextValue {
  const contextValue = useContext(CloudSyncContext);

  if (!contextValue) {
    throw new Error('useCloudSync must be used inside a CloudSyncProvider.');
  }

  return contextValue;
}

/** What Settings shows about sync; renders again only when it changes. */
export function useCloudSyncStatus(): CloudSyncStatus {
  const { statusStore } = useCloudSync();
  return useSyncExternalStore(statusStore.subscribe, statusStore.getStatus);
}
