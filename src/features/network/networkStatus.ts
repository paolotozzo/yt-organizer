import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useStableCallback } from '@/utils/useStableCallback';

import { connectivityMonitor } from './connectivityMonitor';

/** While offline, the system is asked this often, since it doesn't report every change. */
const OFFLINE_RECHECK_INTERVAL_MILLISECONDS = 5_000;

export function useIsOffline(): boolean {
  return useSyncExternalStore(connectivityMonitor.subscribe, connectivityMonitor.isOffline);
}

/** Calls `onBackOnline` each time the app can reach the internet again after it could not. */
export function useOnBackOnline(onBackOnline: () => void, isEnabled = true): void {
  const runOnBackOnline = useStableCallback(onBackOnline);

  useEffect(
    () => (isEnabled ? connectivityMonitor.subscribeToBackOnline(runOnBackOnline) : undefined),
    [isEnabled, runOnBackOnline],
  );
}

/**
 * Feeds the system's network state to the connectivity monitor. Mount it once, for the whole app.
 *
 * Android blocks the network of apps in the background and then reports "not connected", but
 * reports nothing when it lifts the block. So the state is read again on every return to the
 * foreground, and every few seconds while the app counts as offline.
 */
export function useSystemNetworkSignal(): void {
  const isOffline = useIsOffline();

  useEffect(() => {
    readSystemNetwork();
    const networkSubscription = addNetworkStateListener(reportSystemNetwork);
    const appStateSubscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') {
        connectivityMonitor.startAfresh();
        readSystemNetwork();
      }
    });

    return () => {
      networkSubscription.remove();
      appStateSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!isOffline) {
      return;
    }

    const timer = setInterval(readSystemNetwork, OFFLINE_RECHECK_INTERVAL_MILLISECONDS);
    return () => clearInterval(timer);
  }, [isOffline]);
}

function readSystemNetwork(): void {
  getNetworkStateAsync()
    .then(reportSystemNetwork)
    .catch((error: unknown) => console.warn('Could not read the network state', error));
}

/** An unknown state counts as connected: only a clear "no" is evidence. */
function reportSystemNetwork({ isConnected, isInternetReachable }: NetworkState): void {
  connectivityMonitor.reportSystemNetwork({
    hasNetwork: isConnected !== false,
    isInternetUnreachable: isInternetReachable === false,
  });
}
