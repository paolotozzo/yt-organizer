import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { ChannelPage } from '@/features/channels/screens/ChannelScreen';
import { InboxScreen } from '@/features/inbox/screens/InboxScreen';
import { OpenChannelIdProvider, OpenChannelProvider } from '@/features/inbox/openChannel';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { VideoGridReservedWidthContext } from '@/features/videos/components/videoGrid';
import { colors, spacing } from '@/theme/colors';

/** The channel list's width in the desktop layout, with the page's padding on its left. */
const DESKTOP_CHANNEL_LIST_WIDTH = 416;

/**
 * Channels in the web app. In a phone's browser it is the phone's organized inbox. In the
 * desktop layout, the channel list stays on the left and the picked channel's page opens beside
 * it, as on the TV, so browsing channel after channel needs no going back. A desktop window
 * too narrow for both opens channels on their own page, as on the phone.
 */
export function ChannelBrowserScreen() {
  const { hasRoomForSidePanel } = useDesktopLayout();
  const [openChannelId, setOpenChannelId] = useState<string | null>(null);

  if (!hasRoomForSidePanel) {
    return <InboxScreen />;
  }

  return (
    <View style={styles.columns}>
      <View style={styles.channelList}>
        <OpenChannelProvider value={setOpenChannelId}>
          <OpenChannelIdProvider value={openChannelId}>
            <InboxScreen />
          </OpenChannelIdProvider>
        </OpenChannelProvider>
      </View>
      <View style={styles.channelPage}>
        {openChannelId ? (
          // Keyed, so each channel opens on its Videos tab, scrolled to the top.
          <VideoGridReservedWidthContext value={DESKTOP_CHANNEL_LIST_WIDTH}>
            <ChannelPage key={openChannelId} channelId={openChannelId} isBesideList />
          </VideoGridReservedWidthContext>
        ) : (
          <NoChannelOpen />
        )}
      </View>
    </View>
  );
}

function NoChannelOpen() {
  const { t } = useTranslation();
  return (
    <View style={styles.noChannel}>
      <Text style={styles.noChannelText}>{t('channels.pickChannelBesideList')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.background,
  },
  channelList: {
    width: DESKTOP_CHANNEL_LIST_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.surfaceBorder,
  },
  channelPage: {
    flex: 1,
  },
  noChannel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.large,
  },
  noChannelText: {
    color: colors.textSecondary,
    fontSize: 15,
  },
});
