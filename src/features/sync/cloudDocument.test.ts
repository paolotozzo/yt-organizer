import { describe, expect, it } from '@jest/globals';

import { DELETED_FIELD, diffCloudDocuments, readLiveEntries } from './cloudDocument';

describe('diffCloudDocuments', () => {
  it('is null when nothing changed', () => {
    const document = { topics: { a: { name: 'Tech', channels: { UC1: true } } } };

    expect(diffCloudDocuments(document, structuredClone(document))).toBeNull();
  });

  it('writes only the changed keys of nested maps', () => {
    const previous = { topics: { a: { name: 'Tech', channels: { UC1: true, UC2: true } } } };
    const next = { topics: { a: { name: 'Tech', channels: { UC1: true, UC3: true } } } };

    expect(diffCloudDocuments(previous, next)).toEqual({
      topics: { a: { channels: { UC2: DELETED_FIELD, UC3: true } } },
    });
  });

  it('writes arrays and new entries whole', () => {
    const previous = { topics: { a: { pinnedChannelIds: ['UC1', 'UC2'] } } };
    const next = {
      topics: { a: { pinnedChannelIds: ['UC2', 'UC1'] }, b: { name: 'Health', channels: {} } },
    };

    expect(diffCloudDocuments(previous, next)).toEqual({
      topics: { a: { pinnedChannelIds: ['UC2', 'UC1'] }, b: { name: 'Health', channels: {} } },
    });
  });

  it('leaves a tombstone at tombstoned paths instead of deleting', () => {
    const previous = { topics: { a: { name: 'Tech' } }, other: { x: 1 } };
    const next = { topics: {}, other: {} };

    expect(
      diffCloudDocuments(previous, next, {
        isTombstonedPath: (path) => path[0] === 'topics' && path.length === 2,
        now: 42,
      }),
    ).toEqual({ topics: { a: { deletedAt: 42 } }, other: { x: DELETED_FIELD } });
  });
});

describe('readLiveEntries', () => {
  it('skips tombstones and malformed entries', () => {
    expect(readLiveEntries({ a: { name: 'A' }, b: { deletedAt: 1, name: 'B' }, c: 3 })).toEqual([
      ['a', { name: 'A' }],
    ]);
  });
});
