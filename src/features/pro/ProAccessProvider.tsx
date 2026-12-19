import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { loadCloudBackend } from '@/features/sync/cloudBackend';
import { useCloudSync } from '@/features/sync/CloudSyncProvider';
import { forgetFirstSyncs } from '@/features/sync/firstSyncRecord';
import type { PaywallDocumentSnapshot } from '@/features/sync/proFirestore';
import { useCurrentTime } from '@/utils/useCurrentTime';

import { DEFAULT_PAYWALL_CONFIG, readPaywallConfig, type PaywallConfig } from './paywallConfig';
import {
  computeAccess,
  computeUnconfirmedAccess,
  type ActiveTopicChoice,
  type ProAccess,
  type ServerAnswer,
} from './proAccess';
import {
  loadProAccess,
  readActiveTopicChoice,
  readEntitlement,
  saveProAccess,
  type StoredProAccess,
} from './proAccessStorage';

type ProAccessContextValue = {
  access: ProAccess;
  config: PaywallConfig;
  /** The Free account's active topics, null until it has a choice. */
  activeTopicChoice: ActiveTopicChoice | null;
  /** Saves the active topics to the account; rejects when the rules refuse a change too soon. */
  saveActiveTopicChoice: (folderIds: string[], chosenByPerson: boolean) => Promise<void>;
  /**
   * The Firebase user whose library the stores sync, or null while sync is off: before the
   * device is connected, before the server has confirmed the access, and on Free.
   */
  syncUserId: string | null;
};

const ProAccessContext = createContext<ProAccessContextValue | null>(null);

type ProAccessProviderProps = PropsWithChildren<{
  googleUserId: string;
}>;

/**
 * What the signed-in account may use: Pro, its trial or Free, with the paywall's settings. It
 * follows the account's entitlement and the settings in Firestore while connected, and starts
 * from the last known answer on the device, so offline starts keep their features.
 */
export function ProAccessProvider({ googleUserId, children }: ProAccessProviderProps) {
  const { firebaseUserId } = useCloudSync();
  const [stored, setStored] = useState<StoredProAccess | null>(null);
  const storedRef = useRef<StoredProAccess | null>(null);
  const now = useCurrentTime();

  const updateStored = useCallback(
    (update: (current: StoredProAccess) => StoredProAccess) => {
      const current = storedRef.current;

      if (!current) {
        return;
      }

      const next = update(current);

      if (next === current) {
        return;
      }

      storedRef.current = next;
      setStored(next);
      saveProAccess(googleUserId, next).catch((error: unknown) =>
        console.warn('Could not save the Pro status', error),
      );
    },
    [googleUserId],
  );

  useEffect(() => {
    let isCurrent = true;

    loadProAccess(googleUserId).then((loaded) => {
      if (isCurrent) {
        storedRef.current = loaded;
        setStored(loaded);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [googleUserId]);

  const isStoredLoaded = stored !== null;

  // Follows the settings and the entitlement; only answers the server confirmed are kept.
  useEffect(() => {
    if (!firebaseUserId || !isStoredLoaded) {
      return;
    }

    let config: PaywallDocumentSnapshot | null = null;
    let entitlement: PaywallDocumentSnapshot | null = null;
    let hasAskedForTrial = false;
    const unsubscribers: (() => void)[] = [];
    let isCurrent = true;

    const recordAnswer = () => {
      if (!config || !entitlement || config.isFromCache || entitlement.isFromCache) {
        return;
      }

      const answer: ServerAnswer = {
        config: readPaywallConfig(config.data),
        entitlement: entitlement.exists ? readEntitlement(entitlement.data) : null,
        receivedAt: Date.now(),
      };
      updateStored((current) =>
        isSameRecentAnswer(current.answer, answer) ? current : { ...current, answer },
      );

      if (!entitlement.exists && !hasAskedForTrial) {
        hasAskedForTrial = true;
        loadCloudBackend()
          .then((backend) => backend.startTrial(firebaseUserId))
          .catch((error: unknown) => console.warn('Could not start the trial', error));
      }
    };

    loadCloudBackend()
      .then((backend) => {
        if (!isCurrent) {
          return;
        }

        const reportError = (error: Error) =>
          console.warn('Could not read the Pro status', error);

        unsubscribers.push(
          backend.listenToPaywallConfig((snapshot) => {
            config = snapshot;
            recordAnswer();
          }, reportError),
          backend.listenToEntitlement(
            firebaseUserId,
            (snapshot) => {
              entitlement = snapshot;
              recordAnswer();
            },
            reportError,
          ),
          backend.listenToActiveTopics(
            firebaseUserId,
            (snapshot) => {
              if (snapshot.exists || !snapshot.isFromCache) {
                const activeTopicChoice = readActiveTopicChoice(snapshot.data);
                updateStored((current) =>
                  JSON.stringify(current.activeTopicChoice) === JSON.stringify(activeTopicChoice)
                    ? current
                    : { ...current, activeTopicChoice },
                );
              }
            },
            reportError,
          ),
        );
      })
      .catch((error: unknown) => console.warn('Could not load the Pro status', error));

    return () => {
      isCurrent = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [firebaseUserId, isStoredLoaded, updateStored]);

  const computedAccess = stored?.answer
    ? computeAccess(stored.answer, now)
    : computeUnconfirmedAccess(stored?.waitingSince ?? now, now);
  // A new object only when something in it changes, not at every minute's tick.
  const access = useMemo<ProAccess>(
    () => computedAccess,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      computedAccess.tier,
      computedAccess.hasFullAccess,
      computedAccess.trialEndsAt,
      computedAccess.isConfirmed,
    ],
  );
  const isSyncAllowed = access.isConfirmed && access.hasFullAccess;
  const syncUserId = isStoredLoaded && isSyncAllowed ? firebaseUserId : null;

  // When sync stops, the device's first-sync records go, so resuming merges both copies again.
  useEffect(() => {
    if (firebaseUserId && access.isConfirmed && !access.hasFullAccess) {
      forgetFirstSyncs(googleUserId, firebaseUserId).catch((error: unknown) =>
        console.warn('Could not reset the sync records', error),
      );
    }
  }, [access.hasFullAccess, access.isConfirmed, firebaseUserId, googleUserId]);

  const saveActiveTopicChoice = useCallback(
    async (folderIds: string[], chosenByPerson: boolean) => {
      if (!firebaseUserId) {
        throw new Error('Not connected to the account yet');
      }

      const backend = await loadCloudBackend();
      await backend.saveActiveTopics(firebaseUserId, folderIds, chosenByPerson);
    },
    [firebaseUserId],
  );

  const config = stored?.answer?.config ?? DEFAULT_PAYWALL_CONFIG;
  const activeTopicChoice = stored?.activeTopicChoice ?? null;

  const contextValue = useMemo<ProAccessContextValue>(
    () => ({ access, config, activeTopicChoice, saveActiveTopicChoice, syncUserId }),
    [access, config, activeTopicChoice, saveActiveTopicChoice, syncUserId],
  );

  return <ProAccessContext.Provider value={contextValue}>{children}</ProAccessContext.Provider>;
}

/** Snapshots repeat as the connection changes; the same answer is saved again hourly at most. */
const ANSWER_REFRESH_MS = 60 * 60 * 1000;

function isSameRecentAnswer(previous: ServerAnswer | null, next: ServerAnswer): boolean {
  return (
    previous !== null &&
    next.receivedAt - previous.receivedAt < ANSWER_REFRESH_MS &&
    JSON.stringify([previous.config, previous.entitlement]) ===
      JSON.stringify([next.config, next.entitlement])
  );
}

export function useProAccess(): ProAccessContextValue {
  const contextValue = useContext(ProAccessContext);

  if (!contextValue) {
    throw new Error('useProAccess must be used inside a ProAccessProvider.');
  }

  return contextValue;
}
