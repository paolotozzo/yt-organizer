import type { KeyValueStore } from '../userDataDocuments';

/**
 * A key-value store in memory for tests. Every instance with the same name shares its data,
 * like SQLiteStorage instances opening the same database file, so it can stand in for
 * `expo-sqlite/kv-store` in `jest.mock`.
 */
export class InMemoryKeyValueStore implements KeyValueStore {
  private static readonly valuesByDatabaseName = new Map<string, Map<string, string>>();

  private readonly values: Map<string, string>;

  constructor(databaseName = 'test.db') {
    const existingValues = InMemoryKeyValueStore.valuesByDatabaseName.get(databaseName);
    this.values = existingValues ?? new Map();
    InMemoryKeyValueStore.valuesByDatabaseName.set(databaseName, this.values);
  }

  /** Empties every database, for a clean start in `beforeEach`. */
  static clearAll(): void {
    InMemoryKeyValueStore.valuesByDatabaseName.forEach((values) => values.clear());
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }

  async multiRemove(keys: string[]): Promise<void> {
    keys.forEach((key) => this.values.delete(key));
  }

  async getAllKeys(): Promise<string[]> {
    return [...this.values.keys()];
  }
}
