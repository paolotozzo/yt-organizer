import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import type { ChannelSortOrder } from './channelSorting';
import { CHANNEL_SORT_ORDERS } from './channelSorting';

/** Stored per Google account, like the folder library. */
export async function loadSortOrder(userId: string): Promise<ChannelSortOrder | null> {
  const storedSortOrder = await readUserDocument('channelSortOrder', userId);
  const knownSortOrder = CHANNEL_SORT_ORDERS.find((option) => option.value === storedSortOrder);
  return knownSortOrder?.value ?? null;
}

export async function saveSortOrder(userId: string, sortOrder: ChannelSortOrder): Promise<void> {
  await writeUserDocument('channelSortOrder', userId, sortOrder);
}
