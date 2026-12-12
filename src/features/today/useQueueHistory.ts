import { useCallback, useEffect, useRef, useState } from 'react';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';
import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import {
  createEmptyQueueHistory,
  parseQueueHistory,
  pruneQueueHistory,
  recordPassedOver,
  recordRemovedFromQueue,
  type QueueHistory,
} from './queueHistory';

type QueueHistoryState = {
  history: QueueHistory;
  /** False until the stored history has been read, so no queue is picked without it. */
  isLoaded: boolean;
  recordRemoved: (videoId: string) => void;
  recordPassedOver: (videoIds: readonly string[]) => void;
};

/** What the queue remembers about the videos it showed, kept on this device. */
export function useQueueHistory(userId: string): QueueHistoryState {
  const [history, setHistory] = useState<QueueHistory>(createEmptyQueueHistory);
  const [isLoaded, setIsLoaded] = useState(false);
  // The latest history, so two changes in a row both build on the newest one.
  const historyRef = useRef(history);

  useEffect(() => {
    let isMounted = true;

    readUserDocument('queueHistory', userId)
      .then((storedValue) => {
        if (isMounted && storedValue !== null) {
          const storedHistory = parseQueueHistory(storedValue, Date.now());
          historyRef.current = storedHistory;
          setHistory(storedHistory);
        }
      })
      .catch((error) => console.warn('Could not read the queue history from the device', error))
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const saveHistory = useCallback(
    (change: (history: QueueHistory, now: number) => QueueHistory) => {
      const now = Date.now();
      const updatedHistory = pruneQueueHistory(change(historyRef.current, now), now);
      historyRef.current = updatedHistory;
      setHistory(updatedHistory);
      writeUserDocument('queueHistory', userId, JSON.stringify(updatedHistory)).catch(
        (error: unknown) => reportSaveFailure('queue history', error),
      );
    },
    [userId],
  );

  return {
    history,
    isLoaded,
    recordRemoved: useCallback(
      (videoId: string) =>
        saveHistory((current, now) => recordRemovedFromQueue(current, videoId, now)),
      [saveHistory],
    ),
    recordPassedOver: useCallback(
      (videoIds: readonly string[]) =>
        saveHistory((current, now) => recordPassedOver(current, videoIds, now)),
      [saveHistory],
    ),
  };
}
