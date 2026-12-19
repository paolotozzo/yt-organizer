/**
 * A string key-value store in the browser's IndexedDB, for the web app. It stands in for the
 * phone's storage: AsyncStorage (see webAsyncStorage.ts) and the user data database (see
 * userDataDatabase.web.ts). IndexedDB is used rather than localStorage, whose 5 MB limit the
 * YouTube cache would outgrow, and it keeps reads off the main thread.
 */

const ENTRIES_OBJECT_STORE = 'entries';

export type KeyValuePair = [key: string, value: string | null];

export class IndexedDbKeyValueStore {
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly databaseName: string) {}

  async getItem(key: string): Promise<string | null> {
    const [[, value]] = await this.multiGet([key]);
    return value;
  }

  setItem(key: string, value: string): Promise<void> {
    return this.multiSet([[key, value]]);
  }

  removeItem(key: string): Promise<void> {
    return this.multiRemove([key]);
  }

  async multiGet(keys: readonly string[]): Promise<KeyValuePair[]> {
    const values = await this.runTransaction('readonly', (entries) =>
      keys.map((key) => entries.get(key)),
    );
    return keys.map((key, index) => [key, readStoredString(values[index])]);
  }

  async multiSet(pairs: readonly (readonly [string, string])[]): Promise<void> {
    await this.runTransaction('readwrite', (entries) =>
      pairs.map(([key, value]) => entries.put(value, key)),
    );
  }

  async multiRemove(keys: readonly string[]): Promise<void> {
    await this.runTransaction('readwrite', (entries) => keys.map((key) => entries.delete(key)));
  }

  async getAllKeys(): Promise<string[]> {
    const [keys] = await this.runTransaction('readonly', (entries) => [entries.getAllKeys()]);
    return (keys as IDBValidKey[]).filter((key): key is string => typeof key === 'string');
  }

  async clear(): Promise<void> {
    await this.runTransaction('readwrite', (entries) => [entries.clear()]);
  }

  /**
   * Runs the requests in one transaction and returns their results once it has completed, so a
   * write is only reported done when the browser has stored it.
   */
  private async runTransaction(
    mode: IDBTransactionMode,
    makeRequests: (entries: IDBObjectStore) => IDBRequest[],
  ): Promise<unknown[]> {
    const database = await this.openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(ENTRIES_OBJECT_STORE, mode);
      const requests = makeRequests(transaction.objectStore(ENTRIES_OBJECT_STORE));

      transaction.oncomplete = () => resolve(requests.map((request) => request.result));
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Storage write aborted'));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    this.databasePromise ??= openKeyValueDatabase(this.databaseName).then(
      (database) => {
        // Another tab upgrading the database closes this connection; the next call reopens it.
        database.onversionchange = () => {
          database.close();
          this.databasePromise = null;
        };
        return database;
      },
      (error: unknown) => {
        // A failed open (e.g. a private window that refuses storage) is tried again next time.
        this.databasePromise = null;
        throw error;
      },
    );
    return this.databasePromise;
  }
}

function openKeyValueDatabase(databaseName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);

    request.onupgradeneeded = () => {
      request.result.createObjectStore(ENTRIES_OBJECT_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Storage "${databaseName}" is blocked by another tab`));
  });
}

function readStoredString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
