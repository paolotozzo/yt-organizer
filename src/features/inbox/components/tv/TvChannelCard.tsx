import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { colors } from '@/theme/colors';
import { tvFocus, tvFontSizes, tvSpacing } from '@/theme/tvTheme';

export const TV_CHANNEL_CARD_WIDTH = 132;
const AVATAR_SIZE = 72;

type TvChannelCardProps = {
  channel: SubscribedChannel;
  /** The card's position in the grid, passed back to onFocus. */
  index?: number;
  onPress: (channelId: string) => void;
  onFocus?: (index: number) => void;
};

/** A channel in the TV inbox grid: its avatar, name and YouTube's count of new videos. */
export const TvChannelCard = memo(function TvChannelCard({
  channel,
  index = 0,
  onPress,
  onFocus,
}: TvChannelCardProps) {
  const newVideos =
    channel.newItemCount > 0 ? `${channel.newItemCount} new` : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={newVideos ? `${channel.title}, ${newVideos}` : channel.title}
      onPress={() => onPress(channel.channelId)}
      onFocus={onFocus ? () => onFocus(index) : undefined}
      style={({ focused }) => [styles.card, focused && styles.focusedCard]}
    >
      {({ focused }) => (
        <>
          <View style={[styles.avatarRing, focused && styles.focusedAvatarRing]}>
            <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={AVATAR_SIZE} />
          </View>
          <Text style={[styles.name, focused && styles.focusedName]} numberOfLines={2}>
            {channel.title}
          </Text>
          {newVideos ? <Text style={styles.newVideos}>{newVideos}</Text> : null}
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    width: TV_CHANNEL_CARD_WIDTH,
    alignItems: 'center',
    gap: tvSpacing.small / 2,
    paddingVertical: tvSpacing.small,
    borderRadius: 12,
  },
  focusedCard: {
    backgroundColor: colors.surface,
    transform: [{ scale: tvFocus.scale }],
  },
  avatarRing: {
    padding: 3,
    borderRadius: AVATAR_SIZE,
    borderWidth: tvFocus.borderWidth,
    borderColor: 'transparent',
  },
  focusedAvatarRing: {
    borderColor: tvFocus.borderColor,
  },
  name: {
    color: colors.textSecondary,
    fontSize: tvFontSizes.body,
    fontWeight: '600',
    textAlign: 'center',
  },
  focusedName: {
    color: colors.textPrimary,
  },
  newVideos: {
    color: colors.accent,
    fontSize: tvFontSizes.caption,
    fontWeight: '700',
  },
});
