/**
 * What Settings shows about sync: whether this device is connected, whether changes are still
 * on their way to the cloud and when it last heard from the cloud. Kept outside React state so
 * only the screens that show it render when it changes.
 */

export type CloudSyncConnection = 'connecting' | 'connected' | 'failed';

export type CloudSyncStatus = {
  connection: CloudSyncConnection;
  /** Writes made on this device that the server hasn't confirmed yet. */
  pendingWriteCount: number;
  /** When the server last confirmed a write or sent the latest data, in epoch milliseconds. */
  lastSyncedAt: number | null;
  /** The last error, in words, until sync works again. */
  problem: string | null;
};

const INITIAL_STATUS: CloudSyncStatus = {
  connection: 'connecting',
  pendingWriteCount: 0,
  lastSyncedAt: null,
  problem: null,
};

export type CloudSyncStatusStore = {
  getStatus: () => CloudSyncStatus;
  subscribe: (listener: () => void) => () => void;
  setConnection: (connection: CloudSyncConnection, problem?: string | null) => void;
  /** Counts the write as pending until it settles. */
  trackWrite: (write: Promise<void>) => void;
  markSynced: () => void;
  reportProblem: (error: unknown) => void;
};

export function createCloudSyncStatusStore(): CloudSyncStatusStore {
  let status = INITIAL_STATUS;
  const listeners = new Set<() => void>();

  const update = (change: Partial<CloudSyncStatus>) => {
    status = { ...status, ...change };
    listeners.forEach((listener) => listener());
  };

  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setConnection(connection, problem = null) {
      update({ connection, problem });
    },
    trackWrite(write) {
      update({ pendingWriteCount: status.pendingWriteCount + 1 });
      write.then(
        () =>
          update({
            pendingWriteCount: status.pendingWriteCount - 1,
            lastSyncedAt: Date.now(),
            problem: null,
          }),
        (error: unknown) =>
          update({
            pendingWriteCount: status.pendingWriteCount - 1,
            problem: describeSyncError(error),
          }),
      );
    },
    markSynced() {
      update({ lastSyncedAt: Date.now(), problem: null });
    },
    reportProblem(error) {
      update({ problem: describeSyncError(error) });
    },
  };
}

export function describeSyncError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : null;
  const message = error instanceof Error ? error.message : String(error);
  return code ? `${message} (${code})` : message;
}
