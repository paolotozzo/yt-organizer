import { readUserDocument } from '@/features/userData/userDataDocuments';

import type { ChannelSortOrder } from './channelSorting';
import { CHANNEL_SORT_ORDERS } from './channelSorting';

/**
 * Where older versions kept the sort order, per Google account. It now lives in the account's
 * preferences (see accountPreferencesStorage.ts), which read it once.
 */
export async function loadSortOrder(userId: string): Promise<ChannelSortOrder | null> {
  const storedSortOrder = await readUserDocument('channelSortOrder', userId);
  const knownSortOrder = CHANNEL_SORT_ORDERS.find((option) => option.value === storedSortOrder);
  return knownSortOrder?.value ?? null;
}
