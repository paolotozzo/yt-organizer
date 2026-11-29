import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/features/auth/AuthProvider';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';
import { useChannelInbox } from '@/features/inbox/ChannelInboxProvider';
import { TvPagedVideoGrid } from '@/features/videos/components/tv/TvPagedVideoGrid';
import { useChannelVideos } from '@/features/videos/useChannelVideos';
import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

const AVATAR_SIZE = 56;

/** A channel on Google TV: its name and topics, then its uploads (newest first) as a grid. */
export function ChannelScreen() {
  const { channelId } = useLocalSearchParams<{ channelId: string }>();
  const { session, getAccessToken } = useAuth();
  const { subscribedChannels, library } = useChannelInbox();
  const channel = subscribedChannels.find((candidate) => candidate.channelId === channelId);
  const title = channel?.title ?? 'Channel';
  const thumbnailUrl = channel?.thumbnailUrl ?? null;
  const topicNames = getFolderNamesOfChannel(library, channelId);

  const videos = useChannelVideos(session?.user.id ?? '', channelId, getAccessToken);
  const videoChannel = useMemo(
    () => ({ channelId, title, thumbnailUrl }),
    [channelId, thumbnailUrl, title],
  );
  const getVideoChannel = useCallback(() => videoChannel, [videoChannel]);

  return (
    <View style={styles.screen}>
      <TvPagedVideoGrid
        pagedVideos={videos}
        getVideoChannel={getVideoChannel}
        emptyMessage="This channel has no public videos yet."
        header={
          <View style={styles.header}>
            <Avatar imageUrl={thumbnailUrl} name={title} size={AVATAR_SIZE} />
            <View style={styles.headerTexts}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {topicNames.length > 0 ? `In ${topicNames.join(', ')}` : 'No topic yet'}
              </Text>
            </View>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tvSpacing.medium,
  },
  headerTexts: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.headline,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
  },
});
