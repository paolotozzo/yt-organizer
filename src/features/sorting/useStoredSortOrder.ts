import { useCallback, useEffect, useState } from 'react';

import { reportSaveFailure } from '@/features/userData/saveFailureNotice';

import type { ChannelSortOrder } from './channelSorting';
import { loadSortOrder, saveSortOrder } from './sortingStorage';

const DEFAULT_SORT_ORDER: ChannelSortOrder = 'relevance';

type StoredSortOrder = {
  /** The default one until the saved choice has been read. */
  sortOrder: ChannelSortOrder;
  /** False until then, so nothing is loaded for an order the person didn't choose. */
  isRestored: boolean;
  setSortOrder: (sortOrder: ChannelSortOrder) => void;
};

/** The sort order the user picked, remembered on the device. */
export function useStoredSortOrder(userId: string): StoredSortOrder {
  const [sortOrder, setSortOrderState] = useState<ChannelSortOrder | null>(null);

  useEffect(() => {
    let isCurrent = true;

    loadSortOrder(userId)
      .catch(() => null)
      .then((storedSortOrder) => {
        if (isCurrent) {
          // A choice made while the saved one was being read wins.
          setSortOrderState((current) => current ?? storedSortOrder ?? DEFAULT_SORT_ORDER);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [userId]);

  const setSortOrder = useCallback(
    (nextSortOrder: ChannelSortOrder) => {
      setSortOrderState(nextSortOrder);
      saveSortOrder(userId, nextSortOrder).catch((error: unknown) =>
        reportSaveFailure('sort order', error),
      );
    },
    [userId],
  );

  return {
    sortOrder: sortOrder ?? DEFAULT_SORT_ORDER,
    isRestored: sortOrder !== null,
    setSortOrder,
  };
}
