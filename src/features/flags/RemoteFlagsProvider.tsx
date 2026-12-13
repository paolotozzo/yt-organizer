import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  DEFAULT_REMOTE_FLAGS,
  parseRemoteFlags,
  REMOTE_FLAGS_URL,
  type RemoteFlags,
} from './remoteFlags';

/** The last flags downloaded, used at the next launch until a newer copy arrives. */
const STORED_FLAGS_KEY = 'app:remoteFlags';
/** Coming back to the app reads the file again at most this often. */
const MINIMUM_RECHECK_INTERVAL_MILLISECONDS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MILLISECONDS = 8_000;

const RemoteFlagsContext = createContext<RemoteFlags>(DEFAULT_REMOTE_FLAGS);

/**
 * Reads the remote flags at launch and whenever the app comes back to the front. Until the file
 * arrives the last stored copy applies, or the built-in defaults; a failed download changes
 * nothing.
 */
export function RemoteFlagsProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<RemoteFlags>(DEFAULT_REMOTE_FLAGS);

  useEffect(() => {
    let isMounted = true;
    let lastCheckedAt = 0;

    async function downloadFlags() {
      lastCheckedAt = Date.now();
      const serializedFlags = await fetchFlagsFile();

      if (serializedFlags !== null && isMounted) {
        setFlags(parseRemoteFlags(serializedFlags));
        AsyncStorage.setItem(STORED_FLAGS_KEY, serializedFlags).catch((error) =>
          console.warn('Could not store the remote flags', error),
        );
      }
    }

    AsyncStorage.getItem(STORED_FLAGS_KEY)
      .then((storedFlags) => {
        if (isMounted && storedFlags !== null) {
          setFlags(parseRemoteFlags(storedFlags));
        }
      })
      .catch((error) => console.warn('Could not read the stored remote flags', error))
      .finally(() => downloadFlags());

    const subscription = AppState.addEventListener('change', (appState) => {
      if (
        appState === 'active' &&
        Date.now() - lastCheckedAt >= MINIMUM_RECHECK_INTERVAL_MILLISECONDS
      ) {
        downloadFlags();
      }
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  return <RemoteFlagsContext.Provider value={flags}>{children}</RemoteFlagsContext.Provider>;
}

export function useRemoteFlags(): RemoteFlags {
  return useContext(RemoteFlagsContext);
}

/** The file's text, or null when it couldn't be downloaded or isn't valid JSON. */
async function fetchFlagsFile(): Promise<string | null> {
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MILLISECONDS);

  try {
    const response = await fetch(REMOTE_FLAGS_URL, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: abortController.signal,
    });

    if (!response.ok) {
      return null;
    }

    const text = await response.text();
    JSON.parse(text);
    return text;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
