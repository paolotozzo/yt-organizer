import AsyncStorage from '@react-native-async-storage/async-storage';
import { SQLiteStorage } from 'expo-sqlite/kv-store';

import { buildUserDataKey, type UserDataStore } from './userDataKeys';

/** The few key-value operations the user data needs, met by AsyncStorage and SQLiteStorage. */
export type KeyValueStore = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  multiRemove: (keys: string[]) => Promise<void>;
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
function getUserDataDatabase(): SQLiteStorage {
  userDataDatabase ??= new SQLiteStorage(USER_DATA_DATABASE_NAME);
  return userDataDatabase;
}

type DocumentStores = {
  /** Where the data lives now. */
  currentStore: KeyValueStore;
  /** Where older versions of the app kept it, read once to move it over. */
  legacyStore: KeyValueStore;
};

function getDeviceDocumentStores(): DocumentStores {
  return { currentStore: getUserDataDatabase(), legacyStore: AsyncStorage };
}

/**
 * Reads one stored document, such as a serialized folder library, or null when there is none.
 * A document still in AsyncStorage, where older versions kept it, is moved to the user data
 * database first.
 */
export async function readUserDocument(
  store: UserDataStore,
  userId: string,
  stores: DocumentStores = getDeviceDocumentStores(),
): Promise<string | null> {
  return readMigratingLegacyDocument(buildUserDataKey(store, userId), stores);
}

export async function writeUserDocument(
  store: UserDataStore,
  userId: string,
  serializedDocument: string,
  stores: DocumentStores = getDeviceDocumentStores(),
): Promise<void> {
  await stores.currentStore.setItem(buildUserDataKey(store, userId), serializedDocument);
}

/**
 * Every key of the user data database plus the AsyncStorage keys, where older versions kept the
 * same documents, e.g. to find which accounts have stored data.
 */
export async function listStoredDocumentKeys(): Promise<string[]> {
  const [databaseKeys, legacyKeys] = await Promise.all([
    getUserDataDatabase().getAllKeys(),
    AsyncStorage.getAllKeys(),
  ]);
  return [...new Set([...databaseKeys, ...legacyKeys])];
}

/** Erases the given keys from the user data database. */
export async function removeUserDocuments(
  keys: string[],
  currentStore: KeyValueStore = getUserDataDatabase(),
): Promise<void> {
  await currentStore.multiRemove(keys);
}

/**
 * Returns the document under `key`, moving it from the legacy store when only that store has
 * it. The legacy copy is removed only after the copy in the current store reads back the same,
 * so an interrupted or failed move never loses data: the next read simply tries again.
 */
export async function readMigratingLegacyDocument(
  key: string,
  { currentStore, legacyStore }: DocumentStores,
): Promise<string | null> {
  const currentDocument = await currentStore.getItem(key);

  if (currentDocument !== null) {
    // A move interrupted after copying leaves the legacy copy behind; it is outdated now.
    await removeLegacyCopy(legacyStore, key);
    return currentDocument;
  }

  const legacyDocument = await legacyStore.getItem(key);

  if (legacyDocument === null) {
    return null;
  }

  try {
    await currentStore.setItem(key, legacyDocument);

    if ((await currentStore.getItem(key)) === legacyDocument) {
      await removeLegacyCopy(legacyStore, key);
    }
  } catch (error) {
    // The legacy copy stays, so the data still shows and the move is tried again next time.
    console.warn(`Could not move "${key}" to the user data database`, error);
  }

  return legacyDocument;
}

async function removeLegacyCopy(legacyStore: KeyValueStore, key: string): Promise<void> {
  try {
    await legacyStore.removeItem(key);
  } catch (error) {
    console.warn(`Could not remove the old copy of "${key}"`, error);
  }
}
