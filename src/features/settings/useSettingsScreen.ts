import { useCallback, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useHideShortsSetting } from '@/features/shorts/HideShortsProvider';
import { useUserDataDeletion } from '@/features/userData/UserDataDeletionProvider';

import { confirmClearCache, confirmDeleteData, confirmDisconnect } from './accountActions';
import { getAppVersion } from './appVersion';

/** What the Settings screen shows and does, shared by the phone and TV layouts. */
export function useSettingsScreen() {
  const { session, signOut, disconnect } = useAuth();
  const { clearCachedDataAndReload, isRefreshing } = useChannelInbox();
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();
  const { deleteAllUserData } = useUserDataDeletion();
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const disconnectWhileShowingProgress = useCallback(async () => {
    setIsDisconnecting(true);

    try {
      await disconnect();
    } finally {
      // On success the screen is already gone; this matters when Google couldn't be reached.
      setIsDisconnecting(false);
    }
  }, [disconnect]);

  return {
    user: session?.user ?? null,
    appVersion: getAppVersion(),
    isHidingShorts,
    setIsHidingShorts,
    isReloadingSubscriptions: isRefreshing,
    clearCachedData: () => confirmClearCache(() => void clearCachedDataAndReload()),
    isDisconnecting,
    disconnectAccount: () => confirmDisconnect(disconnectWhileShowingProgress),
    deleteMyData: () => confirmDeleteData(deleteAllUserData),
    signOut,
  };
}
