import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import { AppState } from 'react-native';

import {
  areCloudValuesEqual,
  DELETED_FIELD,
  diffCloudDocuments,
  EXPIRED_DATA_REMOVED_FIELD,
  wasExpiredDataRemoved,
  type CloudDocument,
  type CloudPatch,
} from '@/features/sync/cloudDocument';
import type { CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';
import { loadCloudBackend } from '@/features/sync/cloudBackend';
import type { CloudDocumentSnapshot } from '@/features/sync/cloudSyncFirestore';
import { useCloudSync } from '@/features/sync/CloudSyncProvider';
import { hasSyncedBefore, recordFirstSync } from '@/features/sync/firstSyncRecord';
import { useProAccess } from '@/features/pro/ProAccessProvider';

import {
  usePersistedReducer,
  type PersistedReducer,
  type PersistedReducerOptions,
} from './usePersistedReducer';

/**
 * Changes that may wait before they go to the cloud, such as the position of a playing video:
 * at most one write per this delay. Everything else is written at once.
 */
const DELAYED_CLOUD_WRITE_MS = 2 * 60 * 1000;

type CloudSyncedReducerOptions<State, Action> = PersistedReducerOptions<State, Action> & {
  cloud: CloudSyncAdapter<State, Action>;
};

/** Where the store is in syncing with its cloud document. */
type SyncPhase =
  /** Not connected yet: changes stay on the device and are merged at the first sync. */
  | 'local'
  /** Connected, waiting for the server's copy to merge with on this device's first sync. */
  | 'awaitingFirstSync'
  /** The cloud document is gone; asking the server whether the person deleted it. */
  | 'checkingDeletion'
  /**
   * The daily cleanup removed expired YouTube data from the cloud copy (see
   * EXPIRED_DATA_REMOVED_FIELD). This device keeps its own copy, unsynced, until it has checked
   * it with YouTube (see `isRecheckAction`), then merges it with the cloud copy as on a first
   * sync, so neither unchecked data goes back up nor the device's own copy is lost.
   */
  | 'awaitingRecheck'
  | 'live';

/**
 * A `usePersistedReducer` whose state also syncs with the account's other devices through one
 * cloud document (see CloudSyncAdapter). The device copy stays the one the screens read, so the
 * app starts and works offline as before; the cloud copy is merged in whenever it changes.
 *
 * Each change is written as the difference between the state the cloud had and the new one, so
 * only what changed is sent. Held-back actions that `canSaveLater` wait up to two minutes and
 * go out with the next write or when the app leaves the foreground.
 */
export function useCloudSyncedReducer<State, Action>(
  options: CloudSyncedReducerOptions<State, Action>,
): PersistedReducer<State, Action> {
  const persisted = usePersistedReducer(options);
  const { statusStore } = useCloudSync();
  // Null while sync is off for the account, e.g. on Free: the store then stays on the device.
  const { syncUserId: firebaseUserId } = useProAccess();
  const { dispatch: dispatchLocally, getLatestState, isLoaded, releaseHeldBackActions } = persisted;
  const { storageKey, cloud, createRestoredAction, heldBackActions } = options;

  const phaseRef = useRef<SyncPhase>('local');
  /** The cloud document as last written or received; changes are written relative to it. */
  const cloudDocumentRef = useRef<CloudDocument | null>(null);
  const delayedWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** While awaiting a recheck: whether `cloudDocumentRef` holds the server's copy. */
  const hasServerCopyRef = useRef(false);
  /** The storage key whose state was checked with YouTube in this session (`isRecheckAction`). */
  const recheckedStorageKeyRef = useRef<string | null>(null);
  const optionsRef = useRef({ cloud, createRestoredAction, heldBackActions, storageKey });

  useEffect(() => {
    optionsRef.current = { cloud, createRestoredAction, heldBackActions, storageKey };
  });

  /** Writes what changed from `from` to `to`, with `extraPatch` in the same write if given. */
  const writePatch = useCallback(
    (from: CloudDocument, to: CloudDocument, extraPatch?: CloudPatch): boolean => {
      const { cloud: adapter } = optionsRef.current;
      const changes = diffCloudDocuments(from, to, { isTombstonedPath: adapter.isTombstonedPath });
      const patch = extraPatch ? { ...changes, ...extraPatch } : changes;

      if (!patch || !firebaseUserId) {
        return false;
      }

      const write = loadCloudBackend().then((backend) =>
        backend.writeCloudPatch(firebaseUserId, adapter.documentId, patch),
      );
      statusStore.trackWrite(write);
      write.catch((error: unknown) =>
        console.warn(`Could not sync the ${options.description}`, error),
      );
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firebaseUserId, statusStore],
  );

  /** Writes what changed since the cloud last had the state. True if anything was written. */
  const flushToCloud = useCallback((): boolean => {
    if (delayedWriteTimerRef.current) {
      clearTimeout(delayedWriteTimerRef.current);
      delayedWriteTimerRef.current = null;
    }

    const cloudDocument = cloudDocumentRef.current;

    if (phaseRef.current !== 'live' || !cloudDocument) {
      return false;
    }

    const latestDocument = optionsRef.current.cloud.toDocument(getLatestState());
    cloudDocumentRef.current = latestDocument;
    return writePatch(cloudDocument, latestDocument);
  }, [getLatestState, writePatch]);

  /** Shows the state built from a cloud document, unless the screens already show the same. */
  const restoreFromDocument = useCallback(
    (document: CloudDocument): CloudDocument => {
      const { cloud: adapter, createRestoredAction: restore } = optionsRef.current;
      const latestState = getLatestState();
      const nextState = adapter.fromDocument(document, latestState);
      const nextDocument = adapter.toDocument(nextState);

      if (!areCloudValuesEqual(nextDocument, adapter.toDocument(latestState))) {
        dispatchLocally(restore(nextState));
      }

      return nextDocument;
    },
    [dispatchLocally, getLatestState],
  );

  const mergeFirstSync = useCallback(
    (cloudDocument: CloudDocument, extraPatch?: CloudPatch) => {
      const { cloud: adapter } = optionsRef.current;
      const localDocument = adapter.toDocument(getLatestState());
      const mergedDocument = adapter.mergeForFirstSync(localDocument, cloudDocument);
      const restoredDocument = restoreFromDocument(mergedDocument);

      writePatch(cloudDocument, restoredDocument, extraPatch);
      cloudDocumentRef.current = restoredDocument;
      phaseRef.current = 'live';
    },
    [getLatestState, restoreFromDocument, writePatch],
  );

  /**
   * Waits for this device to check its copy with YouTube, then brings back what the daily
   * cleanup removed and clears the cleanup's mark in the same write. Merges only with the
   * server's copy, like a first sync.
   */
  const awaitRecheck = useCallback(
    (cloudDocument: CloudDocument, isServerCopy: boolean) => {
      phaseRef.current = 'awaitingRecheck';
      cloudDocumentRef.current = cloudDocument;
      hasServerCopyRef.current = isServerCopy;

      if (isServerCopy && recheckedStorageKeyRef.current === optionsRef.current.storageKey) {
        mergeFirstSync(cloudDocument, { [EXPIRED_DATA_REMOVED_FIELD]: DELETED_FIELD });
      }
    },
    [mergeFirstSync],
  );

  /**
   * The cloud document is gone. If the person deleted their data on some device, this device
   * erases its copy too; if the daily cleanup removed it after a year without use, this device
   * uploads its copy again, as on a first sync.
   */
  const handleMissingCloudDocument = useCallback(() => {
    if (!firebaseUserId) {
      return;
    }

    phaseRef.current = 'checkingDeletion';

    loadCloudBackend()
      .then((backend) => backend.wasCloudDataDeletedByPerson(firebaseUserId))
      .then((wasDeletedByPerson) => {
        if (phaseRef.current !== 'checkingDeletion') {
          return;
        }

        const emptyDocument = optionsRef.current.cloud.readDocument(undefined);

        if (wasDeletedByPerson) {
          cloudDocumentRef.current = restoreFromDocument(emptyDocument);
          phaseRef.current = 'live';
        } else {
          mergeFirstSync(emptyDocument);
        }
      })
      .catch((error: unknown) => {
        // Offline again: the next snapshot from the server asks once more.
        if (phaseRef.current === 'checkingDeletion') {
          phaseRef.current = 'live';
        }
        console.warn('Could not check why the synced data is gone', error);
      });
  }, [firebaseUserId, mergeFirstSync, restoreFromDocument]);

  const applyCloudSnapshot = useCallback(
    (snapshot: CloudDocumentSnapshot) => {
      const { cloud: adapter } = optionsRef.current;

      if (!snapshot.isFromCache) {
        statusStore.markSynced();
      }

      const isExpiredDataRemoved =
        adapter.isRecheckAction !== undefined &&
        snapshot.exists &&
        wasExpiredDataRemoved(snapshot.data);

      if (phaseRef.current === 'awaitingFirstSync') {
        // Merging with a copy the server hasn't confirmed could miss the other devices' data.
        if (!snapshot.isFromCache) {
          const cloudDocument = adapter.readDocument(snapshot.exists ? snapshot.data : undefined);

          if (isExpiredDataRemoved) {
            awaitRecheck(cloudDocument, true);
          } else {
            mergeFirstSync(cloudDocument);
          }
        }
        return;
      }

      if (phaseRef.current === 'awaitingRecheck') {
        if (!snapshot.exists) {
          // Deleted meanwhile: the usual check of who deleted it decides, from the server.
          if (!snapshot.isFromCache) {
            phaseRef.current = 'live';
            handleMissingCloudDocument();
          }
        } else if (!(hasServerCopyRef.current && snapshot.isFromCache)) {
          awaitRecheck(adapter.readDocument(snapshot.data), !snapshot.isFromCache);
        }
        return;
      }

      // Checked before the cached copy: never restored from a copy the cleanup emptied.
      if (phaseRef.current === 'live' && isExpiredDataRemoved) {
        awaitRecheck(adapter.readDocument(snapshot.data), !snapshot.isFromCache);
        return;
      }

      // A document missing from the cache alone says nothing; only the server can say it's gone.
      if (phaseRef.current !== 'live' || (!snapshot.exists && snapshot.isFromCache)) {
        return;
      }

      if (!snapshot.exists) {
        handleMissingCloudDocument();
        return;
      }

      // This device's own changes go out first; the snapshot that follows includes them.
      if (flushToCloud()) {
        return;
      }

      const cloudDocument = adapter.readDocument(snapshot.exists ? snapshot.data : undefined);

      if (
        cloudDocumentRef.current &&
        areCloudValuesEqual(cloudDocument, cloudDocumentRef.current)
      ) {
        return;
      }

      const restoredDocument = restoreFromDocument(cloudDocument);
      // The state may differ from the cloud copy, e.g. entries past a limit were dropped or two
      // devices moved topics at once; the cloud gets the settled version.
      writePatch(cloudDocument, restoredDocument);
      cloudDocumentRef.current = restoredDocument;
    },
    [
      awaitRecheck,
      flushToCloud,
      handleMissingCloudDocument,
      mergeFirstSync,
      restoreFromDocument,
      statusStore,
      writePatch,
    ],
  );

  /** The stored state as loaded from the device, before any change of this session. */
  const loadedDocumentRef = useRef<CloudDocument | null>(null);

  useEffect(() => {
    loadedDocumentRef.current = isLoaded
      ? optionsRef.current.cloud.toDocument(getLatestState())
      : null;
  }, [getLatestState, isLoaded]);

  // Listens to the cloud document once the device copy is loaded and the account is connected.
  useEffect(() => {
    if (!isLoaded || !firebaseUserId) {
      return;
    }

    const { documentId } = optionsRef.current.cloud;
    let unsubscribe: (() => void) | null = null;
    let isCurrent = true;

    Promise.all([
      hasSyncedBefore(storageKey, firebaseUserId, documentId).catch(() => false),
      loadCloudBackend(),
    ])
      .then(([syncedBefore, backend]) => {
        if (!isCurrent) {
          return;
        }

        phaseRef.current = syncedBefore ? 'live' : 'awaitingFirstSync';
        // The cloud had the stored state when this device last synced; changes made since it
        // loaded, before it connected, go out with the first snapshot.
        cloudDocumentRef.current = syncedBefore ? loadedDocumentRef.current : null;
        unsubscribe = backend.listenToCloudDocument(
          firebaseUserId,
          documentId,
          (snapshot) => {
            const wasAwaitingFirstSync = phaseRef.current === 'awaitingFirstSync';
            applyCloudSnapshot(snapshot);

            // Awaiting a recheck after the first merge needs the cleanup's mark, which stays
            // until some device has merged, so the next start awaits it again.
            if (wasAwaitingFirstSync && phaseRef.current !== 'awaitingFirstSync') {
              recordFirstSync(storageKey, firebaseUserId, documentId).catch((error: unknown) =>
                console.warn('Could not record the first sync', error),
              );
            }
          },
          (error) => {
            console.warn(`Could not listen to the synced ${options.description}`, error);
            statusStore.reportProblem(error);
          },
        );
      })
      .catch((error: unknown) => {
        // Only loading the sync code can fail here, e.g. a web app opened offline.
        console.warn(`Could not start syncing the ${options.description}`, error);
        statusStore.reportProblem(error);
      });

    return () => {
      isCurrent = false;
      unsubscribe?.();
      phaseRef.current = 'local';
      cloudDocumentRef.current = null;
      hasServerCopyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, firebaseUserId, storageKey]);

  const dispatch = useCallback<Dispatch<Action>>(
    (action) => {
      const previousState = getLatestState();
      dispatchLocally(action);
      const nextState = getLatestState();
      const { cloud: adapter, heldBackActions: heldBack, storageKey: key } = optionsRef.current;

      if (adapter.isRecheckAction?.(action)) {
        recheckedStorageKeyRef.current = key;

        if (
          phaseRef.current === 'awaitingRecheck' &&
          hasServerCopyRef.current &&
          cloudDocumentRef.current
        ) {
          mergeFirstSync(cloudDocumentRef.current, {
            [EXPIRED_DATA_REMOVED_FIELD]: DELETED_FIELD,
          });
          return;
        }
      }

      if (nextState === previousState || phaseRef.current !== 'live') {
        return;
      }

      if (
        adapter.isSuspiciousChange?.(action, previousState, nextState) &&
        cloudDocumentRef.current
      ) {
        console.warn(`Kept the synced ${options.description}: a change removed too much at once`);
        restoreFromDocument(cloudDocumentRef.current);
        return;
      }

      if (heldBack?.isHeldBack(action) && heldBack.canSaveLater(action)) {
        delayedWriteTimerRef.current ??= setTimeout(flushToCloud, DELAYED_CLOUD_WRITE_MS);
        return;
      }

      flushToCloud();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dispatchLocally, flushToCloud, getLatestState, mergeFirstSync, restoreFromDocument],
  );

  const releaseAndSync = useCallback(() => {
    releaseHeldBackActions();
    flushToCloud();
  }, [flushToCloud, releaseHeldBackActions]);

  // The app may be killed any time once in the background, so delayed changes go out first.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') {
        flushToCloud();
      }
    });

    return () => subscription.remove();
  }, [flushToCloud]);

  // A delayed write is dropped on unmount, like the device save: signing out or deleting the
  // account's data unmounts the providers, and a late write would bring the data back.
  useEffect(
    () => () => {
      if (delayedWriteTimerRef.current) {
        clearTimeout(delayedWriteTimerRef.current);
      }
    },
    [],
  );

  return { ...persisted, dispatch, releaseHeldBackActions: releaseAndSync };
}
