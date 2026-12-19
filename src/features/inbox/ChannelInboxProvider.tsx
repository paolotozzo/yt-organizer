import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type PropsWithChildren,
} from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import {
  validateFolderName,
  type FolderLibrary,
  type FolderMembershipChange,
  type FolderNameValidation,
  type TopicFolder,
} from '@/features/folders/folderLibrary';
import { recordTopicChannelsChecked } from '@/features/folders/topicChannelRetention';
import { usePersistedFolderLibrary } from '@/features/folders/usePersistedFolderLibrary';
import { findNextTopicChangeAt, resolveTopicAccess } from '@/features/pro/proAccess';
import { useProAccess } from '@/features/pro/ProAccessProvider';
import { findLockedFolders, keepActiveFolders, toStoredMove } from '@/features/pro/topicLocks';
import { i18n } from '@/i18n/i18n';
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
import { useCurrentTime } from '@/utils/useCurrentTime';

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
  /** The topics the screens show and change; on Free, only the active ones. */
  library: FolderLibrary;
  /** On Free past the topic limit: the saved topics that are locked until Pro. */
  lockedFolders: TopicFolder[];
  /** False on Free at the topic limit; creating one more needs Pro. */
  canCreateFolder: boolean;
  /** On Free, when the active topics may next change; null when they may now. */
  nextActiveTopicChangeAt: number | null;
  /** On Free, makes these the active topics; rejects when they changed too recently. */
  chooseActiveFolders: (folderIds: string[]) => Promise<void>;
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
  const { library: storedLibrary, isLibraryLoaded, dispatch } = usePersistedFolderLibrary(userId);
  const { library, lockedFolders, canCreateFolder, nextActiveTopicChangeAt, chooseActiveFolders } =
    useTopicLocks(storedLibrary, isLibraryLoaded);
  const { config } = useProAccess();
  const isUnlocked = useMemo(() => {
    const lockedFolderIds = new Set(lockedFolders.map((folder) => folder.id));
    return (folderId: string) => !lockedFolderIds.has(folderId);
  }, [lockedFolders]);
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
      if (!canCreateFolder) {
        return { isValid: false, problem: i18n.t('pro.topicLimitReached', { count: config.freeTopicLimit }) };
      }

      const validation = validateFolderName(storedLibrary, proposedName);

      if (!validation.isValid) {
        return validation;
      }

      const folderId = generateLocalId('folder');
      dispatch({ type: 'folderCreated', folderId, folderName: validation.folderName });
      return { ...validation, folderId };
    },
    [canCreateFolder, config.freeTopicLimit, dispatch, storedLibrary],
  );

  const renameFolder = useCallback(
    (folderId: string, proposedName: string): FolderNameResult => {
      const validation = validateFolderName(storedLibrary, proposedName, folderId);

      if (validation.isValid && isUnlocked(folderId)) {
        dispatch({ type: 'folderRenamed', folderId, folderName: validation.folderName });
      }

      return { ...validation, folderId };
    },
    [dispatch, isUnlocked, storedLibrary],
  );

  // Locked topics can't change; moves among the visible topics map to the stored order.
  const folderActions = useMemo(
    () => ({
      deleteFolder: (folderId: string) => {
        if (isUnlocked(folderId)) {
          dispatch({ type: 'folderDeleted', folderId });
        }
      },
      setFolderPinned: (folderId: string, isPinned: boolean) => {
        if (isUnlocked(folderId)) {
          dispatch({ type: 'folderPinToggled', folderId, isPinned });
        }
      },
      moveFolder: (fromIndex: number, toIndex: number) => {
        const storedMove = toStoredMove(storedLibrary, library, fromIndex, toIndex);

        if (storedMove) {
          dispatch({ type: 'folderMoved', ...storedMove });
        }
      },
      removeChannelsFromFolder: (channelIds: string[], folderId: string) => {
        if (isUnlocked(folderId)) {
          dispatch({ type: 'channelsRemovedFromFolder', channelIds, folderId });
        }
      },
      changeFolderMemberships: (
        channelIds: string[],
        changeByFolderId: Record<string, FolderMembershipChange>,
      ) =>
        dispatch({
          type: 'folderMembershipsChanged',
          channelIds,
          changeByFolderId: Object.fromEntries(
            Object.entries(changeByFolderId).filter(([folderId]) => isUnlocked(folderId)),
          ),
        }),
      setChannelPinned: (folderId: string, channelId: string, isPinned: boolean) => {
        if (isUnlocked(folderId)) {
          dispatch({ type: 'channelPinToggled', folderId, channelId, isPinned });
        }
      },
    }),
    [dispatch, isUnlocked, library, storedLibrary],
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
      lockedFolders,
      canCreateFolder,
      nextActiveTopicChangeAt,
      chooseActiveFolders,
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
      lockedFolders,
      canCreateFolder,
      nextActiveTopicChangeAt,
      chooseActiveFolders,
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
 * The Free plan's topic limit: which stored topics stay active, the library the screens see,
 * and the account's choice of active topics. With full access, nothing is locked.
 */
function useTopicLocks(storedLibrary: FolderLibrary, isLibraryLoaded: boolean) {
  const { access, config, activeTopicChoice, saveActiveTopicChoice } = useProAccess();
  const now = useCurrentTime();
  const folderIdsInOrder = useMemo(
    () => storedLibrary.folders.map((folder) => folder.id),
    [storedLibrary.folders],
  );
  const topicAccess = useMemo(
    () =>
      resolveTopicAccess(
        folderIdsInOrder,
        activeTopicChoice,
        config.freeTopicLimit,
        access.hasFullAccess,
      ),
    [access.hasFullAccess, activeTopicChoice, config.freeTopicLimit, folderIdsInOrder],
  );
  const library = useMemo(
    () => keepActiveFolders(storedLibrary, topicAccess.activeFolderIds),
    [storedLibrary, topicAccess.activeFolderIds],
  );
  const lockedFolders = useMemo(
    () => findLockedFolders(storedLibrary, topicAccess.lockedFolderIds),
    [storedLibrary, topicAccess.lockedFolderIds],
  );
  const { needsFirstPick, activeFolderIds } = topicAccess;
  const shouldSaveFirstPick = needsFirstPick && access.isConfirmed && isLibraryLoaded;

  // The app's own first pick goes to the account, so every device keeps the same topics and
  // reordering can't rotate them. The person may replace it once, at any time.
  useEffect(() => {
    if (shouldSaveFirstPick) {
      saveActiveTopicChoice([...activeFolderIds], false).catch((error: unknown) =>
        console.warn('Could not save the active topics', error),
      );
    }
  }, [activeFolderIds, saveActiveTopicChoice, shouldSaveFirstPick]);

  const chooseActiveFolders = useCallback(
    (folderIds: string[]) => saveActiveTopicChoice(folderIds, true),
    [saveActiveTopicChoice],
  );

  return {
    library,
    lockedFolders,
    canCreateFolder:
      access.hasFullAccess || storedLibrary.folders.length < config.freeTopicLimit,
    nextActiveTopicChangeAt: access.hasFullAccess
      ? null
      : findNextTopicChangeAt(activeTopicChoice, config.activeTopicSwapDays, now),
    chooseActiveFolders,
  };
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
