import { Stack } from 'expo-router';

import { useAuth } from '@/features/auth/AuthProvider';
import { ChannelInboxProvider } from '@/features/inbox/ChannelInboxProvider';
import { WatchProgressProvider } from '@/features/player/WatchProgressProvider';
import { WatchQueueProvider } from '@/features/player/WatchQueueProvider';
import { SavedVideoListsProvider } from '@/features/savedLists/SavedVideoListsProvider';
import { HideShortsProvider } from '@/features/shorts/HideShortsProvider';
import { ChannelFeedsProvider } from '@/features/topics/ChannelFeedsProvider';
import { UserDataDeletionProvider } from '@/features/userData/UserDataDeletionProvider';
import { colors } from '@/theme/colors';

/** The tabs are the base of the stack, so Back from any screen ends up there. */
export const unstable_settings = {
  initialRouteName: '(tabs)',
};

/**
 * Screens of the signed-in app. They share the channels' upload feeds, the subscriptions, folders, saved lists, watch
 * progress, the queue of the playing video and the Hide Shorts choice. Delete my data unmounts
 * them all while the account's data is erased.
 */
export default function InboxLayout() {
  const { session } = useAuth();

  if (!session) {
    return null;
  }

  return (
    // Keyed by user, so switching accounts never carries one user's data over to another.
    <UserDataDeletionProvider key={session.user.id} userId={session.user.id}>
      <ChannelFeedsProvider userId={session.user.id}>
        <ChannelInboxProvider userId={session.user.id}>
          <SavedVideoListsProvider userId={session.user.id}>
            <WatchProgressProvider userId={session.user.id}>
              <WatchQueueProvider>
                <HideShortsProvider>
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: colors.background },
                    }}
                  />
                </HideShortsProvider>
              </WatchQueueProvider>
            </WatchProgressProvider>
          </SavedVideoListsProvider>
        </ChannelInboxProvider>
      </ChannelFeedsProvider>
    </UserDataDeletionProvider>
  );
}
