import { useIsOffline } from '@/features/network/networkStatus';

import { useCloudSync, useCloudSyncStatus } from './CloudSyncProvider';
import type { CloudSyncStatus } from './cloudSyncStatus';

type CloudSyncSummary = {
  /** Short state for a value column, e.g. "Up to date". */
  stateLabel: string;
  /** One sentence on what it means for the person. */
  detail: string;
  /** Present when trying again may help. */
  retry: (() => void) | null;
};

/** How Settings describes sync on this device, shared by the phone and TV layouts. */
export function useCloudSyncSummary(): CloudSyncSummary {
  const status = useCloudSyncStatus();
  const isOffline = useIsOffline();
  const { reconnect } = useCloudSync();

  return describeCloudSync(status, isOffline, reconnect);
}

export function describeCloudSync(
  status: CloudSyncStatus,
  isOffline: boolean,
  reconnect: () => void,
): CloudSyncSummary {
  if (status.connection === 'connecting') {
    return {
      stateLabel: 'Connecting…',
      detail: 'Your data is kept on this device meanwhile.',
      retry: null,
    };
  }

  if (status.connection === 'failed') {
    return {
      stateLabel: 'Not connected',
      detail: isOffline
        ? 'Changes stay on this device and sync once you are back online.'
        : `Couldn't connect (${status.problem ?? 'unknown error'}). Select to try again.`,
      retry: isOffline ? null : reconnect,
    };
  }

  if (status.pendingWriteCount > 0) {
    return {
      stateLabel: isOffline ? 'Waiting for network' : 'Syncing…',
      detail: isOffline
        ? 'Changes are saved on this device and sync once you are back online.'
        : 'Sending your latest changes to your other devices.',
      retry: null,
    };
  }

  if (status.problem) {
    return { stateLabel: 'Sync problem', detail: status.problem, retry: null };
  }

  return {
    stateLabel: 'Up to date',
    detail: status.lastSyncedAt
      ? `Topics, lists, progress and settings match your other devices. Last synced at ${formatTime(status.lastSyncedAt)}.`
      : 'Topics, lists, progress and settings sync with your other devices.',
    retry: null,
  };
}

function formatTime(epochMilliseconds: number): string {
  return new Date(epochMilliseconds).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
