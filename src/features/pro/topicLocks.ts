import type { FolderLibrary, TopicFolder } from '@/features/folders/folderLibrary';

/**
 * The library as the screens see it on Free: only the active topics, with their channels. The
 * locked topics stay in the stored library, untouched, and come back as they were with Pro.
 */
export function keepActiveFolders(
  library: FolderLibrary,
  activeFolderIds: ReadonlySet<string>,
): FolderLibrary {
  if (library.folders.every((folder) => activeFolderIds.has(folder.id))) {
    return library;
  }

  const folderIdsByChannelId: Record<string, string[]> = {};

  for (const [channelId, folderIds] of Object.entries(library.folderIdsByChannelId)) {
    const activeIds = folderIds.filter((folderId) => activeFolderIds.has(folderId));

    if (activeIds.length > 0) {
      folderIdsByChannelId[channelId] = activeIds;
    }
  }

  return {
    folders: library.folders.filter((folder) => activeFolderIds.has(folder.id)),
    folderIdsByChannelId,
  };
}

export function findLockedFolders(
  library: FolderLibrary,
  lockedFolderIds: ReadonlySet<string>,
): TopicFolder[] {
  return library.folders.filter((folder) => lockedFolderIds.has(folder.id));
}

/**
 * Turns a move within the visible (active) topics into the same move in the stored library,
 * where locked topics sit in between. Returns null when either index is out of range.
 */
export function toStoredMove(
  library: FolderLibrary,
  visibleLibrary: FolderLibrary,
  fromIndex: number,
  toIndex: number,
): { fromIndex: number; toIndex: number } | null {
  const movingFolder = visibleLibrary.folders[fromIndex];
  const targetFolder = visibleLibrary.folders[toIndex];

  if (!movingFolder || !targetFolder) {
    return null;
  }

  return {
    fromIndex: library.folders.findIndex((folder) => folder.id === movingFolder.id),
    toIndex: library.folders.findIndex((folder) => folder.id === targetFolder.id),
  };
}
