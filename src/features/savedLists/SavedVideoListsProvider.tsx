import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { findEditableListIds } from '@/features/pro/proAccess';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { i18n } from '@/i18n/i18n';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import type { ChannelVideo } from '@/features/videos/channelVideo';
import { refreshStoredVideoDetails } from '@/features/videos/storedVideoDetailsRefresh';
import { useMissingVideoDetailsFetch } from '@/features/videos/useMissingVideoDetailsFetch';
import { generateLocalId } from '@/utils/generateLocalId';
import { useDailyMaintenance } from '@/utils/useDailyMaintenance';
import { useCloudSyncedReducer } from '@/utils/useCloudSyncedReducer';

import { savedVideoLibraryCloudAdapter } from './savedVideoLibraryCloud';
import { savedVideoLibraryReducer, type SavedVideoLibraryAction } from './savedVideoLibraryReducer';
import {
  deviceSavedVideoLibraryStore,
  type SavedVideoLibraryStore,
} from './savedVideoLibraryStore';
import {
  createEmptySavedVideoLibrary,
  validateListName,
  type ListNameValidation,
  type SavedVideoLibrary,
} from './savedVideoLists';
import { findSavedVideoIdsToRefresh } from './savedVideoRetention';

/** Creating or renaming returns the validation, so forms can show why a name was refused. */
export type ListNameResult = ListNameValidation & { listId?: string };

/** The channel a video is saved from, so the list can show it later. */
export type VideoChannel = Pick<SubscribedChannel, 'channelId' | 'title' | 'thumbnailUrl'>;

type SavedVideoListsContextValue = {
  library: SavedVideoLibrary;
  isLibraryLoaded: boolean;
  createList: (proposedName: string) => ListNameResult;
  renameList: (listId: string, proposedName: string) => ListNameResult;
  deleteList: (listId: string) => void;
  addVideoToList: (listId: string, video: ChannelVideo, channel: VideoChannel) => void;
  removeVideoFromList: (listId: string, videoId: string) => void;
  /** False for the lists that are read-only on Free; changes to them are ignored. */
  isListEditable: (listId: string) => boolean;
  /** False on Free at the list limit; one more list needs Pro. */
  canCreateList: boolean;
};

type SavedVideoListsProviderProps = PropsWithChildren<{
  userId: string;
  /** Where lists are kept; the device unless a test or a future backend passes another. */
  store?: SavedVideoLibraryStore;
}>;

const SavedVideoListsContext = createContext<SavedVideoListsContextValue | null>(null);

function restoreSavedVideoLibrary(library: SavedVideoLibrary): SavedVideoLibraryAction {
  return { type: 'libraryLoaded', library };
}

/**
 * The user's own video lists, kept on the device, synced with the account's other devices and
 * shared by every signed-in screen.
 */
export function SavedVideoListsProvider({
  userId,
  store = deviceSavedVideoLibraryStore,
  children,
}: SavedVideoListsProviderProps) {
  const {
    state: library,
    isLoaded,
    dispatch,
  } = useCloudSyncedReducer({
    storageKey: userId,
    reducer: savedVideoLibraryReducer,
    createInitialState: createEmptySavedVideoLibrary,
    createRestoredAction: restoreSavedVideoLibrary,
    loadState: store.load,
    saveState: store.save,
    description: 'saved lists',
    cloud: savedVideoLibraryCloudAdapter,
  });
  const { getAccessToken } = useAuth();
  const { access, config } = useProAccess();
  const editableListIds = useMemo(
    () =>
      findEditableListIds(
        library.lists.map((list) => list.id),
        config.freeListLimit,
        access.hasFullAccess,
      ),
    [access.hasFullAccess, config.freeListLimit, library.lists],
  );
  const canCreateList = access.hasFullAccess || library.lists.length < config.freeListLimit;
  // A list created a moment ago isn't in `library` yet; only known lists can be read-only.
  const isReadOnly = (listId: string) =>
    !editableListIds.has(listId) && library.lists.some((list) => list.id === listId);

  // YouTube's details of each saved video are fetched again before they turn 30 days old.
  useDailyMaintenance(
    () =>
      refreshStoredVideoDetails({
        videoIdsToRefresh: findSavedVideoIdsToRefresh(library, Date.now()),
        getAccessToken,
        applyRefresh: (currentDetailsByVideoId, requestedVideoIds) =>
          dispatch({
            type: 'videoDetailsRefreshed',
            currentDetailsByVideoId,
            requestedVideoIds,
            now: Date.now(),
          }),
        dropExpiredDetails: () => dispatch({ type: 'expiredDetailsDropped', now: Date.now() }),
        description: 'saved videos',
      }),
    isLoaded,
  );

  // Videos saved on another device arrive without details; this device fetches its own.
  const videoIdsAwaitingDetails = useMemo(
    () => library.lists.flatMap((list) => list.videosAwaitingDetails.map((video) => video.videoId)),
    [library],
  );
  useMissingVideoDetailsFetch({
    videoIds: videoIdsAwaitingDetails,
    isReady: isLoaded,
    getAccessToken,
    applyDetails: (currentDetailsByVideoId, requestedVideoIds) =>
      dispatch({
        type: 'videoDetailsRefreshed',
        currentDetailsByVideoId,
        requestedVideoIds,
        now: Date.now(),
      }),
    description: 'saved videos',
  });

  const createList = useCallback(
    (proposedName: string): ListNameResult => {
      if (!canCreateList) {
        return {
          isValid: false,
          problem: i18n.t('pro.listLimitReached', { count: config.freeListLimit }),
        };
      }

      const validation = validateListName(library, proposedName);

      if (!validation.isValid || !isLoaded) {
        return validation;
      }

      const listId = generateLocalId('list');
      dispatch({ type: 'listCreated', listId, listName: validation.listName });
      return { ...validation, listId };
    },
    [canCreateList, config.freeListLimit, dispatch, isLoaded, library],
  );

  const renameList = useCallback(
    (listId: string, proposedName: string): ListNameResult => {
      const validation = validateListName(library, proposedName, listId);

      if (validation.isValid && !isReadOnly(listId)) {
        dispatch({ type: 'listRenamed', listId, listName: validation.listName });
      }

      return validation;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dispatch, editableListIds, library],
  );

  // On Free, read-only lists can't change, so deleting one can't free up an editable slot.
  const contextValue = useMemo<SavedVideoListsContextValue>(
    () => ({
      library,
      isLibraryLoaded: isLoaded,
      createList,
      renameList,
      deleteList: (listId) => {
        if (!isReadOnly(listId)) {
          dispatch({ type: 'listDeleted', listId });
        }
      },
      addVideoToList: (listId, video, channel) => {
        if (isReadOnly(listId)) {
          return;
        }

        dispatch({
          type: 'videoAdded',
          listId,
          video: {
            ...withoutDescription(video),
            channelId: channel.channelId,
            channelTitle: channel.title,
            channelThumbnailUrl: channel.thumbnailUrl,
            savedAt: Date.now(),
            // Videos come from screens showing recently fetched data, so this is close enough.
            fetchedAt: Date.now(),
          },
        });
      },
      removeVideoFromList: (listId, videoId) => {
        if (!isReadOnly(listId)) {
          dispatch({ type: 'videoRemoved', listId, videoId });
        }
      },
      isListEditable: (listId) => !isReadOnly(listId),
      canCreateList,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canCreateList, createList, dispatch, editableListIds, isLoaded, library, renameList],
  );

  return (
    <SavedVideoListsContext.Provider value={contextValue}>
      {children}
    </SavedVideoListsContext.Provider>
  );
}

/**
 * Descriptions can run to thousands of characters and every list is stored as one value on
 * the device, so lists keep only what their cards and the player screen's header need.
 */
function withoutDescription(video: ChannelVideo): ChannelVideo {
  const listedVideo = { ...video };
  delete listedVideo.description;
  delete listedVideo.isDescriptionTruncated;
  return listedVideo;
}

export function useSavedVideoLists(): SavedVideoListsContextValue {
  const contextValue = useContext(SavedVideoListsContext);

  if (!contextValue) {
    throw new Error('useSavedVideoLists must be used inside a SavedVideoListsProvider.');
  }

  return contextValue;
}
