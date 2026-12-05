import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { InMemoryKeyValueStore } from './testing/inMemoryKeyValueStore';
import { readMigratingLegacyDocument, type KeyValueStore } from './userDataDocuments';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.requireActual<typeof import('./testing/inMemoryKeyValueStore')>(
    './testing/inMemoryKeyValueStore',
  ).InMemoryKeyValueStore,
}));

const KEY = 'folderLibrary:1234567890';
const LEGACY_DOCUMENT = '{"folders":[{"id":"folder-1","name":"Tech"}]}';
const CURRENT_DOCUMENT = '{"folders":[{"id":"folder-2","name":"Health"}]}';

let currentStore: InMemoryKeyValueStore;
let legacyStore: InMemoryKeyValueStore;

beforeEach(() => {
  InMemoryKeyValueStore.clearAll();
  currentStore = new InMemoryKeyValueStore('current.db');
  legacyStore = new InMemoryKeyValueStore('legacy.db');
});

describe('readMigratingLegacyDocument', () => {
  it('moves a document found only in the legacy store and removes the legacy copy', async () => {
    await legacyStore.setItem(KEY, LEGACY_DOCUMENT);

    const document = await readMigratingLegacyDocument(KEY, { currentStore, legacyStore });

    expect(document).toBe(LEGACY_DOCUMENT);
    expect(await currentStore.getItem(KEY)).toBe(LEGACY_DOCUMENT);
    expect(await legacyStore.getItem(KEY)).toBeNull();
  });

  it('reads the current store and drops a legacy copy left by an interrupted move', async () => {
    await currentStore.setItem(KEY, CURRENT_DOCUMENT);
    await legacyStore.setItem(KEY, LEGACY_DOCUMENT);

    const document = await readMigratingLegacyDocument(KEY, { currentStore, legacyStore });

    expect(document).toBe(CURRENT_DOCUMENT);
    expect(await currentStore.getItem(KEY)).toBe(CURRENT_DOCUMENT);
    expect(await legacyStore.getItem(KEY)).toBeNull();
  });

  it('returns null when neither store has the document', async () => {
    expect(await readMigratingLegacyDocument(KEY, { currentStore, legacyStore })).toBeNull();
  });

  it('keeps the legacy copy and still returns it when the current store refuses the write', async () => {
    await legacyStore.setItem(KEY, LEGACY_DOCUMENT);
    const failingStore: KeyValueStore = {
      ...bindStore(currentStore),
      setItem: async () => {
        throw new Error('database or disk is full');
      },
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const document = await readMigratingLegacyDocument(KEY, {
      currentStore: failingStore,
      legacyStore,
    });

    expect(document).toBe(LEGACY_DOCUMENT);
    expect(await legacyStore.getItem(KEY)).toBe(LEGACY_DOCUMENT);
  });

  it('keeps the legacy copy when the moved copy reads back differently', async () => {
    await legacyStore.setItem(KEY, LEGACY_DOCUMENT);
    const corruptingStore: KeyValueStore = {
      ...bindStore(currentStore),
      setItem: async (key) => currentStore.setItem(key, '{"folders":'),
    };

    const document = await readMigratingLegacyDocument(KEY, {
      currentStore: corruptingStore,
      legacyStore,
    });

    expect(document).toBe(LEGACY_DOCUMENT);
    expect(await legacyStore.getItem(KEY)).toBe(LEGACY_DOCUMENT);
  });

  it('moves a large document whole', async () => {
    const largeDocument = JSON.stringify({ progress: 'x'.repeat(3_000_000) });
    await legacyStore.setItem(KEY, largeDocument);

    expect(await readMigratingLegacyDocument(KEY, { currentStore, legacyStore })).toBe(
      largeDocument,
    );
    expect(await currentStore.getItem(KEY)).toBe(largeDocument);
  });
});

function bindStore(store: InMemoryKeyValueStore): KeyValueStore {
  return {
    getItem: (key) => store.getItem(key),
    setItem: (key, value) => store.setItem(key, value),
    removeItem: (key) => store.removeItem(key),
    multiRemove: (keys) => store.multiRemove(keys),
  };
}
