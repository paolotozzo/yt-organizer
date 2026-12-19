import { IndexedDbKeyValueStore } from '@/features/storage/indexedDbKeyValueStore';

import type { UserDataDatabase } from './userDataDatabase';

/**
 * The web app keeps the user's own data in an IndexedDB database of its own, apart from the
 * YouTube cache, like the phone keeps it in its own SQLite database. (SQLite on the web would
 * need cross-origin isolation headers, which would stop the YouTube player from loading.)
 */
const userDataDatabase = new IndexedDbKeyValueStore('vidbento-user-data');

export function getUserDataDatabase(): UserDataDatabase {
  return userDataDatabase;
}
