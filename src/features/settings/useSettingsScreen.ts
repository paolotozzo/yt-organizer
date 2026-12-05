import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { useHideShortsSetting } from '@/features/shorts/HideShortsProvider';

import { getAppVersion } from './appVersion';

/** What the Settings screen shows and does, shared by the phone and TV layouts. */
export function useSettingsScreen() {
  const { session, signOut } = useAuth();
  const { clearCachedDataAndReload, isRefreshing } = useChannelInbox();
  const { isHidingShorts, setIsHidingShorts } = useHideShortsSetting();

  return {
    user: session?.user ?? null,
    appVersion: getAppVersion(),
    isHidingShorts,
    setIsHidingShorts,
    isReloadingSubscriptions: isRefreshing,
    clearCachedData: clearCachedDataAndReload,
    signOut,
  };
}
