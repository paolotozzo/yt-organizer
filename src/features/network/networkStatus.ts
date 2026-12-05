import { addNetworkStateListener, useNetworkState, type NetworkState } from 'expo-network';
import { useEffect, useRef } from 'react';

/** Offline only when the system says so; an unknown state counts as online. */
function isOfflineState(state: NetworkState): boolean {
  return state.isConnected === false || state.isInternetReachable === false;
}

export function useIsOffline(): boolean {
  return isOfflineState(useNetworkState());
}

/** Calls `onReconnect` each time the device goes from offline back to online. */
export function useOnNetworkReconnect(onReconnect: () => void, isEnabled = true): void {
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  });

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    let wasOffline = false;
    const subscription = addNetworkStateListener((state) => {
      const isOffline = isOfflineState(state);

      if (wasOffline && !isOffline) {
        onReconnectRef.current();
      }

      wasOffline = isOffline;
    });

    return () => subscription.remove();
  }, [isEnabled]);
}
