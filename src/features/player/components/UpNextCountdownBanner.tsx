import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { QueuedVideo } from '@/features/player/WatchQueueProvider';
import { colors, spacing } from '@/theme/colors';
import { useTranslation } from 'react-i18next';

type UpNextCountdownBannerProps = {
  nextVideo: QueuedVideo;
  secondsLeft: number;
  onPlayNow: () => void;
  onCancel: () => void;
  style?: StyleProp<ViewStyle>;
};

const THUMBNAIL_WIDTH = 96;
const THUMBNAIL_ASPECT_RATIO = 16 / 9;

/** Shown when a video ends: which video plays next, in how many seconds, and a way to stop. */
export function UpNextCountdownBanner({
  nextVideo,
  secondsLeft,
  onPlayNow,
  onCancel,
  style,
}: UpNextCountdownBannerProps) {
  const { t } = useTranslation();
  return (
    <View style={[styles.banner, style]} accessibilityLiveRegion="polite">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('player.playNowLabel', { title: nextVideo.title })}
        onPress={onPlayNow}
        style={({ pressed }) => [styles.nextVideo, pressed && styles.pressed]}
      >
        <Image
          source={nextVideo.thumbnailUrl}
          style={styles.thumbnail}
          contentFit="cover"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.texts}>
          <Text style={styles.countdown}>{t('player.upNextIn', { seconds: secondsLeft })}</Text>
          <Text style={styles.title} numberOfLines={2}>
            {nextVideo.title}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('player.cancelAutoplay')}
        onPress={onCancel}
        hitSlop={8}
        style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
      >
        <Text style={styles.cancelLabel}>{t('common.cancel')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    padding: spacing.small,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  nextVideo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  thumbnail: {
    width: THUMBNAIL_WIDTH,
    aspectRatio: THUMBNAIL_ASPECT_RATIO,
    borderRadius: 8,
    backgroundColor: colors.videoBackdrop,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  countdown: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  cancelButton: {
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
  },
  cancelLabel: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
});
