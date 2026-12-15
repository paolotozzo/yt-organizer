import { useCallback } from 'react';

import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';
import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';

import {
  createEmptyQueueHistory,
  parseQueueHistory,
  pruneQueueHistory,
  recordPassedOver,
  recordRemovedFromQueue,
  type QueueHistory,
} from './queueHistory';
import { createQueueHistoryCloudAdapter } from './todayQueueCloud';

type QueueHistoryState = {
  history: QueueHistory;
  /** False until the stored history has been read, so no queue is picked without it. */
  isLoaded: boolean;
  recordRemoved: (videoId: string) => void;
  recordPassedOver: (videoIds: readonly string[]) => void;
};

type QueueHistoryAction =
  | { type: 'historyLoaded'; history: QueueHistory }
  | { type: 'videoRemoved'; videoId: string; now: number }
  | { type: 'videosPassedOver'; videoIds: readonly string[]; now: number };

function queueHistoryReducer(history: QueueHistory, action: QueueHistoryAction): QueueHistory {
  switch (action.type) {
    case 'historyLoaded':
      return action.history;
    case 'videoRemoved':
      return pruneQueueHistory(
        recordRemovedFromQueue(history, action.videoId, action.now),
        action.now,
      );
    case 'videosPassedOver':
      return pruneQueueHistory(recordPassedOver(history, action.videoIds, action.now), action.now);
  }
}

const QUEUE_HISTORY_CLOUD_ADAPTER = createQueueHistoryCloudAdapter<QueueHistoryAction>();

async function loadQueueHistory(userId: string): Promise<QueueHistory> {
  const storedValue = await readUserDocument('queueHistory', userId);
  return storedValue === null
    ? createEmptyQueueHistory()
    : parseQueueHistory(storedValue, Date.now());
}

async function saveQueueHistory(userId: string, history: QueueHistory): Promise<void> {
  await writeUserDocument('queueHistory', userId, JSON.stringify(history));
}

/**
 * What the queue remembers about the videos it showed, kept on the device and synced, so "Not
 * for me" on the phone also keeps the video out of the TV's queue.
 */
export function useQueueHistory(userId: string): QueueHistoryState {
  const { state, isLoaded, dispatch } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: queueHistoryReducer,
    createInitialState: createEmptyQueueHistory,
    createRestoredAction: (history): QueueHistoryAction => ({ type: 'historyLoaded', history }),
    loadState: loadQueueHistory,
    saveState: saveQueueHistory,
    description: 'queue history',
    cloud: QUEUE_HISTORY_CLOUD_ADAPTER,
  });

  return {
    history: state,
    isLoaded,
    recordRemoved: useCallback(
      (videoId: string) => dispatch({ type: 'videoRemoved', videoId, now: Date.now() }),
      [dispatch],
    ),
    recordPassedOver: useCallback(
      (videoIds: readonly string[]) =>
        dispatch({ type: 'videosPassedOver', videoIds, now: Date.now() }),
      [dispatch],
    ),
  };
}
