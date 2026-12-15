import { useCallback } from 'react';

import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';
import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';

import { parseSavedPlan, type SavedPlan } from './savedPlanSerialization';
import { createSavedPlanCloudAdapter } from './todayQueueCloud';

export type { SavedPlan } from './savedPlanSerialization';

/** A plan to save; when it was made is added on saving. */
export type NewPlan = Omit<SavedPlan, 'createdAt'>;

type SavedPlanState = {
  savedPlan: SavedPlan | null;
  /** False until the stored plan has been read, so no new plan replaces it too early. */
  isLoaded: boolean;
  savePlan: (plan: NewPlan) => void;
};

type SavedPlanAction =
  | { type: 'planLoaded'; plan: SavedPlan | null }
  | { type: 'planSaved'; plan: SavedPlan };

function savedPlanReducer(plan: SavedPlan | null, action: SavedPlanAction): SavedPlan | null {
  switch (action.type) {
    case 'planLoaded':
      return action.plan;
    case 'planSaved':
      return action.plan;
  }
}

const SAVED_PLAN_CLOUD_ADAPTER = createSavedPlanCloudAdapter<SavedPlanAction>();

async function loadSavedPlan(userId: string): Promise<SavedPlan | null> {
  const storedValue = await readUserDocument('todayPlan', userId);
  return storedValue === null ? null : parseSavedPlan(storedValue, Date.now());
}

async function saveSavedPlan(userId: string, plan: SavedPlan | null): Promise<void> {
  await writeUserDocument('todayPlan', userId, JSON.stringify(plan));
}

/**
 * The current plan, which stays the same until the user asks for another. It is kept on the
 * device and synced, so the phone and the TV show the same queue.
 */
export function useSavedPlan(userId: string): SavedPlanState {
  const { state, isLoaded, dispatch } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: savedPlanReducer,
    createInitialState: () => null,
    createRestoredAction: (plan): SavedPlanAction => ({ type: 'planLoaded', plan }),
    loadState: loadSavedPlan,
    saveState: saveSavedPlan,
    description: "today's plan",
    cloud: SAVED_PLAN_CLOUD_ADAPTER,
  });

  const savePlan = useCallback(
    (newPlan: NewPlan) =>
      dispatch({ type: 'planSaved', plan: { ...newPlan, createdAt: Date.now() } }),
    [dispatch],
  );

  return { savedPlan: state, isLoaded, savePlan };
}
