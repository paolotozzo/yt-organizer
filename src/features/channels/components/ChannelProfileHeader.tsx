import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import type { ChannelProfile } from '@/features/channels/channelProfile';
import { formatCompactCount } from '@/features/videos/videoFormatting';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/i18n';

const AVATAR_SIZE = 72;
/** The part of a banner YouTube keeps visible on phones (1546 x 423 of 2560 x 1440). */
const BANNER_ASPECT_RATIO = 1546 / 423;
const COLLAPSED_DESCRIPTION_LINE_COUNT = 2;
/** Roughly what fits in the collapsed lines on a phone; longer text gets a "more". */
const COLLAPSED_DESCRIPTION_CHARACTER_COUNT = 100;

type ChannelProfileHeaderProps = {
  profile: ChannelProfile;
  /** Kept by the screen, so the description stays open when switching tabs. */
  isDescriptionExpanded: boolean;
  onToggleDescription: () => void;
};

/** The top of a channel page: banner, avatar, name, handle, counts and description. */
export function ChannelProfileHeader({
  profile,
  isDescriptionExpanded,
  onToggleDescription,
}: ChannelProfileHeaderProps) {
  return (
    <View style={styles.header}>
      {profile.bannerUrl ? (
        <Image
          source={{ uri: profile.bannerUrl }}
          style={styles.banner}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : null}

      <View style={styles.identity}>
        <Avatar imageUrl={profile.avatarUrl} name={profile.title} size={AVATAR_SIZE} />
        <View style={styles.identityTexts}>
          <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
            {profile.title}
          </Text>
          {profile.handle ? (
            <Text style={styles.handle} numberOfLines={1}>
              {profile.handle}
            </Text>
          ) : null}
          <ChannelCounts profile={profile} />
        </View>
      </View>

      <ChannelDescription
        description={profile.description}
        isExpanded={isDescriptionExpanded}
        onToggle={onToggleDescription}
      />
    </View>
  );
}

function ChannelCounts({ profile }: { profile: ChannelProfile }) {
  const counts = [
    formatCount(profile.subscriberCount, 'channels.subscriberCount'),
    formatCount(profile.videoCount, 'common.compactVideoCount'),
  ].filter((count) => count !== null);

  if (counts.length === 0) {
    return null;
  }

  return (
    <Text style={styles.counts} numberOfLines={1}>
      {counts.join(' • ')}
    </Text>
  );
}

type ChannelDescriptionProps = {
  description: string;
  isExpanded: boolean;
  onToggle: () => void;
};

function ChannelDescription({ description, isExpanded, onToggle }: ChannelDescriptionProps) {
  const { t } = useTranslation();
  const isLongerThanCollapsed =
    description.length > COLLAPSED_DESCRIPTION_CHARACTER_COUNT ||
    description.split('\n').length > COLLAPSED_DESCRIPTION_LINE_COUNT;

  if (!description) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isExpanded ? t('channels.collapseDescription') : t('channels.expandDescription')}
      disabled={!isLongerThanCollapsed}
      onPress={onToggle}
      style={styles.description}
    >
      <Text
        style={styles.descriptionText}
        numberOfLines={isExpanded ? undefined : COLLAPSED_DESCRIPTION_LINE_COUNT}
      >
        {description}
      </Text>
      {isLongerThanCollapsed ? (
        <Text style={styles.descriptionToggle}>{isExpanded ? t('channels.showLess') : t('channels.showMore')}</Text>
      ) : null}
    </Pressable>
  );
}

/** "1.2M subscribers", the number shortened and the noun agreeing with the exact count. */
function formatCount(
  count: number | null,
  key: 'channels.subscriberCount' | 'common.compactVideoCount',
): string | null {
  if (count === null) {
    return null;
  }

  return i18n.t(key, { count, formattedCount: formatCompactCount(count) });
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
    paddingBottom: spacing.medium,
  },
  banner: {
    width: '100%',
    aspectRatio: BANNER_ASPECT_RATIO,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  identityTexts: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: '800',
  },
  handle: {
    color: colors.textPrimary,
    fontSize: 14,
  },
  counts: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  description: {
    gap: spacing.extraSmall,
  },
  descriptionText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  descriptionToggle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
