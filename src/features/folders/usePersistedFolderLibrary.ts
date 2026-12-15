import type { Dispatch } from 'react';

import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';

import { createEmptyFolderLibrary, type FolderLibrary } from './folderLibrary';
import { folderLibraryCloudAdapter } from './folderLibraryCloud';
import { folderLibraryReducer, type FolderLibraryAction } from './folderLibraryReducer';
import { loadFolderLibrary, saveFolderLibrary } from './folderLibraryStorage';

type UsePersistedFolderLibraryResult = {
  library: FolderLibrary;
  isLibraryLoaded: boolean;
  dispatch: Dispatch<FolderLibraryAction>;
};

function restoreFolderLibrary(library: FolderLibrary): FolderLibraryAction {
  return { type: 'libraryLoaded', library };
}

/**
 * The user's folder library, loaded from the device on mount and saved back after every
 * change, and synced with the account's other devices. Callers must wait for `isLibraryLoaded`
 * before dispatching changes.
 */
export function usePersistedFolderLibrary(userId: string): UsePersistedFolderLibraryResult {
  const { state, isLoaded, dispatch } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: folderLibraryReducer,
    createInitialState: createEmptyFolderLibrary,
    createRestoredAction: restoreFolderLibrary,
    loadState: loadFolderLibrary,
    saveState: saveFolderLibrary,
    description: 'topics',
    cloud: folderLibraryCloudAdapter,
  });

  return { library: state, isLibraryLoaded: isLoaded, dispatch };
}
