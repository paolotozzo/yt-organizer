import { useCallback, useEffect, useState } from 'react';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';
import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import { parseSavedPlan, type SavedPlan } from './savedPlanSerialization';

export type { SavedPlan } from './savedPlanSerialization';

/** A plan to save; when it was made is added on saving. */
export type NewPlan = Omit<SavedPlan, 'createdAt'>;

type SavedPlanState = {
  savedPlan: SavedPlan | null;
  /** False until the stored plan has been read, so no new plan replaces it too early. */
  isLoaded: boolean;
  savePlan: (plan: NewPlan) => void;
};

/** The current plan, kept on this device so it stays the same until the user asks for another. */
export function useSavedPlan(userId: string): SavedPlanState {
  const [savedPlan, setSavedPlan] = useState<SavedPlan | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;

    readUserDocument('todayPlan', userId)
      .then((storedValue) => {
        if (isMounted && storedValue !== null) {
          setSavedPlan(parseSavedPlan(storedValue, Date.now()));
        }
      })
      .catch((error) => console.warn("Could not read today's plan from the device", error))
      .finally(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const savePlan = useCallback(
    (newPlan: NewPlan) => {
      const plan: SavedPlan = { ...newPlan, createdAt: Date.now() };
      setSavedPlan(plan);
      writeUserDocument('todayPlan', userId, JSON.stringify(plan)).catch((error: unknown) =>
        reportSaveFailure("today's plan", error),
      );
    },
    [userId],
  );

  return { savedPlan, isLoaded, savePlan };
}
