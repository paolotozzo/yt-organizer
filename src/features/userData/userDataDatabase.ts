import { SQLiteStorage } from 'expo-sqlite/kv-store';

/** The few key-value operations the user data needs, met by AsyncStorage and SQLiteStorage. */
export type KeyValueStore = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  multiRemove: (keys: string[]) => Promise<void>;
};

/** The user data database: the key-value operations above, and the list of its keys. */
export type UserDataDatabase = KeyValueStore & {
  getAllKeys: () => Promise<readonly string[]>;
};

/**
 * The user's own data (topics, saved lists, watch progress, the sort order and today's plan)
 * lives in its own SQLite database, apart from the YouTube cache in AsyncStorage. On Android,
 * AsyncStorage has a size limit shared by every key, so a large cache used to make saving the
 * user's data fail; this database has no such limit and no 2 MB cap on reading one value.
 */
const USER_DATA_DATABASE_NAME = 'userData.db';

let userDataDatabase: SQLiteStorage | null = null;

/** Opened on first use, so importing a store's module never touches the disk. */
export function getUserDataDatabase(): UserDataDatabase {
  userDataDatabase ??= new SQLiteStorage(USER_DATA_DATABASE_NAME);
  return userDataDatabase;
}
