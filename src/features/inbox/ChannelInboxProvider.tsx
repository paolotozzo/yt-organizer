import { createContext, useCallback, useContext, useEffect, useMemo, type PropsWithChildren } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import {
  validateFolderName,
  type FolderLibrary,
  type FolderMembershipChange,
  type FolderNameValidation,
} from '@/features/folders/folderLibrary';
import { recordTopicChannelsChecked } from '@/features/folders/topicChannelRetention';
import { usePersistedFolderLibrary } from '@/features/folders/usePersistedFolderLibrary';
import type { ChannelSortOrder } from '@/features/sorting/channelSorting';
import { useChannelSorting, type SortProgress } from '@/features/sorting/useChannelSorting';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import {
  useSubscribedChannels,
  type SubscribedChannelsState,
} from '@/features/subscriptions/useSubscribedChannels';
import { isSubscribedChannelList } from '@/features/subscriptions/subscribedChannel';
import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import { useVideoLengthStore } from '@/features/videos/VideoLengthsProvider';
import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';
import { clearCachedYoutubeData, readCachedEntry } from '@/features/youtube/youtubeDataCache';
import type { YoutubeResourceProblem } from '@/features/youtube/youtubeResource';
import { useYoutubeResourceStore } from '@/features/youtube/YoutubeResourcesProvider';
import { generateLocalId } from '@/utils/generateLocalId';

import { useTopicFeedPreload } from './useTopicFeedPreload';
import { useUnusedChannelFeedCleanup } from './useUnusedChannelFeedCleanup';

/** Creating or renaming returns the validation, so dialogs can show why a name was refused. */
type FolderNameResult = FolderNameValidation & { folderId?: string };

type ChannelInboxContextValue = {
  subscriptionsState: SubscribedChannelsState;
  /** In the order the user picked. Empty until the subscriptions have loaded. */
  subscribedChannels: SubscribedChannel[];
  sortOrder: ChannelSortOrder;
  setSortOrder: (sortOrder: ChannelSortOrder) => void;
  sortProgress: SortProgress;
  sortErrorMessage: string | null;
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
  isRefreshing: boolean;
  /** Why the subscriptions shown may be out of date, if their last check failed. */
  subscriptionsProblem: YoutubeResourceProblem | null;
  /** Pull to refresh: asks YouTube again instead of using cached data. */
  refreshSubscriptions: () => Promise<void>;
  /** Deletes all cached YouTube data (never the folders) and reloads it. */
  clearCachedDataAndReload: () => Promise<void>;
  isLibraryLoaded: boolean;
  library: FolderLibrary;
  createFolder: (proposedName: string) => FolderNameResult;
  renameFolder: (folderId: string, proposedName: string) => FolderNameResult;
  deleteFolder: (folderId: string) => void;
  setFolderPinned: (folderId: string, isPinned: boolean) => void;
  moveFolder: (fromIndex: number, toIndex: number) => void;
  /** Takes the channels out of this one folder; they stay in their other folders. */
  removeChannelsFromFolder: (channelIds: string[], folderId: string) => void;
  /** Applies what the topics sheet's Done collected, for the same channels at once. */
  changeFolderMemberships: (
    channelIds: string[],
    changeByFolderId: Record<string, FolderMembershipChange>,
  ) => void;
  setChannelPinned: (folderId: string, channelId: string, isPinned: boolean) => void;
};

type ChannelInboxProviderProps = PropsWithChildren<{
  /** The signed-in Google user, whose folders are loaded and saved. */
  userId: string;
}>;

const ChannelInboxContext = createContext<ChannelInboxContextValue | null>(null);

const NO_CHANNELS: SubscribedChannel[] = [];

/**
 * The "organized inbox": the user's YouTube subscriptions plus the topic folders they sort
 * them into. Mounted only for signed-in users; remounting with another `userId` loads
 * that user's folders.
 */
export function ChannelInboxProvider({ userId, children }: ChannelInboxProviderProps) {
  const { getAccessToken } = useAuth();
  const subscriptions = useSubscribedChannels(getAccessToken);
  const { library, isLibraryLoaded, dispatch } = usePersistedFolderLibrary(userId);
  const channelsInApiOrder =
    subscriptions.state.status === 'loaded' ? subscriptions.state.channels : NO_CHANNELS;
  const sorting = useChannelSorting(userId, getAccessToken, channelsInApiOrder);
  const { refresh: refreshChannelList } = subscriptions;
  const { refreshSortData } = sorting;
  const channelFeedStore = useChannelFeedStore();
  const youtubeResourceStore = useYoutubeResourceStore();
  const videoLengthStore = useVideoLengthStore();

  const refreshSubscriptions = useCallback(async () => {
    refreshSortData();
    await refreshChannelList();
  }, [refreshChannelList, refreshSortData]);

  const clearCachedDataAndReload = useCallback(async () => {
    await clearCachedYoutubeData(userId);
    channelFeedStore.reload();
    videoLengthStore.reload();
    await youtubeResourceStore.reload();
  }, [channelFeedStore, userId, videoLengthStore, youtubeResourceStore]);

  useUnusedChannelFeedCleanup(userId, library, isLibraryLoaded);
  useTopicFeedPreload(library, isLibraryLoaded, channelsInApiOrder);

  useEffect(() => {
    if (isLibraryLoaded && subscriptions.state.status === 'loaded') {
      const subscribedChannelIds = new Set(
        subscriptions.state.channels.map((channel) => channel.channelId),
      );
      dispatch({ type: 'subscriptionsRefreshed', subscribedChannelIds });
      recordTopicChannelsCheckedAgainstCachedList(userId);
    }
  }, [dispatch, isLibraryLoaded, subscriptions.state, userId]);

  const createFolder = useCallback(
    (proposedName: string): FolderNameResult => {
      const validation = validateFolderName(library, proposedName);

      if (!validation.isValid) {
        return validation;
      }

      const folderId = generateLocalId('folder');
      dispatch({ type: 'folderCreated', folderId, folderName: validation.folderName });
      return { ...validation, folderId };
    },
    [dispatch, library],
  );

  const renameFolder = useCallback(
    (folderId: string, proposedName: string): FolderNameResult => {
      const validation = validateFolderName(library, proposedName, folderId);

      if (validation.isValid) {
        dispatch({ type: 'folderRenamed', folderId, folderName: validation.folderName });
      }

      return { ...validation, folderId };
    },
    [dispatch, library],
  );

  const folderActions = useMemo(
    () => ({
      deleteFolder: (folderId: string) => dispatch({ type: 'folderDeleted', folderId }),
      setFolderPinned: (folderId: string, isPinned: boolean) =>
        dispatch({ type: 'folderPinToggled', folderId, isPinned }),
      moveFolder: (fromIndex: number, toIndex: number) =>
        dispatch({ type: 'folderMoved', fromIndex, toIndex }),
      removeChannelsFromFolder: (channelIds: string[], folderId: string) =>
        dispatch({ type: 'channelsRemovedFromFolder', channelIds, folderId }),
      changeFolderMemberships: (
        channelIds: string[],
        changeByFolderId: Record<string, FolderMembershipChange>,
      ) => dispatch({ type: 'folderMembershipsChanged', channelIds, changeByFolderId }),
      setChannelPinned: (folderId: string, channelId: string, isPinned: boolean) =>
        dispatch({ type: 'channelPinToggled', folderId, channelId, isPinned }),
    }),
    [dispatch],
  );

  const contextValue = useMemo<ChannelInboxContextValue>(
    () => ({
      subscriptionsState: subscriptions.state,
      subscribedChannels: sorting.sortedChannels,
      sortOrder: sorting.sortOrder,
      setSortOrder: sorting.setSortOrder,
      sortProgress: sorting.progress,
      sortErrorMessage: sorting.errorMessage,
      latestUploadAtByChannelId: sorting.latestUploadAtByChannelId,
      isRefreshing: subscriptions.isRefreshing,
      subscriptionsProblem: subscriptions.problem,
      refreshSubscriptions,
      clearCachedDataAndReload,
      isLibraryLoaded,
      library,
      createFolder,
      renameFolder,
      ...folderActions,
    }),
    [
      subscriptions.state,
      subscriptions.isRefreshing,
      subscriptions.problem,
      refreshSubscriptions,
      clearCachedDataAndReload,
      sorting,
      isLibraryLoaded,
      library,
      createFolder,
      renameFolder,
      folderActions,
    ],
  );

  return (
    <ChannelInboxContext.Provider value={contextValue}>{children}</ChannelInboxContext.Provider>
  );
}

/**
 * The loaded list was cached when it arrived from YouTube (the cache is written before the list
 * is shown), so the cached entry's date says how recent the check of the topic channels is.
 */
async function recordTopicChannelsCheckedAgainstCachedList(userId: string): Promise<void> {
  const cachedList = await readCachedEntry(
    userId,
    youtubeCacheEntryNames.subscriptions,
    isSubscribedChannelList,
  );

  if (cachedList) {
    await recordTopicChannelsChecked(userId, cachedList.storedAt);
  }
}

export function useChannelInbox(): ChannelInboxContextValue {
  const contextValue = useContext(ChannelInboxContext);

  if (!contextValue) {
    throw new Error('useChannelInbox must be used inside a ChannelInboxProvider.');
  }

  return contextValue;
}
