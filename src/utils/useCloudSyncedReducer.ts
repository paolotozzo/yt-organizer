import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import { AppState } from 'react-native';

import {
  areCloudValuesEqual,
  diffCloudDocuments,
  type CloudDocument,
} from '@/features/sync/cloudDocument';
import type { CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';
import {
  listenToCloudDocument,
  wasCloudDataDeletedByPerson,
  writeCloudPatch,
  type CloudDocumentSnapshot,
} from '@/features/sync/cloudSyncFirestore';
import { useCloudSync } from '@/features/sync/CloudSyncProvider';
import { hasSyncedBefore, recordFirstSync } from '@/features/sync/firstSyncRecord';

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
  const { firebaseUserId, statusStore } = useCloudSync();
  const { dispatch: dispatchLocally, getLatestState, isLoaded, releaseHeldBackActions } = persisted;
  const { storageKey, cloud, createRestoredAction, heldBackActions } = options;

  const phaseRef = useRef<SyncPhase>('local');
  /** The cloud document as last written or received; changes are written relative to it. */
  const cloudDocumentRef = useRef<CloudDocument | null>(null);
  const delayedWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optionsRef = useRef({ cloud, createRestoredAction, heldBackActions });

  useEffect(() => {
    optionsRef.current = { cloud, createRestoredAction, heldBackActions };
  });

  const writePatch = useCallback(
    (from: CloudDocument, to: CloudDocument): boolean => {
      const { cloud: adapter } = optionsRef.current;
      const patch = diffCloudDocuments(from, to, { isTombstonedPath: adapter.isTombstonedPath });

      if (!patch || !firebaseUserId) {
        return false;
      }

      const write = writeCloudPatch(firebaseUserId, adapter.documentId, patch);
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
    (cloudDocument: CloudDocument) => {
      const { cloud: adapter } = optionsRef.current;
      const localDocument = adapter.toDocument(getLatestState());
      const mergedDocument = adapter.mergeForFirstSync(localDocument, cloudDocument);
      const restoredDocument = restoreFromDocument(mergedDocument);

      writePatch(cloudDocument, restoredDocument);
      cloudDocumentRef.current = restoredDocument;
      phaseRef.current = 'live';
    },
    [getLatestState, restoreFromDocument, writePatch],
  );

  /**
   * The cloud document is gone. If the person deleted their data on some device, this device
   * erases its copy too; if the daily cleanup removed it after 30 days without use, this device
   * uploads its copy again, as on a first sync.
   */
  const handleMissingCloudDocument = useCallback(() => {
    if (!firebaseUserId) {
      return;
    }

    phaseRef.current = 'checkingDeletion';

    wasCloudDataDeletedByPerson(firebaseUserId)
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

      if (phaseRef.current === 'awaitingFirstSync') {
        // Merging with a copy the server hasn't confirmed could miss the other devices' data.
        if (!snapshot.isFromCache) {
          mergeFirstSync(adapter.readDocument(snapshot.exists ? snapshot.data : undefined));
        }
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

    hasSyncedBefore(storageKey, firebaseUserId, documentId)
      .catch(() => false)
      .then((syncedBefore) => {
        if (!isCurrent) {
          return;
        }

        phaseRef.current = syncedBefore ? 'live' : 'awaitingFirstSync';
        // The cloud had the stored state when this device last synced; changes made since it
        // loaded, before it connected, go out with the first snapshot.
        cloudDocumentRef.current = syncedBefore ? loadedDocumentRef.current : null;
        unsubscribe = listenToCloudDocument(
          firebaseUserId,
          documentId,
          (snapshot) => {
            const wasAwaitingFirstSync = phaseRef.current === 'awaitingFirstSync';
            applyCloudSnapshot(snapshot);

            if (wasAwaitingFirstSync && phaseRef.current === 'live') {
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
      });

    return () => {
      isCurrent = false;
      unsubscribe?.();
      phaseRef.current = 'local';
      cloudDocumentRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, firebaseUserId, storageKey]);

  const dispatch = useCallback<Dispatch<Action>>(
    (action) => {
      const previousState = getLatestState();
      dispatchLocally(action);
      const nextState = getLatestState();

      if (nextState === previousState || phaseRef.current !== 'live') {
        return;
      }

      const { cloud: adapter, heldBackActions: heldBack } = optionsRef.current;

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
    [dispatchLocally, flushToCloud, getLatestState, restoreFromDocument],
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
