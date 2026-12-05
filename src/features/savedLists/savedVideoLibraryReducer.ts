import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';

import {
  addVideoToList,
  createList,
  deleteList,
  removeVideoFromList,
  renameList,
  type SavedVideo,
  type SavedVideoLibrary,
} from './savedVideoLists';
import { applyRefreshedSavedVideos, expireSavedVideoDetails } from './savedVideoRetention';

export type SavedVideoLibraryAction =
  | { type: 'libraryLoaded'; library: SavedVideoLibrary }
  | { type: 'listCreated'; listId: string; listName: string }
  | { type: 'listRenamed'; listId: string; listName: string }
  | { type: 'listDeleted'; listId: string }
  | { type: 'videoAdded'; listId: string; video: SavedVideo }
  | { type: 'videoRemoved'; listId: string; videoId: string }
  | {
      type: 'videoDetailsRefreshed';
      currentDetailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>;
      requestedVideoIds: string[];
      now: number;
    }
  | { type: 'expiredDetailsDropped'; now: number };

export function savedVideoLibraryReducer(
  library: SavedVideoLibrary,
  action: SavedVideoLibraryAction,
): SavedVideoLibrary {
  switch (action.type) {
    case 'libraryLoaded':
      return action.library;
    case 'listCreated':
      return createList(library, { id: action.listId, name: action.listName });
    case 'listRenamed':
      return renameList(library, action.listId, action.listName);
    case 'listDeleted':
      return deleteList(library, action.listId);
    case 'videoAdded':
      return addVideoToList(library, action.listId, action.video);
    case 'videoRemoved':
      return removeVideoFromList(library, action.listId, action.videoId);
    case 'videoDetailsRefreshed':
      return applyRefreshedSavedVideos(
        library,
        action.currentDetailsByVideoId,
        action.requestedVideoIds,
        action.now,
      );
    case 'expiredDetailsDropped':
      return expireSavedVideoDetails(library, action.now);
  }
}
