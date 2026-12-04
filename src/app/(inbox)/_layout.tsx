import { Stack } from 'expo-router';

import { useAuth } from '@/features/auth/AuthProvider';
import { ChannelInboxProvider } from '@/features/inbox/ChannelInboxProvider';
import { WatchProgressProvider } from '@/features/player/WatchProgressProvider';
import { WatchQueueProvider } from '@/features/player/WatchQueueProvider';
import { SavedVideoListsProvider } from '@/features/savedLists/SavedVideoListsProvider';
import { HideShortsProvider } from '@/features/shorts/HideShortsProvider';
import { colors } from '@/theme/colors';

/** The tabs are the base of the stack, so Back from any screen ends up there. */
export const unstable_settings = {
  initialRouteName: '(tabs)',
};

/**
 * Screens of the signed-in app. They share the subscriptions, folders, saved lists, watch
 * progress, the queue of the playing video and the Hide Shorts choice.
 */
export default function InboxLayout() {
  const { session } = useAuth();

  if (!session) {
    return null;
  }

  return (
    // Keyed by user, so switching accounts never carries one user's data over to another.
    <ChannelInboxProvider key={session.user.id} userId={session.user.id}>
      <SavedVideoListsProvider key={session.user.id} userId={session.user.id}>
        <WatchProgressProvider key={session.user.id} userId={session.user.id}>
          <WatchQueueProvider key={session.user.id}>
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
  );
}
