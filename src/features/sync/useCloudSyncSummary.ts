import { useIsOffline } from '@/features/network/networkStatus';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { formatClockTime } from '@/i18n/formatting';

import { useCloudSync, useCloudSyncStatus } from './CloudSyncProvider';
import type { CloudSyncStatus } from './cloudSyncStatus';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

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
  // Describes the state again when the language changes.
  useTranslation();
  const status = useCloudSyncStatus();
  const isOffline = useIsOffline();
  const { reconnect } = useCloudSync();
  const { access } = useProAccess();

  if (access.isConfirmed && !access.hasFullAccess) {
    return { stateLabel: i18n.t('pro.syncOff'), detail: i18n.t('pro.syncOffDetail'), retry: null };
  }

  return describeCloudSync(status, isOffline, reconnect);
}

export function describeCloudSync(
  status: CloudSyncStatus,
  isOffline: boolean,
  reconnect: () => void,
): CloudSyncSummary {
  if (status.connection === 'connecting') {
    return {
      stateLabel: i18n.t('sync.connecting'),
      detail: i18n.t('sync.connectingDetail'),
      retry: null,
    };
  }

  if (status.connection === 'failed') {
    return {
      stateLabel: i18n.t('sync.notConnected'),
      detail: isOffline
        ? i18n.t('sync.notConnectedOffline')
        : i18n.t('sync.notConnectedDetail', {
            problem: status.problem ?? i18n.t('sync.unknownError'),
          }),
      retry: isOffline ? null : reconnect,
    };
  }

  if (status.pendingWriteCount > 0) {
    return {
      stateLabel: isOffline ? i18n.t('sync.waitingForNetwork') : i18n.t('sync.syncing'),
      detail: isOffline ? i18n.t('sync.waitingForNetworkDetail') : i18n.t('sync.syncingDetail'),
      retry: null,
    };
  }

  if (status.problem) {
    return { stateLabel: i18n.t('sync.problem'), detail: status.problem, retry: null };
  }

  return {
    stateLabel: i18n.t('sync.upToDate'),
    detail: status.lastSyncedAt
      ? i18n.t('sync.upToDateDetail', { time: formatClockTime(status.lastSyncedAt) })
      : i18n.t('sync.upToDateNeverSynced'),
    retry: null,
  };
}
