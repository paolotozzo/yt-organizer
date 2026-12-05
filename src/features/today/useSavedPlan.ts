import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { buildUserDataKey } from '@/features/userData/userDataKeys';

/** A plan as stored: which videos, picked for which budget, with or without Shorts. */
export type SavedPlan = {
  videoIds: string[];
  budgetMinutes: number;
  /** Optional because plans saved before Hide Shorts existed don't have it; they had Shorts. */
  excludesShorts?: boolean;
};

type SavedPlanState = {
  savedPlan: SavedPlan | null;
  /** False until the stored plan has been read, so no new plan replaces it too early. */
  isLoaded: boolean;
  savePlan: (plan: SavedPlan) => void;
};

function buildStorageKey(userId: string): string {
  return buildUserDataKey('todayPlan', userId);
}

/** The current plan, kept on this device so it stays the same until the user asks for another. */
export function useSavedPlan(userId: string): SavedPlanState {
  const [savedPlan, setSavedPlan] = useState<SavedPlan | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(buildStorageKey(userId))
      .then((storedValue) => {
        if (isMounted && storedValue !== null) {
          setSavedPlan(parseSavedPlan(storedValue));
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
    (plan: SavedPlan) => {
      setSavedPlan(plan);
      AsyncStorage.setItem(buildStorageKey(userId), JSON.stringify(plan)).catch((error) =>
        console.warn("Could not save today's plan on the device", error),
      );
    },
    [userId],
  );

  return { savedPlan, isLoaded, savePlan };
}

function parseSavedPlan(storedValue: string): SavedPlan | null {
  try {
    const value: unknown = JSON.parse(storedValue);

    if (typeof value !== 'object' || value === null) {
      return null;
    }

    const candidate = value as Record<string, unknown>;
    const isValid =
      typeof candidate.budgetMinutes === 'number' &&
      (candidate.excludesShorts === undefined || typeof candidate.excludesShorts === 'boolean') &&
      Array.isArray(candidate.videoIds) &&
      candidate.videoIds.every((videoId) => typeof videoId === 'string');

    return isValid ? (candidate as SavedPlan) : null;
  } catch {
    return null;
  }
}
