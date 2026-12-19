import { Stack } from 'expo-router';

import { useAuth } from '@/features/auth/AuthProvider';
import { ChannelInboxProvider } from '@/features/inbox/ChannelInboxProvider';
import { WatchProgressProvider } from '@/features/player/WatchProgressProvider';
import { DesktopShell } from '@/features/navigation/DesktopShell';
import { VideoHoverPreviewProvider } from '@/features/player/components/VideoHoverPreview';
import { WatchQueueProvider } from '@/features/player/WatchQueueProvider';
import { LockedTopicDialogProvider } from '@/features/pro/components/LockedTopicDialog';
import { ProGate } from '@/features/pro/components/ProGate';
import { ProAccessProvider } from '@/features/pro/ProAccessProvider';
import { AccountPreferencesProvider } from '@/features/preferences/AccountPreferencesProvider';
import { SavedVideoListsProvider } from '@/features/savedLists/SavedVideoListsProvider';
import { DataRefreshTriggers } from '@/features/refresh/DataRefreshTriggers';
import { HideShortsProvider } from '@/features/shorts/HideShortsProvider';
import { CloudSyncProvider } from '@/features/sync/CloudSyncProvider';
import { ChannelFeedsProvider } from '@/features/topics/ChannelFeedsProvider';
import { UserDataDeletionProvider } from '@/features/userData/UserDataDeletionProvider';
import { VideoLengthsProvider } from '@/features/videos/VideoLengthsProvider';
import { YoutubeResourcesProvider } from '@/features/youtube/YoutubeResourcesProvider';
import { colors } from '@/theme/colors';

/** The tabs are the base of the stack, so Back from any screen ends up there. */
export const unstable_settings = {
  initialRouteName: '(tabs)',
};

/**
 * Screens of the signed-in app. They share the data from YouTube (the channels' upload feeds, the
 * API data and the video lengths), the subscriptions, folders, saved lists, watch progress, the
 * queue of the playing video and the account's preferences. The account's own data syncs with
 * its other devices through CloudSyncProvider. Delete my data unmounts them all while the
 * account's data is erased.
 */
export default function InboxLayout() {
  const { session } = useAuth();

  if (!session) {
    return null;
  }

  return (
    // Keyed by user, so switching accounts never carries one user's data over to another.
    // ProAccessProvider decides whether the stores below sync (Pro, trial or Free).
    <CloudSyncProvider key={session.user.id} googleUserId={session.user.id}>
      <ProAccessProvider googleUserId={session.user.id}>
        <UserDataDeletionProvider userId={session.user.id}>
          <AccountPreferencesProvider userId={session.user.id}>
            <ChannelFeedsProvider userId={session.user.id}>
              <YoutubeResourcesProvider userId={session.user.id}>
                <VideoLengthsProvider userId={session.user.id}>
                  <DataRefreshTriggers />
                  <ChannelInboxProvider userId={session.user.id}>
                    <SavedVideoListsProvider userId={session.user.id}>
                      <WatchProgressProvider userId={session.user.id}>
                        <WatchQueueProvider>
                          <HideShortsProvider>
                            <LockedTopicDialogProvider>
                              <VideoHoverPreviewProvider>
                                <DesktopShell>
                                  <ProGate>
                                    <Stack
                                      screenOptions={{
                                        headerShown: false,
                                        contentStyle: { backgroundColor: colors.background },
                                      }}
                                    />
                                  </ProGate>
                                </DesktopShell>
                              </VideoHoverPreviewProvider>
                            </LockedTopicDialogProvider>
                          </HideShortsProvider>
                        </WatchQueueProvider>
                      </WatchProgressProvider>
                    </SavedVideoListsProvider>
                  </ChannelInboxProvider>
                </VideoLengthsProvider>
              </YoutubeResourcesProvider>
            </ChannelFeedsProvider>
          </AccountPreferencesProvider>
        </UserDataDeletionProvider>
      </ProAccessProvider>
    </CloudSyncProvider>
  );
}
