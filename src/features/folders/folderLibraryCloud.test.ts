import { describe, expect, it } from '@jest/globals';

import type { FolderLibrary } from './folderLibrary';
import { folderLibraryCloudAdapter, folderLibraryToDocument } from './folderLibraryCloud';

const adapter = folderLibraryCloudAdapter;

function buildLibrary(): FolderLibrary {
  return {
    folders: [
      { id: 'topic-b', name: 'Health', isPinned: true, pinnedChannelIds: ['UC2'] },
      { id: 'topic-a', name: 'Tech', isPinned: false, pinnedChannelIds: [] },
    ],
    folderIdsByChannelId: { UC1: ['topic-a'], UC2: ['topic-b', 'topic-a'] },
  };
}

describe('folderLibraryCloudAdapter', () => {
  it('gives back the same library from its document', () => {
    const library = buildLibrary();

    expect(adapter.fromDocument(adapter.toDocument(library), library)).toEqual(library);
  });

  it('keeps pinned topics first and breaks order ties by id', () => {
    const document = adapter.readDocument({
      topics: {
        z: { name: 'Z', isPinned: false, order: 0, pinnedChannelIds: [], channels: {} },
        y: { name: 'Y', isPinned: false, order: 0, pinnedChannelIds: [], channels: {} },
        p: { name: 'P', isPinned: true, order: 5, pinnedChannelIds: [], channels: {} },
        gone: { name: 'Gone', deletedAt: 1 },
      },
    });

    const library = adapter.fromDocument(document, buildLibrary());

    expect(library.folders.map((folder) => folder.id)).toEqual(['p', 'y', 'z']);
  });

  it('merges topics with the same name on a first sync, keeping both sides channels', () => {
    const local = folderLibraryToDocument({
      folders: [
        { id: 'local-tech', name: 'tech ', isPinned: false, pinnedChannelIds: [] },
        { id: 'local-food', name: 'Food', isPinned: false, pinnedChannelIds: [] },
      ],
      folderIdsByChannelId: { UC9: ['local-tech'], UC8: ['local-food'] },
    });
    const cloud = folderLibraryToDocument(buildLibrary());

    const merged = adapter.fromDocument(adapter.mergeForFirstSync(local, cloud), buildLibrary());

    expect(merged.folders.map((folder) => folder.id)).toEqual(['topic-b', 'topic-a', 'local-food']);
    expect(merged.folderIdsByChannelId).toEqual({
      UC1: ['topic-a'],
      UC2: ['topic-b', 'topic-a'],
      UC8: ['local-food'],
      UC9: ['topic-a'],
    });
  });

  it('flags a subscriptions refresh that forgets many channels at once', () => {
    const channelIds = Array.from({ length: 20 }, (_, index) => `UC${index}`);
    const previous: FolderLibrary = {
      folders: [{ id: 'a', name: 'A', isPinned: false, pinnedChannelIds: [] }],
      folderIdsByChannelId: Object.fromEntries(channelIds.map((channelId) => [channelId, ['a']])),
    };
    const keepFirst = (count: number): FolderLibrary => ({
      ...previous,
      folderIdsByChannelId: Object.fromEntries(
        channelIds.slice(0, count).map((channelId) => [channelId, ['a']]),
      ),
    });
    const refresh = {
      type: 'subscriptionsRefreshed',
      subscribedChannelIds: new Set<string>(),
    } as const;

    expect(adapter.isSuspiciousChange?.(refresh, previous, keepFirst(10))).toBe(true);
    expect(adapter.isSuspiciousChange?.(refresh, previous, keepFirst(17))).toBe(false);
    expect(
      adapter.isSuspiciousChange?.(
        { type: 'folderDeleted', folderId: 'a' },
        previous,
        keepFirst(0),
      ),
    ).toBe(false);
  });
});
