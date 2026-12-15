import type { CloudDocument, CloudValue } from '@/features/sync/cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';

import { mergeQueueHistories, readQueueHistory, type QueueHistory } from './queueHistory';
import { readSavedPlan, type SavedPlan } from './savedPlanSerialization';

/**
 * The Today queue in the cloud, so the phone and the TV show the same videos, and what the queue
 * remembers about the videos it showed (see QueueHistory).
 *
 *   todayPlan:    { plan: { videoIds, budgetMinutes, excludesShorts?, createdAt } }
 *   queueHistory: { entriesByVideoId: { [videoId]: { timesPassedOver, lastPassedOverAt,
 *                                                    removedAt } } }
 */

export function createSavedPlanCloudAdapter<Action>(): CloudSyncAdapter<SavedPlan | null, Action> {
  return {
    documentId: CLOUD_DOCUMENT_IDS.todayPlan,
    toDocument: savedPlanToDocument,
    readDocument: (data) => savedPlanToDocument(readPlanOfDocument(data)),
    fromDocument: (document) => readPlanOfDocument(document),
    // The newer plan wins: it is the one the person last asked for.
    mergeForFirstSync: (localDocument, cloudDocument) => {
      const localPlan = readPlanOfDocument(localDocument);
      const cloudPlan = readPlanOfDocument(cloudDocument);
      const isLocalNewer =
        localPlan !== null && (cloudPlan === null || localPlan.createdAt > cloudPlan.createdAt);
      return isLocalNewer ? localDocument : cloudDocument;
    },
  };
}

function savedPlanToDocument(plan: SavedPlan | null): CloudDocument {
  if (!plan) {
    return {};
  }

  const planValue: Record<string, CloudValue> = {
    videoIds: plan.videoIds,
    budgetMinutes: plan.budgetMinutes,
    createdAt: plan.createdAt,
  };

  if (plan.excludesShorts !== undefined) {
    planValue.excludesShorts = plan.excludesShorts;
  }

  return { plan: planValue };
}

function readPlanOfDocument(data: unknown): SavedPlan | null {
  const planValue =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>).plan : null;
  return readSavedPlan(planValue, Date.now());
}

export function createQueueHistoryCloudAdapter<Action>(): CloudSyncAdapter<QueueHistory, Action> {
  return {
    documentId: CLOUD_DOCUMENT_IDS.queueHistory,
    toDocument: queueHistoryToDocument,
    readDocument: (data) => queueHistoryToDocument(readQueueHistory(data, Date.now())),
    fromDocument: (document) => readQueueHistory(document, Date.now()),
    mergeForFirstSync: (localDocument, cloudDocument) =>
      queueHistoryToDocument(
        mergeQueueHistories(
          readQueueHistory(cloudDocument, Date.now()),
          readQueueHistory(localDocument, Date.now()),
        ),
      ),
  };
}

function queueHistoryToDocument(history: QueueHistory): CloudDocument {
  const entries: Record<string, CloudValue> = {};

  for (const [videoId, entry] of Object.entries(history.entriesByVideoId)) {
    entries[videoId] = {
      timesPassedOver: entry.timesPassedOver,
      lastPassedOverAt: entry.lastPassedOverAt,
      removedAt: entry.removedAt,
    };
  }

  return { entriesByVideoId: entries };
}
