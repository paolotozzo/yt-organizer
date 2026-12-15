import { useAccountPreference } from '@/features/preferences/AccountPreferencesProvider';

import type { ChannelSortOrder } from './channelSorting';

type StoredSortOrder = {
  /** The default one until the saved choice has been read. */
  sortOrder: ChannelSortOrder;
  /** False until then, so nothing is loaded for an order the person didn't choose. */
  isRestored: boolean;
  setSortOrder: (sortOrder: ChannelSortOrder) => void;
};

/** The sort order the user picked, which follows the account to every device. */
export function useStoredSortOrder(): StoredSortOrder {
  const { value, isLoaded, setValue } = useAccountPreference('channelSortOrder');
  return { sortOrder: value, isRestored: isLoaded, setSortOrder: setValue };
}
